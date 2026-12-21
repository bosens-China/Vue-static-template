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
import { buildComputedRenameMap, formatAttrSelectorLiteral } from './dom-helpers.js'
import type { IdentifierAllocator, ReactivityHelperAliases } from './helpers/hygiene/index.js'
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
  computedRenames: Map<string, string> | undefined
  templateRefNames: Set<string>
  knownSignalBoxes: Set<string>
  unwrapNames: Set<string>
  objectVars: Set<string>
  propSignalMap: Map<string, string>
  unrefFnName: string
}

const templateExprMetaCache = new WeakMap<AnalyzedScript, CachedTemplateExprMeta>()

function getCachedTemplateExprMeta(analyzed: AnalyzedScript): CachedTemplateExprMeta {
  let cached = templateExprMetaCache.get(analyzed)
  if (!cached) {
    const { unwrapNames, objectVars } = buildSignalUnwrapSets(analyzed)
    const computedNames = new Set(analyzed.computeds.keys())
    cached = {
      computedNames,
      computedRenames: buildComputedRenameMap(computedNames, analyzed.computedGetterMap),
      templateRefNames: new Set(analyzed.templateRefs.keys()),
      knownSignalBoxes: new Set([...analyzed.refs.keys(), ...analyzed.computeds.keys()]),
      unwrapNames,
      objectVars,
      propSignalMap: analyzed.useSignalRuntime ? buildPropSignalMap(analyzed) : new Map(),
      unrefFnName: analyzed.hygiene?.reactivityAliases.unref ?? 'unref',
    }
    templateExprMetaCache.set(analyzed, cached)
  }
  return cached
}

export function buildSignalUnwrapSets(analyzed: AnalyzedScript): SignalUnwrapSets {
  return {
    unwrapNames: new Set<string>([
      ...analyzed.refs.keys(),
      ...analyzed.computeds.keys(),
      ...analyzed.composableBindings,
    ]),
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
      meta.computedRenames,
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
    meta.unrefFnName,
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
  unrefFn = 'unref',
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
              patches.push({ start, end, replacement: `${name}: ${unrefFn}(${name})` })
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
              replacement: `${unrefFn}(${unrefFn}(${node.object.name})${op}${node.property.name})`,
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
            const isDirectWrite =
              (parent?.type === 'AssignmentExpression' && key === 'left') ||
              (parent?.type === 'UpdateExpression' && key === 'argument')
            const propSig = propSignalMap?.get(node.name)
            if (propSig) {
              patches.push({ start, end, replacement: `${propSig}.value` })
            } else if (unwrapNames.has(node.name)) {
              const replacement = isDirectWrite ? `${node.name}.value` : `${unrefFn}(${node.name})`
              patches.push({ start, end, replacement })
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
  const wrapEvtTarget = (target: string): string =>
    isEventHandler === 'callback' ? `(...__args) => ${target}?.(...__args)` : `${target}?.($event)`

  if (isEventHandler) {
    if (parsed.expr.type === 'Identifier') {
      if (localVars.has(parsed.expr.name)) return expr
      const propSig = propSignalMap?.get(parsed.expr.name)
      if (!propSig && !knownSignalBoxes.has(parsed.expr.name)) return expr
      return wrapEvtTarget(propSig ? `${propSig}.value` : `${unrefFn}(${parsed.expr.name})`)
    }
    if (parsed.expr.type === 'MemberExpression') {
      if (
        parsed.expr.object.type === 'Identifier' &&
        !localVars.has(parsed.expr.object.name) &&
        isEventBoxed(parsed.expr.object.name)
      ) {
        walkSubtree(parsed.expr)
        return wrapEvtTarget(applyPatches(expr, patches))
      }
      return expr
    }
    if (parsed.expr.type === 'CallExpression') {
      const callee = parsed.expr.callee
      if (
        callee.type === 'Identifier' &&
        !localVars.has(callee.name) &&
        isEventBoxed(callee.name)
      ) {
        walkSubtree(callee)
      } else if (
        callee.type === 'MemberExpression' &&
        callee.object.type === 'Identifier' &&
        !localVars.has(callee.object.name) &&
        isEventBoxed(callee.object.name)
      ) {
        walkSubtree(callee.object)
      } else if (callee.type !== 'Identifier' && callee.type !== 'MemberExpression') {
        walkSubtree(callee)
      }
      for (const arg of parsed.expr.arguments) walkSubtree(arg)
      return applyPatches(expr, patches)
    }
  }

  walkSubtree(parsed.expr)
  return applyPatches(expr, patches)
}

export function transformSignalUserScript(args: {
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
}): string {
  const { sfc, analyzed, queryRoot, vendorPrefix, emitVarName, rootElementSelectors } = args
  const { templateRefElVarByKey, localModuleImportMap, foldedRefInits, propSignalMap } = args
  const { topImports, usedNpmPackages } = args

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
            queryRoot !== 'document' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
          const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
          const elExpr =
            existingElVar ?? (isRootSelf ? queryRoot : `${queryRoot}.querySelector(${selectorLit})`)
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

    if (emitVarName) rewriteAllEmitCalls(stmt, ms, emitVarName)
  })

  if (propSignalMap && propSignalMap.size > 0) {
    rewriteReactivePropRefs(program, analyzed.browserStatementIndices, propSignalMap, ms)
  }

  const editedTs = ms.toString().trim()
  return editedTs ? stripTypeScriptCached(editedTs, 'component.ts') : ''
}

export function buildSignalEffectLines(
  entries: TrackedUpdateEntry[],
  allocator?: IdentifierAllocator,
  effectFn = 'effect',
): string[] {
  const lines: string[] = []
  let initCounter = 0
  for (const entry of entries) {
    if (entry.skipInitial && entry.line.endsWith('()')) {
      const fnCall = entry.line.slice(0, -2)
      const flag = allocator ? allocator.allocateNumbered('__init') : `__init${++initCounter}`
      lines.push(
        `let ${flag} = true\n${effectFn}(() => {\n  ${fnCall}(${flag})\n  ${flag} = false\n})`,
      )
    } else {
      lines.push(`${effectFn}(() => {\n  ${entry.line}\n})`)
    }
  }
  return lines
}

export function addSignalRuntimeImport(params: {
  analyzed: AnalyzedScript
  effectLines: string[]
  emittedCodeParts: string[]
  extraApis?: readonly string[]
  reactivityAliases?: ReactivityHelperAliases
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
}): void {
  const needed = new Set<string>(params.analyzed.usedReactivityApis)
  for (const api of params.extraApis ?? []) needed.add(api)
  if (params.effectLines.length > 0) needed.add('effect')
  const unrefAlias = params.reactivityAliases?.unref ?? 'unref'
  const unrefRe = new RegExp(`\\b${unrefAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (unrefRe.test(params.emittedCodeParts.join('\n'))) needed.add('unref')
  if (needed.size === 0) return

  const aliases = params.reactivityAliases
  const frameworkImports = params.analyzed.hygiene?.frameworkImports
  const specs = [...needed].sort().map((api) => {
    const alias =
      aliases && (api === 'unref' || api === 'effect' || api === 'ref' || api === 'watch')
        ? aliases[api]
        : (frameworkImports?.get(api) ?? api)
    return alias !== api ? `${api} as ${alias}` : api
  })
  params.topImports.push(
    `import { ${specs.join(', ')} } from '${params.vendorPrefix}${REACTIVITY_RUNTIME_PACKAGE}.js'`,
  )
  params.usedNpmPackages.push(REACTIVITY_RUNTIME_PACKAGE)
}
