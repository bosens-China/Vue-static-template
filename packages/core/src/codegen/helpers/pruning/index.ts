import type { ComponentRenderBindings } from '../../../compiler/context.js'
import { hasAnyRenderBindings } from '../../../compiler/render-helpers.js'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../../sfc/parse.js'
import { detectSignalRuntimeUsage } from '../../../sfc/script-props.js'
import {
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  parseJsExpression,
} from '../../../utils/ast.js'
import { computedGetterName } from '../../../utils/expr.js'
import { buildComputedRefDeps } from '../../ref-deps.js'
import { buildForLocalVars } from '../dynamic-for.js'
import { buildSignalToPropMap } from '../props/index.js'
import { collectRefMutationsAndEscapes, isPureExpression } from './ast.js'
import {
  collectTemplateNodesIds,
  computePureComputeds,
  isLazyWatchCall,
  walkTemplateNodeExpressions,
} from './watch.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

interface StmtAnalysis {
  index: number
  kind: 'alwaysLive' | 'decl' | 'lazyWatch'
  declaredNames: string[]
  referencedIds: Set<string>
  watchedRefs: Set<string>
}

function collectTemplateRefsAndIds(
  bindings: ComponentRenderBindings,
  refNames: ReadonlySet<string>,
  computedNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
  getterToComp: ReadonlyMap<string, string>,
  sigToProp: ReadonlyMap<string, string>,
): {
  templateReadIds: Set<string>
  templateWrittenRefs: Set<string>
  templateUsedRefs: Set<string>
} {
  const templateReadIds = new Set<string>()
  const templateWrittenRefs = new Set<string>()
  const addExprIds = (expr: string): void => {
    for (const rawId of extractFreeIdentifiers(expr)) {
      templateReadIds.add(sigToProp.get(rawId) ?? getterToComp.get(rawId) ?? rawId)
    }
  }

  for (const b of bindings.textBindings) addExprIds(b.expr)
  for (const b of bindings.htmlBindings) addExprIds(b.expr)
  for (const b of bindings.attrBindings) addExprIds(b.expr)
  for (const b of bindings.showBindings) addExprIds(b.expr)
  for (const b of bindings.modelBindings) {
    addExprIds(b.valueExpr)
    addExprIds(b.assignLhs)
    for (const tv of b.targetVars ?? (b.targetVar ? [b.targetVar] : [])) {
      templateReadIds.add(tv)
      if (refNames.has(tv)) templateWrittenRefs.add(tv)
    }
  }
  for (const b of bindings.eventBindings) {
    addExprIds(b.handlerExpr)
    try {
      const parsed = parseJsExpression(b.handlerExpr)
      collectRefMutationsAndEscapes(parsed.expr, refNames, EMPTY_SET, templateWrittenRefs)
    } catch {
      for (const id of extractFreeIdentifiers(b.handlerExpr)) {
        if (refNames.has(id)) templateWrittenRefs.add(id)
      }
    }
  }
  const addRootRefsFromExpr = (raw: string, scope: ReadonlySet<string>, out: Set<string>): void => {
    for (const id of extractFreeIdentifiers(raw)) {
      if (scope.has(id)) continue
      if (refNames.has(id)) out.add(id)
      else if (computedNames.has(id)) {
        for (const r of computedRefDeps.get(id) ?? []) out.add(r)
      }
    }
  }
  const collectDynamicModelWrites = (
    nodes: readonly import('../../../sfc/parse.js').TemplateChildNode[],
    locals: ReadonlySet<string>,
    seedForRefs?: ReadonlySet<string>,
  ): void => {
    const activeForRefs = new Set<string>(seedForRefs)
    walkTemplateNodeExpressions(
      nodes,
      locals,
      (raw, scope, dirName) => {
        if (dirName === 'for') {
          addRootRefsFromExpr(raw, scope, activeForRefs)
        } else if (dirName === 'model') {
          addRootRefsFromExpr(raw, scope, templateWrittenRefs)
          for (const id of extractFreeIdentifiers(raw)) {
            if (scope.has(id)) {
              for (const r of activeForRefs) templateWrittenRefs.add(r)
            }
          }
        }
      },
      false,
    )
  }
  for (const b of bindings.dynamicIfBlocks) {
    for (const br of b.branches) {
      if (br.condition) addExprIds(br.condition)
      collectTemplateNodesIds(br.nodes, templateReadIds, EMPTY_SET)
      collectDynamicModelWrites(br.nodes, EMPTY_SET)
    }
  }
  for (const b of bindings.dynamicForBlocks) {
    addExprIds(b.sourceExpr)
    const outerForRefs = new Set<string>()
    addRootRefsFromExpr(b.sourceExpr, EMPTY_SET, outerForRefs)
    const locals = buildForLocalVars(EMPTY_SET, b.valueVar, b.indexVar, b.keyVar)
    collectTemplateNodesIds([b.templateNode], templateReadIds, locals)
    collectDynamicModelWrites([b.templateNode], locals, outerForRefs)
  }
  for (const c of bindings.childInits) {
    for (const rp of c.runtimeProps) addExprIds(rp.expr)
    for (const cb of c.eventCallbacks) {
      addExprIds(cb.handlerExpr)
      if (cb.modelTargetVar && refNames.has(cb.modelTargetVar)) {
        templateWrittenRefs.add(cb.modelTargetVar)
      } else {
        try {
          const parsed = parseJsExpression(cb.handlerExpr)
          collectRefMutationsAndEscapes(parsed.expr, refNames, EMPTY_SET, templateWrittenRefs)
        } catch {
          // Ignore unparseable handler snippets
        }
      }
    }
  }

  const templateUsedRefs = new Set<string>()
  for (const id of templateReadIds) {
    if (refNames.has(id)) templateUsedRefs.add(id)
    else if (computedNames.has(id)) {
      for (const r of computedRefDeps.get(id) ?? []) templateUsedRefs.add(r)
    }
  }

  return { templateReadIds, templateWrittenRefs, templateUsedRefs }
}

