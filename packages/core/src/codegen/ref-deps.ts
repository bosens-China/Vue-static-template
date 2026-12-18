import { NODE_TYPES, type TemplateChildNode } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import { computedGetterName } from '../utils/expr.js'
import { toPascalCase } from '../utils/html.js'
import type {
  ComponentRenderBindings,
  DynamicForBlock,
  DynamicIfBlock,
} from '../compiler/context.js'
import { parseForExpression } from '../compiler/render-helpers.js'
import { buildForLocalVars, findForDirective } from './helpers/dynamic-for.js'
import { formatPropKeyExpr } from './helpers/props/index.js'
import { wrapNullishFallback } from './helpers/shared-transform.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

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
    const ids = extractFreeIdentifiers(def.getterExpr)
    directDeps.set(name, ids)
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
    collectTemplateNodeExprDeps(br.nodes, addFromRawExpr, EMPTY_SET)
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
  collectTemplateNodeExprDeps([block.templateNode], addFromRawExpr, outerLocals)
  return deps
}

function collectTemplateNodeExprDeps(
  nodes: TemplateChildNode[],
  onExpr: (raw: string, localVars: ReadonlySet<string>) => void,
  localVars: ReadonlySet<string>,
): void {
  for (const node of nodes) {
    if (node.type === NODE_TYPES.INTERPOLATION) {
      onExpr(node.content.content.trim(), localVars)
    } else if (node.type === NODE_TYPES.ELEMENT) {
      const forDir = findForDirective(node)
      let childLocals = localVars
      if (forDir?.exp) {
        const raw = forDir.exp.content.trim()
        try {
          const parsed = parseForExpression(raw, '<v-for>', forDir.loc.start.line)
          onExpr(parsed.sourceExpr, localVars)
          childLocals = buildForLocalVars(
            localVars,
            parsed.valuePattern,
            parsed.indexVar,
            parsed.keyVar,
          )
        } catch {
          onExpr(raw, localVars)
        }
      }
      for (const prop of node.props) {
        if (
          prop.type === NODE_TYPES.DIRECTIVE &&
          prop.name !== 'on' &&
          prop.name !== 'for' &&
          prop.exp
        ) {
          const isConditional =
            prop.name === 'if' || prop.name === 'else-if' || prop.name === 'else'
          onExpr(prop.exp.content.trim(), isConditional ? localVars : childLocals)
        }
      }
      collectTemplateNodeExprDeps(node.children, onExpr, childLocals)
    }
  }
}

