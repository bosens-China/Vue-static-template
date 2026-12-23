import type { Node, Program } from 'oxc-parser'
import {
  collectPrimitiveGenericParams,
  isDefinitelyNonPrimitiveExpr,
  isNonPrimitiveTsType,
} from '../codegen/helpers/erasure/primitive-check.js'
import { findFirstRefErasureBlocker } from '../codegen/helpers/erasure/prove-safe.js'
import { collectKnownStaticIds } from '../codegen/helpers/erasure/ref-init-check.js'
import {
  resolveNearestScope,
  walkRuntimeAstWithAncestors,
} from '../codegen/helpers/erasure/write-safety.js'
import { computePureComputeds } from '../codegen/helpers/pruning/watch.js'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import {
  getCompilerRuntime,
  withCompilerRuntime,
  type CompilerRuntime,
} from '../runtime/adapter.js'
import { analyzeScript, isComposableName, type AnalyzedScript } from '../sfc/analyze-script.js'
import { getComposableCallName } from '../sfc/script-props.js'
import { NODE_TYPES, parseSfc, type ParsedSfc, type TemplateChildNode } from '../sfc/parse.js'
import { analyzeAstScope, isNonReferenceKeyPosition, offsetToLineCol } from '../utils/ast.js'
import { isBindingIdentifierPosition } from '../utils/expr.js'

export type ReactivityMode = 'static' | 'erased' | 'runtime'

export interface ReactivityReason {
  code: string
  message: string
  identifier?: string
  /** 1-based line inside the `.vue` file. */
  line?: number
  /** 1-based column inside the `.vue` file. */
  column?: number
}

/** A top-level `ref` / `computed` proven safe and erased at compile time (0 B runtime). */
export interface ErasedReactiveBinding {
  identifier: string
  kind: 'ref' | 'computed'
  line?: number
}

export interface ReactivityReport {
  mode: ReactivityMode
  usesRuntime: boolean
  reasons: ReactivityReason[]
  /** Populated only for `mode: 'erased'`. */
  erasedBindings?: ErasedReactiveBinding[]
}

export interface InspectSfcReactivityOptions {
  filename?: string
  runtime?: CompilerRuntime
}

const RUNTIME_TRIGGER_APIS = new Set(
  'effect nextTick shallowRef watch watchEffect onWatcherCleanup isRef unref toValue'.split(' '),
)

function nodeLoc(sfc: ParsedSfc, node: Node): { line?: number; column?: number } {
  if (!sfc.scriptContent || typeof node.start !== 'number') return {}
  const pos = offsetToLineCol(sfc.scriptContent, node.start)
  return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
}

function templateHasInteractiveDirectives(nodes: readonly TemplateChildNode[]): boolean {
  return nodes.some(
    (node) =>
      node.type === NODE_TYPES.ELEMENT &&
      (node.props.some(
        (prop) =>
          prop.type === NODE_TYPES.DIRECTIVE && (prop.name === 'on' || prop.name === 'model'),
      ) ||
        templateHasInteractiveDirectives(node.children)),
  )
}

