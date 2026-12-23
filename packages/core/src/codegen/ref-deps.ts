import type {
  ComponentRenderBindings,
  DynamicForBlock,
  DynamicIfBlock,
} from '../compiler/context.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import { computedGetterName } from '../utils/expr.js'
import { toPascalCase } from '../utils/html.js'
import { buildNativeModelSyncLine } from './dom-helpers.js'
import { buildForLocalVars } from './helpers/dynamic-for.js'
import type { DomHelperNames, IdentifierAllocator } from './helpers/hygiene/index.js'
import { formatPropKeyExpr } from './helpers/props/index.js'
import { walkTemplateNodeExpressions } from './helpers/pruning/watch.js'
import { wrapNullishFallback } from './helpers/shared-transform.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

const DEFAULT_DOM_HELPERS: DomHelperNames = {
  toClass: '__toClass',
  toStyle: '__toStyle',
  bindAttrs: '__bindAttrs',
  replaceAnchor: '__replaceAnchor',
  reconcileKeyed: '__reconcileKeyed',
  safeMount: 'safeMount',
  hydrateOnVisible: 'hydrateOnVisible',
  hydrateOnIdle: 'hydrateOnIdle',
  hydrateOnMediaQuery: 'hydrateOnMediaQuery',
}

export interface TrackedUpdateEntry {
  line: string
  deps: Set<string>
  skipInitial?: boolean
  childSync?: { handleVar: string; key: string; expr: string }
}

export interface RefUpdatePlan {
  refUpdateFnMap: Map<string, string>
  updateFunctions: Array<{ name: string; lines: string[] }>
  initLines: string[]
  hasAnyUpdates: boolean
}

export function refUpdateFnName(refName: string): string {
  return `update${toPascalCase(refName)}`
}

export function buildComputedRefDeps(analyzed: AnalyzedScript): Map<string, Set<string>> {
  const refNames = new Set([...analyzed.refs.keys(), ...analyzed.reactivePropNames])
  const computedNames = new Set(analyzed.computeds.keys())
  const directDeps = new Map<string, Set<string>>()

  for (const [name, def] of analyzed.computeds) {
    directDeps.set(name, extractFreeIdentifiers(def.getterExpr))
  }

  const resolved = new Map<string, Set<string>>()
  const resolve = (compName: string, visiting: Set<string>): Set<string> => {
    const cached = resolved.get(compName)
    if (cached) return cached
    if (visiting.has(compName)) return new Set()
    visiting.add(compName)

    const out = new Set<string>()
    for (const id of directDeps.get(compName) ?? []) {
      if (refNames.has(id)) {
        out.add(id)
      } else if (computedNames.has(id)) {
        for (const dep of resolve(id, visiting)) out.add(dep)
      }
    }
    visiting.delete(compName)
    resolved.set(compName, out)
    return out
  }

  for (const name of computedNames) {
    resolve(name, new Set())
  }
  return resolved
}

export function collectExprRefDeps(
  expr: string,
  refNames: ReadonlySet<string>,
  getterToComp: ReadonlyMap<string, string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const deps = new Set<string>()
  for (const id of extractFreeIdentifiers(expr)) {
    if (refNames.has(id)) {
      deps.add(id)
    } else if (getterToComp.has(id)) {
      const compName = getterToComp.get(id)!
      for (const r of computedRefDeps.get(compName) ?? []) deps.add(r)
    }
  }
  return deps
}

export function collectIfBlockRefDeps(
  block: DynamicIfBlock,
  refNames: ReadonlySet<string>,
  computedNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const deps = new Set<string>()
  const addFromRawExpr = (raw: string, localVars: ReadonlySet<string>): void => {
    for (const id of extractFreeIdentifiers(raw)) {
      if (localVars.has(id)) continue
      if (refNames.has(id)) deps.add(id)
      else if (computedNames.has(id)) {
        for (const r of computedRefDeps.get(id) ?? []) deps.add(r)
      }
    }
  }

  for (const br of block.branches) {
    if (br.condition) addFromRawExpr(br.condition, EMPTY_SET)
    walkTemplateNodeExpressions(br.nodes, EMPTY_SET, addFromRawExpr, false)
  }
  return deps
}

export function collectForBlockRefDeps(
  block: DynamicForBlock,
  refNames: ReadonlySet<string>,
  computedNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const deps = new Set<string>()
  const addFromRawExpr = (raw: string, localVars: ReadonlySet<string>): void => {
    for (const id of extractFreeIdentifiers(raw)) {
      if (localVars.has(id)) continue
      if (refNames.has(id)) deps.add(id)
      else if (computedNames.has(id)) {
        for (const r of computedRefDeps.get(id) ?? []) deps.add(r)
      }
    }
  }

  addFromRawExpr(block.sourceExpr, EMPTY_SET)
  const outerLocals = buildForLocalVars(EMPTY_SET, block.valueVar, block.indexVar, block.keyVar)
  walkTemplateNodeExpressions([block.templateNode], outerLocals, addFromRawExpr, false)
  return deps
}

