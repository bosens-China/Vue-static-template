import MagicString from 'magic-string'
import type { Expression, Node } from 'oxc-parser'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import type { ParsedSfc } from '../sfc/parse.js'
import {
  type AstScope,
  analyzeAstScope,
  isNonReferenceKeyPosition,
  normalizeEventHandlerExpr,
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
import { buildComputedRenameMap } from './dom-helpers.js'
import { buildPropSignalMap, rewriteReactivePropRefs } from './helpers/props/index.js'
import { tryRewriteSignalVarDecl, type ModelBoxInfo } from './helpers/props/model-codegen.js'
import {
  rewriteAllEmitCalls,
  rewriteBrowserImportStatement,
  rewriteEmitCallInExpr,
} from './helpers/shared-transform.js'
import { getStaticTemplateRefNames } from './helpers/template-ref/index.js'
import {
  tryRewriteComposableMemberChain,
  type TextPatch,
} from './helpers/signal-imports/member-chain.js'
export { addSignalRuntimeImport, buildSignalEffectLines } from './helpers/signal-imports/index.js'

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
  emitCallbackMap: ReadonlyMap<string, string> | undefined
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
      templateRefNames: getStaticTemplateRefNames(analyzed),
      knownSignalBoxes: new Set([
        ...analyzed.refs.keys(),
        ...analyzed.models.keys(),
        ...analyzed.computeds.keys(),
      ]),
      unwrapNames,
      objectVars,
      propSignalMap: analyzed.useSignalRuntime ? buildPropSignalMap(analyzed) : new Map(),
      emitCallbackMap: analyzed.hygiene?.emitCallbackMap,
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
      ...analyzed.models.keys(),
      ...analyzed.computeds.keys(),
      ...analyzed.composableBindings,
      ...analyzed.derivedReactiveVars,
    ]),
    objectVars: new Set([
      ...analyzed.composableObjectVars,
      ...analyzed.composableBindings,
      ...analyzed.derivedReactiveVars,
    ]),
  }
}

