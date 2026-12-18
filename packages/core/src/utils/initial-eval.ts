import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from './ast.js'
import { evaluateStaticExpression } from './expr.js'
import { BOOLEAN_HTML_ATTRS, toPascalCase } from './html.js'

export interface InitialReactiveScope {
  scope: Record<string, unknown>
  evaluatedReactive: Set<string>
}

export function buildInitialReactiveScope(
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
): InitialReactiveScope {
  const scope: Record<string, unknown> = { ...staticScope }
  const evaluatedReactive = new Set<string>()

  for (const propName of analyzed.reactivePropNames) {
    if (propName in staticScope) {
      evaluatedReactive.add(propName)
    }
  }

  for (const [name, refDef] of analyzed.refs) {
    try {
      const ids = extractFreeIdentifiers(refDef.initExpr)
      let blocked = false
      for (const id of ids) {
        if (analyzed.reactiveVarNames.has(id) && !evaluatedReactive.has(id)) {
          blocked = true
          break
        }
      }
      if (blocked) continue
      scope[name] = evaluateStaticExpression(refDef.initExpr, scope, '<initial>')
      evaluatedReactive.add(name)
    } catch {
      continue
    }
  }

  for (const [name, compDef] of analyzed.computeds) {
    try {
      const ids = extractFreeIdentifiers(compDef.getterExpr)
      let blocked = false
      for (const id of ids) {
        if (analyzed.reactiveVarNames.has(id) && !evaluatedReactive.has(id)) {
          blocked = true
          break
        }
      }
      if (blocked) continue
      const unwrapped = compDef.getterExpr.replace(
        /\b([A-Za-z_$][\w$]*)\.value\b/g,
        (m, id: string) => (analyzed.reactiveVarNames.has(id) ? id : m),
      )
      const fn = evaluateStaticExpression(unwrapped, scope, '<initial>')
      if (typeof fn === 'function') {
        scope[name] = (fn as () => unknown)()
        evaluatedReactive.add(name)
      }
    } catch {
      continue
    }
  }

  return { scope, evaluatedReactive }
}

export function tryEvaluateInitialExpr(
  expr: string,
  initial: InitialReactiveScope,
  reactiveVarNames: ReadonlySet<string>,
  localStaticVars: ReadonlySet<string> = new Set(),
): { ok: true; value: unknown } | { ok: false } {
  const ids = extractFreeIdentifiers(expr)
  for (const id of ids) {
    if (localStaticVars.has(id)) continue
    if (reactiveVarNames.has(id) && !initial.evaluatedReactive.has(id)) {
      return { ok: false }
    }
  }
  try {
    return { ok: true, value: evaluateStaticExpression(expr, initial.scope, '<initial>') }
  } catch {
    return { ok: false }
  }
}

export function templateHasInteractiveNodes(
  nodes: TemplateChildNode[],
  analyzed: AnalyzedScript,
): boolean {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (isImportedComponentTag(node, analyzed)) return true
    for (const prop of node.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE && prop.name === 'ref') return true
      if (prop.type === NODE_TYPES.DIRECTIVE && (prop.name === 'on' || prop.name === 'model')) {
        return true
      }
    }
    if (templateHasInteractiveNodes(node.children, analyzed)) return true
  }
  return false
}

function isImportedComponentTag(el: TemplateElementNode, analyzed: AnalyzedScript): boolean {
  return (
    analyzed.componentImports.has(el.tag) || analyzed.componentImports.has(toPascalCase(el.tag))
  )
}

export interface ForLoopEntry {
  val: unknown
  idx: unknown
  third: unknown
}

export function buildForEntries(sourceVal: unknown): ForLoopEntry[] {
  const entries: ForLoopEntry[] = []
  if (typeof sourceVal === 'number') {
    for (let n = 1; n <= sourceVal; n++) entries.push({ val: n, idx: n - 1, third: n - 1 })
  } else if (Array.isArray(sourceVal)) {
    sourceVal.forEach((v, i) => entries.push({ val: v, idx: i, third: i }))
  } else if (sourceVal && typeof sourceVal === 'object') {
    Object.entries(sourceVal as Record<string, unknown>).forEach(([k, v], i) => {
      entries.push({ val: v, idx: k, third: i })
    })
  }
  return entries
}

export function applyInitialDynamicAttr(
  attrName: string,
  expr: string,
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
  attrs: Map<string, string | boolean>,
): void {
  if (attrName === 'class' || attrName === 'style') return
  const initial = buildInitialReactiveScope(staticScope, analyzed)
  const res = tryEvaluateInitialExpr(expr, initial, analyzed.reactiveVarNames)
  if (!res.ok) return
  if (BOOLEAN_HTML_ATTRS.has(attrName)) {
    if (res.value) attrs.set(attrName, true)
  } else if (res.value !== null && res.value !== undefined && res.value !== false) {
    attrs.set(attrName, String(res.value))
  }
}

export function collectPropDerivedNames(analyzed: AnalyzedScript): {
  propNames: Set<string>
  propDerivedConsts: Map<string, string>
} {
  const propNames = new Set(analyzed.props.map((p) => p.localName))
  const propDerivedConsts = new Map<string, string>()
  const tracked = new Set(propNames)

  for (const sc of analyzed.staticConsts) {
    const ids = extractFreeIdentifiers(sc.initExpr)
    for (const id of ids) {
      if (tracked.has(id)) {
        propDerivedConsts.set(sc.name, sc.initExpr)
        tracked.add(sc.name)
        break
      }
    }
  }
  return { propNames, propDerivedConsts }
}