export interface TrackedEntriesOptions {
  domHelpers?: DomHelperNames
  ifEntries?: ReadonlyArray<{ line: string; deps: Set<string>; skipInitial: boolean }>
  forEntries?: ReadonlyArray<{ line: string; deps: Set<string>; skipInitial: boolean }>
}

export function buildTrackedUpdateEntries(
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
  resolveElVar: (name: string) => string,
  childHandleMap?: ReadonlyMap<number, string>,
  extra?: TrackedEntriesOptions,
): TrackedUpdateEntry[] {
  const domHelpers = extra?.domHelpers ?? analyzed.hygiene?.domHelpers ?? DEFAULT_DOM_HELPERS
  const refNames = new Set([...analyzed.refs.keys(), ...analyzed.reactivePropNames])
  const computedNames = new Set(analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(analyzed)
  const getterToComp = new Map<string, string>()
  for (const comp of computedNames) {
    getterToComp.set(analyzed.computedGetterMap?.get(comp) ?? computedGetterName(comp), comp)
  }

  const exprDeps = (expr: string): Set<string> =>
    collectExprRefDeps(expr, refNames, getterToComp, computedRefDeps)

  const entries: TrackedUpdateEntry[] = []

  for (const tb of bindings.textBindings) {
    const el = resolveElVar(tb.varName)
    entries.push({
      line: `if (${el}) { const __t = String(${wrapNullishFallback(tb.expr, "''")}); if (${el}.textContent !== __t) ${el}.textContent = __t }`,
      deps: exprDeps(tb.expr),
    })
  }
  for (const hb of bindings.htmlBindings) {
    const el = resolveElVar(hb.varName)
    entries.push({
      line: `if (${el}) { const __h = String(${wrapNullishFallback(hb.expr, "''")}); if (${el}.innerHTML !== __h) ${el}.innerHTML = __h }`,
      deps: exprDeps(hb.expr),
    })
  }
  for (const ab of bindings.attrBindings) {
    const el = resolveElVar(ab.varName)
    let line = ''
    if (ab.targetAttr === 'class') {
      const base = ab.staticClass ? `${JSON.stringify(ab.staticClass)} + ' ' + ` : ''
      line = `if (${el}) { const __c = (${base}${domHelpers.toClass}(${ab.expr})).trim(); if (__c) ${el}.setAttribute('class', __c); else ${el}.removeAttribute('class') }`
    } else if (ab.targetAttr === 'style') {
      const base = ab.staticStyle ? `${JSON.stringify(ab.staticStyle + '; ')} + ` : ''
      line = `if (${el}) { const __s = (${base}${domHelpers.toStyle}(${ab.expr})).trim(); if (__s) ${el}.setAttribute('style', __s); else ${el}.removeAttribute('style'); if (${el}.__vsh) ${el}.style.display = 'none' }`
    } else if (ab.targetAttr === '*') {
      line = `if (${el}) ${domHelpers.bindAttrs}(${el}, Object.entries(${wrapNullishFallback(ab.expr, '{}')}), ${JSON.stringify(ab.staticClass ?? '')}, ${JSON.stringify(ab.staticStyle ?? '')})`
    } else if (ab.isBoolean) {
      line = `if (${el}) ${el}.toggleAttribute(${JSON.stringify(ab.targetAttr)}, Boolean(${ab.expr}))`
    } else {
      line = `if (${el}) { const __v = ${ab.expr}; if (__v == null || __v === false) ${el}.removeAttribute(${JSON.stringify(ab.targetAttr)}); else ${el}.setAttribute(${JSON.stringify(ab.targetAttr)}, String(__v)) }`
    }
    entries.push({ line, deps: exprDeps(ab.expr) })
  }
  for (const sb of bindings.showBindings) {
    const el = resolveElVar(sb.varName)
    entries.push({
      line: `if (${el}) { ${el}.__vsh = !(${sb.expr}); ${el}.style.display = (${sb.expr}) ? '' : 'none' }`,
      deps: exprDeps(sb.expr),
    })
  }

  if (extra?.ifEntries) {
    for (const ie of extra.ifEntries) entries.push(ie)
  } else {
    bindings.dynamicIfBlocks.forEach((block, i) => {
      entries.push({
        line: `renderIf${i + 1}()`,
        deps: collectIfBlockRefDeps(block, refNames, computedNames, computedRefDeps),
        skipInitial: Boolean(block.prerendered),
      })
    })
  }

  if (extra?.forEntries) {
    for (const fe of extra.forEntries) entries.push(fe)
  } else {
    bindings.dynamicForBlocks.forEach((block, i) => {
      entries.push({
        line: `renderList${i + 1}()`,
        deps: collectForBlockRefDeps(block, refNames, computedNames, computedRefDeps),
        skipInitial: Boolean(block.prerendered),
      })
    })
  }

  for (const mb of bindings.modelBindings) {
    const el = resolveElVar(mb.varName)
    const line = buildNativeModelSyncLine({
      el,
      tag: mb.tag,
      inputType: mb.inputType,
      valueExpr: mb.valueExpr,
      isMultipleSelect: mb.isMultipleSelect,
      guardEl: true,
    })
    const deps = exprDeps(mb.valueExpr)
    for (const tv of mb.targetVars ?? (mb.targetVar ? [mb.targetVar] : [])) {
      if (refNames.has(tv)) deps.add(tv)
    }
    entries.push({ line, deps })
  }

  if (!analyzed.useSignalRuntime && childHandleMap && childHandleMap.size > 0) {
    bindings.childInits.forEach((child, i) => {
      const handleVar = childHandleMap.get(i)
      if (!handleVar) return
      for (const rp of child.runtimeProps) {
        if (!rp.isDynamic) continue
        entries.push({
          line: `${handleVar}?.update({ ${formatPropKeyExpr(rp.key)}: ${rp.expr} })`,
          deps: exprDeps(rp.expr),
          skipInitial: true,
          childSync: { handleVar, key: rp.key, expr: rp.expr },
        })
      }
    })
  }

  return entries
}

function coalesceTrackedEntries(
  matched: readonly TrackedUpdateEntry[],
): Array<{ line: string; skipInitial: boolean }> {
  const out: Array<{ line: string; skipInitial: boolean }> = []
  const byHandle = new Map<string, { props: string[]; outIdx: number }>()
  for (const entry of matched) {
    if (entry.childSync) {
      const { handleVar, key, expr } = entry.childSync
      const pair = `${formatPropKeyExpr(key)}: ${expr}`
      const existing = byHandle.get(handleVar)
      if (existing) {
        existing.props.push(pair)
        out[existing.outIdx] = {
          line: `${handleVar}?.update({ ${existing.props.join(', ')} })`,
          skipInitial: true,
        }
      } else {
        byHandle.set(handleVar, { props: [pair], outIdx: out.length })
        out.push({ line: `${handleVar}?.update({ ${pair} })`, skipInitial: true })
      }
    } else if (!out.some((o) => o.line === entry.line)) {
      out.push({ line: entry.line, skipInitial: Boolean(entry.skipInitial) })
    }
  }
  return out
}

export function buildRefUpdatePlan(
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
  resolveElVar: (name: string) => string,
  childHandleMap?: ReadonlyMap<number, string>,
  extra?: TrackedEntriesOptions & {
    plannedRefUpdateFnMap?: ReadonlyMap<string, string>
    mutatedRefs?: ReadonlySet<string>
    allocator?: IdentifierAllocator
  },
): RefUpdatePlan {
  const refNames = new Set([...analyzed.refs.keys(), ...analyzed.reactivePropNames])
  const entries = buildTrackedUpdateEntries(analyzed, bindings, resolveElVar, childHandleMap, extra)

  if (entries.length === 0 && (!extra?.mutatedRefs || extra.mutatedRefs.size === 0)) {
    return { refUpdateFnMap: new Map(), updateFunctions: [], initLines: [], hasAnyUpdates: false }
  }

  const refUpdateFnMap = new Map<string, string>()
  const updateFunctions: Array<{ name: string; lines: string[] }> = []
  const coveredEntries = new Set<TrackedUpdateEntry>()
  const skippedInitLines = new Set<string>()

  for (const refName of refNames) {
    const matched = entries.filter((e) => e.deps.has(refName))
    if (matched.length === 0 && !extra?.mutatedRefs?.has(refName)) continue
    const coalesced = coalesceTrackedEntries(matched)
    const lines = coalesced.map((c) => c.line)
    for (const c of coalesced) {
      if (c.skipInitial) skippedInitLines.add(c.line)
    }
    const fnName =
      extra?.plannedRefUpdateFnMap?.get(refName) ??
      (extra?.allocator
        ? extra.allocator.allocate(refUpdateFnName(refName))
        : refUpdateFnName(refName))
    refUpdateFnMap.set(refName, fnName)
    updateFunctions.push({ name: fnName, lines })
    for (const e of matched) coveredEntries.add(e)
  }

  const uncoveredEntries = entries.filter((e) => !coveredEntries.has(e))
  if (uncoveredEntries.length > 0) {
    const coalesced = coalesceTrackedEntries(uncoveredEntries)
    for (const c of coalesced) {
      if (c.skipInitial) skippedInitLines.add(c.line)
    }
    const fallbackFn = extra?.allocator ? extra.allocator.allocate('update') : 'update'
    updateFunctions.push({ name: fallbackFn, lines: coalesced.map((c) => c.line) })
  }

  const initLines: string[] = []
  const seenInit = new Set<string>()
  for (const fn of updateFunctions) {
    const canCallWholeFn =
      fn.lines.length > 0 && fn.lines.every((l) => !skippedInitLines.has(l) && !seenInit.has(l))
    if (canCallWholeFn) {
      initLines.push(`${fn.name}()`)
      for (const l of fn.lines) seenInit.add(l)
    } else {
      for (const l of fn.lines) {
        if (!skippedInitLines.has(l) && !seenInit.has(l)) {
          initLines.push(l)
          seenInit.add(l)
        }
      }
    }
  }

  return { refUpdateFnMap, updateFunctions, initLines, hasAnyUpdates: true }
}
