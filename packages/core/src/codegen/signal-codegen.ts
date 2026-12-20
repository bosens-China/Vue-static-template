import MagicString from 'magic-string'
import type { Expression, Node } from 'oxc-parser'
import { REACTIVITY_RUNTIME_PACKAGE } from '../macros.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import type { ParsedSfc } from '../sfc/parse.js'
import {
  analyzeAstScope,
  isNonReferenceKeyPosition,
  parseJsExpression,
  parseScriptAst,
  walkScopedRuntimeAst,
} from '../utils/ast.js'
import { stripTypeScriptCached } from '../utils/eval/ast-cache.js'
import {
  applyPatches,
  isBindingIdentifierPosition,
  rewriteExpressionForRuntime,
} from '../utils/expr.js'
import { formatAttrSelectorLiteral } from './dom-helpers.js'
import { buildPropSignalMap, rewriteReactivePropRefs } from './helpers/props/index.js'
import { rewriteAllEmitCalls, rewriteBrowserImportStatement } from './helpers/shared-transform.js'
import type { TrackedUpdateEntry } from './ref-deps.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface SignalUnwrapSets {
  unwrapNames: Set<string>
  objectVars: Set<string>
}

interface CachedTemplateExprMeta {
  computedNames: Set<string>
  templateRefNames: Set<string>
  knownSignalBoxes: Set<string>
  unwrapNames: Set<string>
  objectVars: Set<string>
  propSignalMap: Map<string, string>
}

const templateExprMetaCache = new WeakMap<AnalyzedScript, CachedTemplateExprMeta>()

function getCachedTemplateExprMeta(analyzed: AnalyzedScript): CachedTemplateExprMeta {
  let cached = templateExprMetaCache.get(analyzed)
  if (!cached) {
    const { unwrapNames, objectVars } = buildSignalUnwrapSets(analyzed)
    cached = {
      computedNames: new Set(analyzed.computeds.keys()),
      templateRefNames: new Set(analyzed.templateRefs.keys()),
      knownSignalBoxes: new Set([...analyzed.refs.keys(), ...analyzed.computeds.keys()]),
      unwrapNames,
      objectVars,
      propSignalMap: analyzed.useSignalRuntime ? buildPropSignalMap(analyzed) : new Map(),
    }
    templateExprMetaCache.set(analyzed, cached)
  }
  return cached
}

export function buildSignalUnwrapSets(analyzed: AnalyzedScript): SignalUnwrapSets {
  const unwrapNames = new Set<string>([
    ...analyzed.refs.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.composableBindings,
  ])
  return {
    unwrapNames,
    objectVars: new Set(analyzed.composableObjectVars),
  }
}

export function rewriteTemplateExpr(
  expr: string,
  analyzed: AnalyzedScript,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = EMPTY_SET,
  isEventHandler: boolean | 'callback' = false,
): string {
  const meta = getCachedTemplateExprMeta(analyzed)
  if (!analyzed.useSignalRuntime) {
    return rewriteExpressionForRuntime(
      expr,
      meta.computedNames,
      meta.templateRefNames,
      staticSubs,
      localVars,
    )
  }

  const staticRewritten = rewriteExpressionForRuntime(
    expr,
    EMPTY_SET,
    EMPTY_SET,
    staticSubs,
    localVars,
  )
  return rewriteSignalExpr(
    staticRewritten,
    meta.unwrapNames,
    meta.objectVars,
    localVars,
    isEventHandler,
    meta.propSignalMap,
    meta.knownSignalBoxes,
  )
}