function collectNonPrimitiveRefReasons(
  sfc: ParsedSfc,
  program: Program,
  analyzed: AnalyzedScript,
  push: (reason: ReactivityReason) => void,
): void {
  const knownNonPrimitives = new Set<string>()
  for (const stmt of program.body) {
    if (stmt.type !== 'VariableDeclaration') continue
    for (const decl of stmt.declarations) {
      if (
        decl.id.type === 'Identifier' &&
        decl.init &&
        !analyzed.refs.has(decl.id.name) &&
        isDefinitelyNonPrimitiveExpr(decl.init, knownNonPrimitives)
      ) {
        knownNonPrimitives.add(decl.id.name)
      }
    }
  }

  const primitiveGenericParams = collectPrimitiveGenericParams(sfc.scriptGeneric)

  for (const [refName, refDef] of analyzed.refs) {
    const stmt = program.body[refDef.statementIndex]
    if (!stmt || stmt.type !== 'VariableDeclaration') continue
    const decl = stmt.declarations[0]
    if (!decl || decl.init?.type !== 'CallExpression') continue
    if (refDef.shallow) {
      push({
        code: 'SHALLOW_REF',
        identifier: refName,
        ...nodeLoc(sfc, decl.init),
        message: `\`${refName}\` uses \`shallowRef()\`, which requires the shared reactivity runtime.`,
      })
      continue
    }
    const callTypeArg = decl.init.typeArguments?.params[0]
    const idTypeAnn = (decl.id as unknown as { typeAnnotation?: { typeAnnotation?: Node } })
      .typeAnnotation?.typeAnnotation
    const hasNonPrimitiveType =
      Boolean(callTypeArg && isNonPrimitiveTsType(callTypeArg, primitiveGenericParams)) ||
      Boolean(
        idTypeAnn?.type === 'TSTypeReference' &&
        'typeArguments' in idTypeAnn &&
        idTypeAnn.typeArguments?.params[0] &&
        isNonPrimitiveTsType(idTypeAnn.typeArguments.params[0], primitiveGenericParams),
      )
    const arg = decl.init.arguments[0]
    if (hasNonPrimitiveType || (arg && isDefinitelyNonPrimitiveExpr(arg, knownNonPrimitives))) {
      push({
        code: 'NON_PRIMITIVE_REF',
        identifier: refName,
        ...nodeLoc(sfc, decl.init),
        message: `\`${refName}\` holds a non-primitive value or type (Object/Array/Map/Set/class), so it uses the lazy deep Proxy reactivity runtime.`,
      })
    }
  }
}