/**
 * Conservatively prune dead `ref`, `computed`, `useTemplateRef`, helper functions,
 * and unreachable non-immediate `watch(...)` statements left behind after static `v-if` pruning.
 */
export function pruneDeadScriptState(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
): AnalyzedScript {
  if (!sfc.scriptAst || analyzed.browserStatementIndices.size === 0 || analyzed.refs.size === 0) {
    return analyzed
  }

  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(analyzed)
  const getterToComp = new Map<string, string>()
  for (const name of computedNames) getterToComp.set(computedGetterName(name), name)

  const knownStaticIds = new Set<string>([
    ...analyzed.props
      .filter((p) => !analyzed.reactivePropNames.has(p.localName))
      .map((p) => p.localName),
    ...analyzed.staticConsts.map((c) => c.name),
    ...analyzed.useIdVars.map((u) => u.name),
  ])
  for (const imp of analyzed.staticDataImports) {
    for (const b of imp.bindings) knownStaticIds.add(b.localName)
  }

  const pureComputeds = computePureComputeds(analyzed, refNames, knownStaticIds)
  const sigToProp = buildSignalToPropMap(analyzed)
  const { templateReadIds, templateWrittenRefs, templateUsedRefs } = collectTemplateRefsAndIds(
    bindings,
    refNames,
    computedNames,
    computedRefDeps,
    getterToComp,
    sigToProp,
  )

  const refStmtIndices = new Set([...analyzed.refs.values()].map((r) => r.statementIndex))
  const computedStmtIndices = new Set([...analyzed.computeds.values()].map((c) => c.statementIndex))
  const tplRefStmtIndices = new Set(
    [...analyzed.templateRefs.values()].map((t) => t.statementIndex),
  )
  const body = sfc.scriptAst.body

  const analyses: StmtAnalysis[] = []
  for (const idx of analyzed.browserStatementIndices) {
    const stmt = body[idx]
    if (!stmt) continue
    const referencedIds = collectFreeIdentifiersFromNode(stmt)

    if (
      (refStmtIndices.has(idx) || computedStmtIndices.has(idx)) &&
      stmt.type === 'VariableDeclaration' &&
      stmt.declarations.length === 1
    ) {
      const decl = stmt.declarations[0]!
      const initArg = decl.init?.type === 'CallExpression' ? decl.init.arguments[0] : undefined
      const isPureArg = !initArg || isPureExpression(initArg)
      analyses.push({
        index: idx,
        kind: isPureArg ? 'decl' : 'alwaysLive',
        declaredNames: decl.id.type === 'Identifier' ? [decl.id.name] : [],
        referencedIds,
        watchedRefs: new Set(),
      })
      continue
    }

    if (
      tplRefStmtIndices.has(idx) &&
      stmt.type === 'VariableDeclaration' &&
      stmt.declarations.length === 1
    ) {
      const decl = stmt.declarations[0]!
      analyses.push({
        index: idx,
        kind: 'decl',
        declaredNames: decl.id.type === 'Identifier' ? [decl.id.name] : [],
        referencedIds,
        watchedRefs: new Set(),
      })
      continue
    }

    if (stmt.type === 'FunctionDeclaration' && stmt.id) {
      analyses.push({
        index: idx,
        kind: 'decl',
        declaredNames: [stmt.id.name],
        referencedIds,
        watchedRefs: new Set(),
      })
      continue
    }

    // Only plain Identifier variable declarations with pure initializers are prunable; destructuring stays alwaysLive
    if (stmt.type === 'VariableDeclaration') {
      const names: string[] = []
      const allSimplePure = stmt.declarations.every((d) => {
        if (d.id.type !== 'Identifier') return false
        names.push(d.id.name)
        return !d.init || isPureExpression(d.init)
      })
      if (allSimplePure && names.length > 0) {
        analyses.push({
          index: idx,
          kind: 'decl',
          declaredNames: names,
          referencedIds,
          watchedRefs: new Set(),
        })
        continue
      }
    }

    const watchedRefs = isLazyWatchCall(
      stmt,
      refNames,
      computedRefDeps,
      pureComputeds,
      knownStaticIds,
    )
    analyses.push({
      index: idx,
      kind: watchedRefs ? 'lazyWatch' : 'alwaysLive',
      declaredNames: [],
      referencedIds,
      watchedRefs: watchedRefs ?? new Set(),
    })
  }

  const liveStmts = new Set<number>()
  const liveIds = new Set<string>(templateReadIds)
  const writtenOrEscapedRefs = new Set<string>(templateWrittenRefs)
  const scannedForWrites = new Set<number>()

  for (const item of analyses) {
    if (item.kind === 'alwaysLive') {
      liveStmts.add(item.index)
      for (const id of item.referencedIds) liveIds.add(id)
    }
  }

  let changed = true
  while (changed) {
    changed = false
    for (const idx of liveStmts) {
      if (scannedForWrites.has(idx)) continue
      scannedForWrites.add(idx)
      const stmt = body[idx]
      if (!stmt) continue
      const beforeSize = writtenOrEscapedRefs.size
      if (
        refStmtIndices.has(idx) &&
        stmt.type === 'VariableDeclaration' &&
        stmt.declarations[0]?.init
      ) {
        const init = stmt.declarations[0].init
        if (init.type === 'CallExpression') {
          for (const arg of init.arguments) {
            collectRefMutationsAndEscapes(arg, refNames, EMPTY_SET, writtenOrEscapedRefs)
          }
        }
      } else {
        collectRefMutationsAndEscapes(stmt, refNames, EMPTY_SET, writtenOrEscapedRefs)
      }
      if (writtenOrEscapedRefs.size > beforeSize) changed = true
    }

    for (const item of analyses) {
      if (liveStmts.has(item.index)) continue
      if (
        (item.kind === 'decl' && item.declaredNames.some((n) => liveIds.has(n))) ||
        (item.kind === 'lazyWatch' &&
          [...item.watchedRefs].some((r) => writtenOrEscapedRefs.has(r) || templateUsedRefs.has(r)))
      ) {
        liveStmts.add(item.index)
        for (const id of item.referencedIds) liveIds.add(id)
        changed = true
      }
    }
  }

  const prunedAnyRefOrWatch = analyses.some(
    (item) =>
      !liveStmts.has(item.index) && (item.kind === 'lazyWatch' || refStmtIndices.has(item.index)),
  )
  if (!prunedAnyRefOrWatch) return analyzed

  const nextBrowserIndices = new Set<number>()
  for (const idx of analyzed.browserStatementIndices) {
    if (liveStmts.has(idx)) nextBrowserIndices.add(idx)
  }

  const nextRefs = new Map(
    [...analyzed.refs.entries()].filter(([, def]) => nextBrowserIndices.has(def.statementIndex)),
  )
  const nextComputeds = new Map(
    [...analyzed.computeds.entries()].filter(([, def]) =>
      nextBrowserIndices.has(def.statementIndex),
    ),
  )
  const nextTemplateRefs = new Map(
    [...analyzed.templateRefs.entries()].filter(([, def]) =>
      nextBrowserIndices.has(def.statementIndex),
    ),
  )

  const removedNames = new Set<string>()
  for (const name of analyzed.refs.keys()) if (!nextRefs.has(name)) removedNames.add(name)
  for (const name of analyzed.computeds.keys()) if (!nextComputeds.has(name)) removedNames.add(name)

  const keepBindings = hasAnyRenderBindings(bindings)
  const nextEmitEvents =
    analyzed.emitVarName && !liveIds.has(analyzed.emitVarName) ? [] : analyzed.emitEvents

  let hasTopLevel = false
  for (const idx of nextBrowserIndices) {
    if (!refStmtIndices.has(idx) && !computedStmtIndices.has(idx) && !tplRefStmtIndices.has(idx)) {
      hasTopLevel = true
      break
    }
  }

  const pruned: AnalyzedScript = {
    ...analyzed,
    refs: nextRefs,
    computeds: nextComputeds,
    templateRefs: nextTemplateRefs,
    emitEvents: nextEmitEvents,
    browserStatementIndices: nextBrowserIndices,
    reactiveVarNames: new Set([...analyzed.reactiveVarNames].filter((n) => !removedNames.has(n))),
    hasTopLevelBrowserLogic: hasTopLevel,
    useSignalRuntime: keepBindings
      ? analyzed.useSignalRuntime
      : analyzed.localBrowserImports.some((i) => nextBrowserIndices.has(i.statementIndex)),
    usedReactivityApis: new Set<string>(),
  }

  detectSignalRuntimeUsage(sfc.scriptAst, pruned, nextBrowserIndices)
  return pruned
}