export function buildTrackedUpdateEntries(
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
  resolveElVar: (name: string) => string,
  childHandleMap?: ReadonlyMap<number, string>,
): TrackedUpdateEntry[] {
  const refNames = new Set([...analyzed.refs.keys(), ...analyzed.reactivePropNames])
  const computedNames = new Set(analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(analyzed)
  const getterToComp = new Map<string, string>()
  for (const comp of computedNames) {
    getterToComp.set(computedGetterName(comp), comp)
  }

  const exprDeps = (expr: string): Set<string> =>
    collectExprRefDeps(expr, refNames, getterToComp, computedRefDeps)

  const entries: TrackedUpdateEntry[] = []

  for (const tb of bindings.textBindings) {
    const el = resolveElVar(tb.varName)
    entries.push({
      line: `if (${el}) ${el}.textContent = String(${wrapNullishFallback(tb.expr, "''")})`,
      deps: exprDeps(tb.expr),
    })
  }
  for (const hb of bindings.htmlBindings) {
    const el = resolveElVar(hb.varName)
    entries.push({
      line: `if (${el}) ${el}.innerHTML = String(${wrapNullishFallback(hb.expr, "''")})`,
      deps: exprDeps(hb.expr),
    })
  }
  for (const sb of bindings.showBindings) {
    const el = resolveElVar(sb.varName)
    entries.push({
      line: `if (${el}) ${el}.style.display = (${sb.expr}) ? '' : 'none'`,
      deps: exprDeps(sb.expr),
    })
  }
  for (const ab of bindings.attrBindings) {
    const el = resolveElVar(ab.varName)
    let line = ''
    if (ab.targetAttr === 'class') {
      const base = ab.staticClass ? `${JSON.stringify(ab.staticClass)} + ' ' + ` : ''
      line = `if (${el}) ${el}.className = (${base}__toClass(${ab.expr})).trim()`
    } else if (ab.targetAttr === 'style') {
      const base = ab.staticStyle ? `${JSON.stringify(ab.staticStyle + '; ')} + ` : ''
      line = `if (${el}) ${el}.setAttribute('style', (${base}__toStyle(${ab.expr})).trim())`
    } else if (ab.targetAttr === '*') {
      line = `if (${el}) { for (const [__k, __v] of Object.entries(${wrapNullishFallback(ab.expr, '{}')})) { if (__v == null || __v === false) ${el}.removeAttribute(__k); else ${el}.setAttribute(__k, __v === true ? '' : String(__v)) } }`
    } else if (ab.isBoolean) {
      line = `if (${el}) ${el}.toggleAttribute(${JSON.stringify(ab.targetAttr)}, Boolean(${ab.expr}))`
    } else {
      line = `if (${el}) { const __v = ${ab.expr}; if (__v == null || __v === false) ${el}.removeAttribute(${JSON.stringify(ab.targetAttr)}); else ${el}.setAttribute(${JSON.stringify(ab.targetAttr)}, String(__v)) }`
    }
    entries.push({ line, deps: exprDeps(ab.expr) })
  }
  for (const mb of bindings.modelBindings) {
    const el = resolveElVar(mb.varName)
    const valExpr = analyzed.useSignalRuntime ? `unref(${mb.targetVar})` : mb.targetVar
    let line = ''
    if (mb.tag === 'input' && mb.inputType === 'checkbox') {
      line = `if (${el}) ${el}.checked = Boolean(${valExpr})`
    } else if (mb.tag === 'input' && mb.inputType === 'radio') {
      line = `if (${el}) ${el}.checked = ${el}.value === String(${wrapNullishFallback(valExpr, "''")})`
    } else {
      const safeVal = wrapNullishFallback(valExpr, "''")
      line = `if (${el} && ${el}.value !== String(${safeVal})) ${el}.value = String(${safeVal})`
    }
    entries.push({ line, deps: new Set(refNames.has(mb.targetVar) ? [mb.targetVar] : []) })
  }
  bindings.dynamicIfBlocks.forEach((block, i) => {
    entries.push({
      line: `renderIf${i + 1}()`,
      deps: collectIfBlockRefDeps(block, refNames, computedNames, computedRefDeps),
      skipInitial: Boolean(block.prerendered),
    })
  })
  bindings.dynamicForBlocks.forEach((block, i) => {
    entries.push({
      line: `renderList${i + 1}()`,
      deps: collectForBlockRefDeps(block, refNames, computedNames, computedRefDeps),
      skipInitial: Boolean(block.prerendered),
    })
  })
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
    } else {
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
): RefUpdatePlan {
  const refNames = new Set([...analyzed.refs.keys(), ...analyzed.reactivePropNames])
  const entries = buildTrackedUpdateEntries(analyzed, bindings, resolveElVar, childHandleMap)

  if (entries.length === 0) {
    return { refUpdateFnMap: new Map(), updateFunctions: [], initLines: [], hasAnyUpdates: false }
  }

  const refUpdateFnMap = new Map<string, string>()
  const updateFunctions: Array<{ name: string; lines: string[] }> = []
  const coveredEntries = new Set<TrackedUpdateEntry>()
  const skippedInitLines = new Set<string>()

  for (const refName of refNames) {
    const matched = entries.filter((e) => e.deps.has(refName))
    if (matched.length === 0) continue
    const coalesced = coalesceTrackedEntries(matched)
    const lines = coalesced.map((c) => c.line)
    for (const c of coalesced) {
      if (c.skipInitial) skippedInitLines.add(c.line)
    }
    const fnName = refUpdateFnName(refName)
    refUpdateFnMap.set(refName, fnName)
    updateFunctions.push({ name: fnName, lines })
    for (const e of matched) coveredEntries.add(e)
  }

  // Fallback for any dynamic binding not tied to a `ref` (e.g. mutated `let` var)
  const uncoveredEntries = entries.filter((e) => !coveredEntries.has(e))
  if (uncoveredEntries.length > 0) {
    const coalesced = coalesceTrackedEntries(uncoveredEntries)
    for (const c of coalesced) {
      if (c.skipInitial) skippedInitLines.add(c.line)
    }
    updateFunctions.push({ name: 'update', lines: coalesced.map((c) => c.line) })
  }

  // Build deduplicated initial render/hydration calls (skipping pre-rendered v-if/v-for & child sync)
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