function collectCallAndEscapeReasons(
  sfc: ParsedSfc,
  program: Program,
  analyzed: AnalyzedScript,
  push: (reason: ReactivityReason) => void,
): void {
  const topLevelRefCompStarts = new Set<number>()
  const importedSignalApis = new Map<string, string>()

  for (const stmt of program.body) {
    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const src = stmt.source.value
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
          const imported = getImportedSpecifierName(spec.imported)
          if (
            FRAMEWORK_MACRO_SOURCES.has(src) &&
            (RUNTIME_TRIGGER_APIS.has(imported) || imported === 'ref' || imported === 'computed')
          ) {
            importedSignalApis.set(spec.local.name, imported)
          } else if (isComposableName(imported) || isComposableName(spec.local.name)) {
            push({
              code: 'EXTERNAL_COMPOSABLE',
              identifier: spec.local.name,
              ...nodeLoc(sfc, spec),
              message: `Imported composable \`${spec.local.name}\` requires the shared reactivity runtime.`,
            })
          }
        } else if (spec.type === 'ImportDefaultSpecifier' && isComposableName(spec.local.name)) {
          push({
            code: 'EXTERNAL_COMPOSABLE',
            identifier: spec.local.name,
            ...nodeLoc(sfc, spec),
            message: `Imported composable \`${spec.local.name}\` requires the shared reactivity runtime.`,
          })
        }
      }
      continue
    }
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (
        decl.id.type === 'Identifier' &&
        decl.init?.type === 'CallExpression' &&
        decl.init.callee.type === 'Identifier' &&
        (decl.init.callee.name === 'ref' || decl.init.callee.name === 'computed')
      ) {
        topLevelRefCompStarts.add(decl.init.start)
      }
    }
  }

  const boxedNames = new Set([...analyzed.refs.keys(), ...analyzed.computeds.keys()])
  const scopeAnalysis = boxedNames.size > 0 ? analyzeAstScope(program) : null
  const rootScope = scopeAnalysis?.rootScope ?? null

  for (const stmt of program.body) {
    if (stmt.type === 'ImportDeclaration') continue
    const ancestorStack: Node[] = []
    walkRuntimeAstWithAncestors(stmt, ancestorStack, (node, parent, key) => {
      if (node.type === 'ImportDeclaration' || isNonReferenceKeyPosition(parent, key)) {
        return false
      }
      if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
        const localName = node.callee.name
        const canonical = importedSignalApis.get(localName) ?? localName
        if (isComposableName(localName)) {
          push({
            code: 'EXTERNAL_COMPOSABLE',
            identifier: localName,
            ...nodeLoc(sfc, node),
            message: `Composable call \`${localName}()\` requires the shared reactivity runtime.`,
          })
        } else if (RUNTIME_TRIGGER_APIS.has(canonical) && canonical !== 'shallowRef') {
          push({
            code: 'REACTIVITY_API',
            identifier: canonical,
            ...nodeLoc(sfc, node),
            message: `Call to \`${canonical}()\` requires the shared reactivity runtime.`,
          })
        } else if (
          (canonical === 'ref' || canonical === 'computed') &&
          !topLevelRefCompStarts.has(node.start)
        ) {
          push({
            code: 'NESTED_REACTIVE_CALL',
            identifier: canonical,
            ...nodeLoc(sfc, node),
            message: `Nested \`${canonical}()\` call outside a top-level declaration requires the shared reactivity runtime.`,
          })
        }
      } else if (node.type === 'CallExpression' && getComposableCallName(node)) {
        const name = getComposableCallName(node)!
        push({
          code: 'EXTERNAL_COMPOSABLE',
          identifier: name,
          ...nodeLoc(sfc, node),
          message: `Composable call \`${name}()\` requires the shared reactivity runtime.`,
        })
      } else if (node.type === 'Identifier' && boxedNames.has(node.name)) {
        if (
          isBindingIdentifierPosition(parent, key) ||
          (parent?.type === 'VariableDeclarator' && key === 'id' && ancestorStack.length <= 3)
        ) {
          return false
        }
        const isShadowed = scopeAnalysis
          ? (() => {
              const activeScope = resolveNearestScope(ancestorStack, scopeAnalysis)
              const owner = activeScope.find_owner(node.name)
              return owner !== null && owner !== rootScope
            })()
          : false
        if (isShadowed) return false
        const isDirectDotValue =
          parent?.type === 'MemberExpression' &&
          key === 'object' &&
          !parent.computed &&
          !parent.optional &&
          parent.property.type === 'Identifier' &&
          parent.property.name === 'value'
        if (!isDirectDotValue) {
          push({
            code: 'REF_ESCAPE',
            identifier: node.name,
            ...nodeLoc(sfc, node),
            message: `\`${node.name}\` is referenced directly without \`.value\` (possible ref alias or escape), so it uses the shared reactivity runtime.`,
          })
        }
      }
      return undefined
    })
  }
}

function collectErasedBindings(sfc: ParsedSfc, analyzed: AnalyzedScript): ErasedReactiveBinding[] {
  const out: ErasedReactiveBinding[] = []
  const add = (identifier: string, kind: 'ref' | 'computed', index: number): void => {
    const stmt = sfc.scriptAst?.body[index]
    out.push({ identifier, kind, ...(stmt ? { line: nodeLoc(sfc, stmt).line } : {}) })
  }
  for (const [name, def] of analyzed.refs) add(name, 'ref', def.statementIndex)
  for (const [name, def] of analyzed.computeds) add(name, 'computed', def.statementIndex)
  return out.sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
}