export function rewriteSignalExpr(
  expr: string,
  unwrapNames: ReadonlySet<string>,
  objectVars: ReadonlySet<string>,
  localVars: ReadonlySet<string> = EMPTY_SET,
  isEventHandler: boolean | 'callback' = false,
  propSignalMap?: ReadonlyMap<string, string>,
  knownSignalBoxes: ReadonlySet<string> = EMPTY_SET,
): string {
  let parsed: { expr: Expression; offsetShift: number }
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }

  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  const walkSubtree = (rootNode: Node): void => {
    walkScopedRuntimeAst(
      rootNode,
      (node, parent, key, scope) => {
        const start =
          ('start' in node && typeof node.start === 'number' ? node.start : shift) - shift
        const end = ('end' in node && typeof node.end === 'number' ? node.end : shift) - shift
        const isBoundLocally = (name: string): boolean =>
          localVars.has(name) || scope.find_owner(name) !== null

        if (
          node.type === 'Property' &&
          parent?.type === 'ObjectExpression' &&
          node.shorthand &&
          node.key.type === 'Identifier' &&
          node.value.type === 'Identifier'
        ) {
          const name = node.value.name
          if (!isBoundLocally(name)) {
            const propSig = propSignalMap?.get(name)
            if (propSig) {
              patches.push({ start, end, replacement: `${name}: ${propSig}.value` })
            } else if (unwrapNames.has(name)) {
              patches.push({ start, end, replacement: `${name}: unref(${name})` })
            }
          }
          return false
        }

        if (node.type === 'MemberExpression') {
          const isCallee = parent?.type === 'CallExpression' && key === 'callee'
          if (
            !isCallee &&
            !node.computed &&
            node.object.type === 'Identifier' &&
            !isBoundLocally(node.object.name) &&
            node.property.type === 'Identifier' &&
            !propSignalMap?.has(node.object.name) &&
            objectVars.has(node.object.name)
          ) {
            const op = node.optional ? '?.' : '.'
            patches.push({
              start,
              end,
              replacement: `unref(unref(${node.object.name})${op}${node.property.name})`,
            })
            return false
          }
          return undefined
        }

        if (node.type === 'Identifier') {
          if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
            return false
          }
          if (!isBoundLocally(node.name)) {
            const propSig = propSignalMap?.get(node.name)
            if (propSig) {
              patches.push({ start, end, replacement: `${propSig}.value` })
            } else if (unwrapNames.has(node.name)) {
              patches.push({ start, end, replacement: `unref(${node.name})` })
            }
          }
          return false
        }

        return undefined
      },
      analysis,
    )
  }

  const isEventBoxed = (name: string): boolean =>
    Boolean(propSignalMap?.has(name) || knownSignalBoxes.has(name))

  if (isEventHandler) {
    if (parsed.expr.type === 'Identifier') {
      if (localVars.has(parsed.expr.name)) return expr
      const propSig = propSignalMap?.get(parsed.expr.name)
      if (!propSig && !knownSignalBoxes.has(parsed.expr.name)) return expr
      const target = propSig ? `${propSig}.value` : `unref(${parsed.expr.name})`
      return isEventHandler === 'callback'
        ? `(...__args) => ${target}?.(...__args)`
        : `${target}?.($event)`
    }
    if (parsed.expr.type === 'MemberExpression') {
      if (
        parsed.expr.object.type === 'Identifier' &&
        !localVars.has(parsed.expr.object.name) &&
        isEventBoxed(parsed.expr.object.name)
      ) {
        walkSubtree(parsed.expr)
        const target = applyPatches(expr, patches)
        return isEventHandler === 'callback'
          ? `(...__args) => ${target}?.(...__args)`
          : `${target}?.($event)`
      }
      return expr
    }
    if (parsed.expr.type === 'CallExpression') {
      if (
        parsed.expr.callee.type === 'Identifier' &&
        !localVars.has(parsed.expr.callee.name) &&
        isEventBoxed(parsed.expr.callee.name)
      ) {
        walkSubtree(parsed.expr.callee)
      } else if (
        parsed.expr.callee.type === 'MemberExpression' &&
        parsed.expr.callee.object.type === 'Identifier' &&
        !localVars.has(parsed.expr.callee.object.name) &&
        isEventBoxed(parsed.expr.callee.object.name)
      ) {
        walkSubtree(parsed.expr.callee.object)
      }
      for (const arg of parsed.expr.arguments) walkSubtree(arg)
      return applyPatches(expr, patches)
    }
  }

  walkSubtree(parsed.expr)
  return applyPatches(expr, patches)
}

export interface SignalScriptTransformArgs {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  queryRoot: string
  vendorPrefix: string
  emitVarName: string | null
  rootElementSelectors: ReadonlySet<string>
  templateRefElVarByKey: ReadonlyMap<string, string>
  localModuleImportMap: ReadonlyMap<string, string>
  foldedRefInits?: ReadonlyMap<string, string>
  propSignalMap?: ReadonlyMap<string, string>
  topImports: string[]
  usedNpmPackages: string[]
}