export function rewriteTemplateExpr(
  rawExpr: string,
  analyzed: AnalyzedScript,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = EMPTY_SET,
  isEventHandler: boolean | 'callback' = false,
  parentIsValueAccess = false,
): string {
  const expr = isEventHandler ? normalizeEventHandlerExpr(rawExpr) : rawExpr
  const meta = getCachedTemplateExprMeta(analyzed)
  if (!analyzed.useSignalRuntime) {
    const rewritten = rewriteExpressionForRuntime(
      expr,
      meta.computedNames,
      meta.templateRefNames,
      staticSubs,
      localVars,
      meta.computedRenames,
    )
    return isEventHandler
      ? rewriteEmitCallInExpr(rewritten, analyzed.emitVarName, localVars, meta.emitCallbackMap)
      : rewritten
  }

  const staticRewritten = rewriteExpressionForRuntime(
    expr,
    EMPTY_SET,
    EMPTY_SET,
    staticSubs,
    localVars,
  )
  const signalRewritten = rewriteSignalExpr(
    staticRewritten,
    meta.unwrapNames,
    meta.objectVars,
    localVars,
    isEventHandler,
    meta.propSignalMap,
    meta.knownSignalBoxes,
    meta.unrefFnName,
    parentIsValueAccess,
  )
  return isEventHandler
    ? rewriteEmitCallInExpr(signalRewritten, analyzed.emitVarName, localVars, meta.emitCallbackMap)
    : signalRewritten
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
  rootParentIsValueAccess = false,
): string {
  let parsed: { expr: Expression; offsetShift: number }
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }

  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const patches: TextPatch[] = []

  const walkSubtree = (
    rootNode: Node,
    targetPatches: TextPatch[] = patches,
    startScope: AstScope = analysis.rootScope,
  ): void => {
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
              targetPatches.push({ start, end, replacement: `${name}: ${propSig}.value` })
            } else if (unwrapNames.has(name)) {
              targetPatches.push({ start, end, replacement: `${name}: ${unrefFn}(${name})` })
            }
          }
          return false
        }

        if (node.type === 'MemberExpression') {
          const isCallee = parent?.type === 'CallExpression' && key === 'callee'
          const isDirectWrite =
            (parent?.type === 'AssignmentExpression' && key === 'left') ||
            (parent?.type === 'UpdateExpression' && key === 'argument')
          if (!isCallee && !isDirectWrite) {
            const parentIsValueAccess =
              (rootParentIsValueAccess && node === parsed.expr) ||
              (parent?.type === 'MemberExpression' &&
                key === 'object' &&
                !parent.computed &&
                parent.property.type === 'Identifier' &&
                parent.property.name === 'value')
            const rewritten = tryRewriteComposableMemberChain({
              node,
              expr,
              shift,
              unrefFn,
              scope,
              isBoundLocally,
              propSignalMap,
              objectVars,
              parentIsValueAccess,
              walkSubtree,
            })
            if (rewritten !== null) {
              targetPatches.push({ start, end, replacement: rewritten })
              return false
            }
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
              targetPatches.push({ start, end, replacement: `${propSig}.value` })
            } else if (unwrapNames.has(node.name)) {
              const replacement = isDirectWrite ? `${node.name}.value` : `${unrefFn}(${node.name})`
              targetPatches.push({ start, end, replacement })
            }
          }
          return false
        }

        return undefined
      },
      startScope === analysis.rootScope ? analysis : { ...analysis, rootScope: startScope },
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
      } else if (callee.type === 'MemberExpression') {
        let base: Node = callee.object
        while (base.type === 'MemberExpression') base = base.object
        if (
          base.type === 'Identifier' &&
          !localVars.has(base.name) &&
          (isEventBoxed(base.name) || objectVars.has(base.name))
        ) {
          walkSubtree(callee.object)
        }
        if (callee.computed) walkSubtree(callee.property)
      } else if (callee.type !== 'Identifier') {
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
  modelBoxMap?: ReadonlyMap<string, ModelBoxInfo>
  staticScope?: Record<string, unknown>
  topImports: string[]
  usedNpmPackages: string[]
}): string {
  const { sfc, analyzed, queryRoot, vendorPrefix, emitVarName, rootElementSelectors } = args
  const { templateRefElVarByKey, localModuleImportMap, foldedRefInits, propSignalMap } = args
  const { modelBoxMap, staticScope, topImports, usedNpmPackages } = args

  if (!sfc.scriptContent) return ''
  const source = sfc.scriptContent
  const program = sfc.scriptAst ?? parseScriptAst(source, false).program
  const ms = new MagicString(source)
  const localBrowserIndices = new Set(analyzed.localBrowserImports.map((i) => i.statementIndex))
  const skipPropRewriteIndices = new Set<number>()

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
        componentNames: analyzed.componentImports,
      })
      return
    }
    if (
      stmt.type === 'VariableDeclaration' &&
      tryRewriteSignalVarDecl({
        stmt,
        index,
        source,
        filePath: sfc.filePath,
        analyzed,
        queryRoot,
        rootElementSelectors,
        templateRefElVarByKey,
        foldedRefInits,
        propSignalMap,
        modelBoxMap,
        staticScope,
        ms,
        skipPropRewriteIndices,
      })
    ) {
      return
    }
    if (emitVarName) rewriteAllEmitCalls(stmt, ms, emitVarName, analyzed.hygiene?.emitCallbackMap)
  })

  if (propSignalMap && propSignalMap.size > 0) {
    rewriteReactivePropRefs(
      program,
      analyzed.browserStatementIndices,
      propSignalMap,
      ms,
      skipPropRewriteIndices,
    )
  }

  const editedTs = ms.toString().trim()
  return editedTs ? stripTypeScriptCached(editedTs, 'component.ts') : ''
}