export function buildReactivityReport(sfc: ParsedSfc, analyzed: AnalyzedScript): ReactivityReport {
  if (!analyzed.useSignalRuntime) {
    const hasInteractiveTemplate = sfc.templateAst
      ? templateHasInteractiveDirectives(sfc.templateAst.children)
      : false
    const hasClientCode =
      analyzed.refs.size > 0 ||
      analyzed.computeds.size > 0 ||
      analyzed.templateRefs.size > 0 ||
      analyzed.hasTopLevelBrowserLogic ||
      analyzed.npmImports.length > 0 ||
      analyzed.localBrowserImports.length > 0 ||
      hasInteractiveTemplate
    if (!hasClientCode) {
      return {
        mode: 'static',
        usesRuntime: false,
        reasons: [
          {
            code: 'STATIC_ONLY',
            message: 'Component contains no client state or browser logic (0 B JS emitted).',
          },
        ],
      }
    }
    const hasRefsOrComp = analyzed.refs.size > 0 || analyzed.computeds.size > 0
    return {
      mode: 'erased',
      usesRuntime: false,
      erasedBindings: collectErasedBindings(sfc, analyzed),
      reasons: [
        {
          code: hasRefsOrComp ? 'ERASED_SCALAR_REFS' : 'ERASED_BROWSER_LOGIC',
          message: hasRefsOrComp
            ? 'All local scalar refs/computeds were proven safe and erased at compile time (0 B reactivity runtime).'
            : 'Component uses lightweight direct DOM event/browser logic with 0 B reactivity runtime.',
        },
      ],
    }
  }

  const reasons: ReactivityReason[] = []
  const seen = new Set<string>()
  const push = (reason: ReactivityReason): void => {
    const key = `${reason.code}:${reason.identifier ?? ''}:${reason.line ?? ''}`
    if (seen.has(key)) return
    seen.add(key)
    reasons.push(reason)
  }

  if (sfc.scriptAst) {
    collectNonPrimitiveRefReasons(sfc, sfc.scriptAst, analyzed, push)
    collectCallAndEscapeReasons(sfc, sfc.scriptAst, analyzed, push)
  }

  if (analyzed.computeds.size > 0) {
    const refNames = new Set(analyzed.refs.keys())
    const pureComputeds = computePureComputeds(analyzed, refNames, collectKnownStaticIds(analyzed))
    for (const [name, def] of analyzed.computeds) {
      if (!pureComputeds.has(name)) {
        const stmt = sfc.scriptAst?.body[def.statementIndex]
        push({
          code: 'IMPURE_COMPUTED',
          identifier: name,
          ...(stmt ? nodeLoc(sfc, stmt) : {}),
          message: `\`${name}\` is a non-pure computed getter that may depend on external or mutable state, so it uses the shared reactivity runtime.`,
        })
      }
    }
  }

  if (analyzed.models.size > 0) {
    push({
      code: 'DEFINE_MODEL',
      message: `Component uses \`defineModel()\` (${[...analyzed.models.keys()].join(', ')}), requiring the shared reactivity runtime.`,
    })
  }

  if (analyzed.reactivePropNames.size > 0) {
    push({
      code: 'REACTIVE_PROPS',
      message: `Component receives reactive props (${[...analyzed.reactivePropNames].join(', ')}), requiring the shared reactivity runtime.`,
    })
  }

  if (reasons.length === 0) {
    const blocker = findFirstRefErasureBlocker(sfc, analyzed)
    push({
      code: 'UNSAFE_REF_USAGE',
      ...(blocker?.identifier ? { identifier: blocker.identifier } : {}),
      ...(blocker?.node ? nodeLoc(sfc, blocker.node) : {}),
      message:
        blocker?.message ??
        'A ref or computed could not be proven safe for 0 B compile-time erasure (e.g. non-scalar template read, collection return value, or unsafe write position), so the shared reactivity runtime is used.',
    })
  }

  return { mode: 'runtime', usesRuntime: true, reasons }
}

export function inspectSfcReactivity(
  source: string,
  options: InspectSfcReactivityOptions = {},
): ReactivityReport {
  const filename = options.filename ?? 'Component.vue'
  const runtime = options.runtime ?? getCompilerRuntime()
  return withCompilerRuntime(runtime, () => {
    const sfc = parseSfc(source, filename)
    const analyzed = analyzeScript(sfc)
    return buildReactivityReport(sfc, analyzed)
  })
}