export function transformSignalUserScript(args: SignalScriptTransformArgs): string {
  const {
    sfc,
    analyzed,
    queryRoot,
    vendorPrefix,
    emitVarName,
    rootElementSelectors,
    templateRefElVarByKey,
    localModuleImportMap,
    foldedRefInits,
    propSignalMap,
    topImports,
    usedNpmPackages,
  } = args

  if (!sfc.scriptContent) return ''
  const source = sfc.scriptContent
  const program = sfc.scriptAst ?? parseScriptAst(source, false).program
  const ms = new MagicString(source)
  const localBrowserIndices = new Set(analyzed.localBrowserImports.map((i) => i.statementIndex))

  program.body.forEach((stmt, index) => {
    if (!analyzed.browserStatementIndices.has(index)) {
      ms.remove(stmt.start, stmt.end)
      return
    }

    if (stmt.type === 'ImportDeclaration') {
      const origSpec = stmt.source.value
      rewriteBrowserImportStatement({
        stmt,
        source,
        ms,
        vendorPrefix,
        topImports,
        usedNpmPackages,
        localModuleTarget: localBrowserIndices.has(index)
          ? (localModuleImportMap.get(origSpec) ?? origSpec)
          : undefined,
      })
      return
    }

    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (decl.id.type === 'Identifier' && decl.init) {
        const folded = foldedRefInits?.get(decl.id.name)
        if (folded !== undefined && decl.init.type === 'CallExpression' && decl.init.arguments[0]) {
          const arg = decl.init.arguments[0]
          ms.overwrite(arg.start, arg.end, folded)
          return
        }
        const tplRef = analyzed.templateRefs.get(decl.id.name)
        if (tplRef) {
          const existingElVar = templateRefElVarByKey.get(tplRef.refKey)
          const isRootSelf =
            queryRoot === 'root' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
          const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
          const elExpr =
            existingElVar ?? (isRootSelf ? 'root' : `${queryRoot}.querySelector(${selectorLit})`)
          ms.overwrite(decl.init.start, decl.init.end, `{ value: ${elExpr} }`)
          return
        }
        if (analyzed.computeds.has(decl.id.name) && decl.init.type === 'CallExpression') {
          if (!/\/\*\s*[#@]__PURE__\s*\*\/\s*$/.test(source.slice(stmt.start, decl.init.start))) {
            ms.prependLeft(decl.init.start, '/*#__PURE__*/ ')
          }
        }
      }
    }

    if (emitVarName) {
      rewriteAllEmitCalls(stmt, ms, emitVarName)
    }
  })

  if (propSignalMap && propSignalMap.size > 0) {
    rewriteReactivePropRefs(program, analyzed.browserStatementIndices, propSignalMap, ms)
  }

  const editedTs = ms.toString().trim()
  if (!editedTs) return ''
  return stripTypeScriptCached(editedTs, 'component.ts')
}

export function buildSignalEffectLines(entries: TrackedUpdateEntry[]): string[] {
  const lines: string[] = []
  let initCounter = 0
  for (const entry of entries) {
    if (entry.skipInitial && entry.line.endsWith('()')) {
      const fnCall = entry.line.slice(0, -2)
      const flag = `__init${++initCounter}`
      lines.push(`let ${flag} = true\neffect(() => {\n  ${fnCall}(${flag})\n  ${flag} = false\n})`)
    } else {
      lines.push(`effect(() => {\n  ${entry.line}\n})`)
    }
  }
  return lines
}

export function addSignalRuntimeImport(params: {
  analyzed: AnalyzedScript
  effectLines: string[]
  emittedCodeParts: string[]
  extraApis?: readonly string[]
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
}): void {
  const needed = new Set<string>(params.analyzed.usedReactivityApis)
  if (params.extraApis) {
    for (const api of params.extraApis) needed.add(api)
  }
  if (params.effectLines.length > 0) needed.add('effect')
  const combined = params.emittedCodeParts.join('\n')
  if (/\bunref\s*\(/.test(combined)) needed.add('unref')
  if (needed.size === 0) return

  const sorted = [...needed].sort().join(', ')
  params.topImports.push(
    `import { ${sorted} } from '${params.vendorPrefix}${REACTIVITY_RUNTIME_PACKAGE}.js'`,
  )
  params.usedNpmPackages.push(REACTIVITY_RUNTIME_PACKAGE)
}
