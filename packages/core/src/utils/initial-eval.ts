import type { Expression } from 'oxc-parser'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import {
  analyzeAstScope,
  extractFreeIdentifiers,
  parseJsExpression,
  walkScopedRuntimeAst,
} from './ast.js'
import { applyPatches, evaluateStaticExpression, isDynamicExpression } from './expr.js'
import { BOOLEAN_HTML_ATTRS, keepsFalseAttrValue, toPascalCase } from './html.js'

export interface InitialReactiveScope {
  scope: Record<string, unknown>
  evaluatedReactive: Set<string>
}

const initialScopeCache = new WeakMap<
  Record<string, unknown>,
  WeakMap<AnalyzedScript, InitialReactiveScope>
>()

export function unwrapReactiveValueAccess(
  expr: string,
  unwrappedReactiveNames: ReadonlySet<string>,
): string {
  if (unwrappedReactiveNames.size === 0) return expr
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }
  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  walkScopedRuntimeAst(
    parsed.expr,
    (node, _parent, _key, scope) => {
      if (
        node.type === 'MemberExpression' &&
        !node.computed &&
        !node.optional &&
        node.object.type === 'Identifier' &&
        unwrappedReactiveNames.has(node.object.name) &&
        scope.find_owner(node.object.name) === null &&
        node.property.type === 'Identifier' &&
        node.property.name === 'value'
      ) {
        patches.push({
          start: node.start - shift,
          end: node.end - shift,
          replacement: node.object.name,
        })
        return false
      }
      return undefined
    },
    analysis,
  )

  return applyPatches(expr, patches)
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

  if (analyzed.probedComposableValues) {
    for (const [name, value] of analyzed.probedComposableValues) {
      scope[name] = value
      evaluatedReactive.add(name)
    }
  }

  const orderedDecls: Array<
    | { kind: 'ref'; name: string; expr: string; statementIndex: number }
    | { kind: 'computed'; name: string; expr: string; statementIndex: number }
  > = []

  for (const [name, modelDef] of analyzed.models) {
    if (Object.hasOwn(staticScope, name) && staticScope[name] !== undefined) {
      scope[name] = staticScope[name]
      evaluatedReactive.add(name)
    } else if (modelDef.defaultExpr !== null) {
      orderedDecls.push({
        kind: 'ref',
        name,
        expr: modelDef.defaultExpr,
        statementIndex: modelDef.statementIndex,
      })
    } else {
      scope[name] = undefined
      evaluatedReactive.add(name)
    }
  }

  for (const [name, refDef] of analyzed.refs) {
    orderedDecls.push({
      kind: 'ref',
      name,
      expr: refDef.initExpr,
      statementIndex: refDef.statementIndex,
    })
  }
  for (const [name, compDef] of analyzed.computeds) {
    orderedDecls.push({
      kind: 'computed',
      name,
      expr: compDef.getterExpr,
      statementIndex: compDef.statementIndex,
    })
  }
  orderedDecls.sort((a, b) => a.statementIndex - b.statementIndex)

  for (const decl of orderedDecls) {
    try {
      const ids = extractFreeIdentifiers(decl.expr)
      let blocked = false
      for (const id of ids) {
        if (analyzed.reactiveVarNames.has(id) && !evaluatedReactive.has(id)) {
          blocked = true
          break
        }
      }
      if (blocked) continue

      const unwrapped = unwrapReactiveValueAccess(decl.expr, evaluatedReactive)
      if (decl.kind === 'ref') {
        scope[decl.name] = evaluateStaticExpression(unwrapped, scope, '<initial>')
        evaluatedReactive.add(decl.name)
      } else {
        const fn = evaluateStaticExpression(unwrapped, scope, '<initial>')
        if (typeof fn === 'function') {
          scope[decl.name] = (fn as () => unknown)()
          evaluatedReactive.add(decl.name)
        }
      }
    } catch {
      continue
    }
  }

  return { scope, evaluatedReactive }
}

export function getInitialReactiveScope(
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
): InitialReactiveScope {
  let byAnalyzed = initialScopeCache.get(staticScope)
  if (!byAnalyzed) {
    byAnalyzed = new WeakMap()
    initialScopeCache.set(staticScope, byAnalyzed)
  }
  let cached = byAnalyzed.get(analyzed)
  if (!cached) {
    cached = buildInitialReactiveScope(staticScope, analyzed)
    byAnalyzed.set(analyzed, cached)
  }
  return cached
}

export function resolveStaticBranchCondition(
  cond: string,
  scope: Record<string, unknown>,
  reactiveVars: ReadonlySet<string>,
  localStaticVars: ReadonlySet<string>,
  filePath: string,
  line?: number,
): boolean | null {
  if (!isDynamicExpression(cond, reactiveVars, localStaticVars)) {
    return Boolean(evaluateStaticExpression(cond, scope, filePath, line))
  }
  try {
    const { expr, offsetShift } = parseJsExpression(cond)
    const evalNode = (node: Expression): boolean | null => {
      if (
        node.type === 'ParenthesizedExpression' ||
        node.type === 'TSAsExpression' ||
        node.type === 'TSSatisfiesExpression' ||
        node.type === 'TSNonNullExpression'
      ) {
        return evalNode(node.expression)
      }
      if (node.type === 'UnaryExpression' && node.operator === '!') {
        const inner = evalNode(node.argument)
        return inner === null ? null : !inner
      }
      if (node.type === 'LogicalExpression' && (node.operator === '&&' || node.operator === '||')) {
        const leftVal = evalNode(node.left)
        if (node.operator === '&&' && leftVal === false) return false
        if (node.operator === '||' && leftVal === true) return true
        const rightVal = evalNode(node.right)
        if (node.operator === '&&' && rightVal === false) return false
        if (node.operator === '||' && rightVal === true) return true
        if (node.operator === '&&' && leftVal === true && rightVal === true) return true
        if (node.operator === '||' && leftVal === false && rightVal === false) return false
        return null
      }
      const src = cond.slice(node.start - offsetShift, node.end - offsetShift)
      if (isDynamicExpression(src, reactiveVars, localStaticVars)) return null
      return Boolean(evaluateStaticExpression(src, scope, filePath, line))
    }
    return evalNode(expr)
  } catch {
    return null
  }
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
    if (node.type !== NODE_TYPES.ELEMENT || node.isVPre) continue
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
  } else if (typeof sourceVal === 'string') {
    Array.from(sourceVal).forEach((v, i) => entries.push({ val: v, idx: i, third: i }))
  } else if (
    sourceVal &&
    typeof sourceVal === 'object' &&
    typeof (sourceVal as Iterable<unknown>)[Symbol.iterator] === 'function'
  ) {
    Array.from(sourceVal as Iterable<unknown>).forEach((v, i) =>
      entries.push({ val: v, idx: i, third: i }),
    )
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
  localStaticVars?: ReadonlySet<string>,
): void {
  if (attrName === 'class' || attrName === 'style') return
  const initial = getInitialReactiveScope(staticScope, analyzed)
  const res = tryEvaluateInitialExpr(expr, initial, analyzed.reactiveVarNames, localStaticVars)
  if (!res.ok) return
  if (BOOLEAN_HTML_ATTRS.has(attrName)) {
    if (res.value) attrs.set(attrName, true)
    else attrs.delete(attrName)
  } else if (
    res.value !== null &&
    res.value !== undefined &&
    (res.value !== false || keepsFalseAttrValue(attrName))
  ) {
    attrs.set(attrName, String(res.value))
  } else {
    attrs.delete(attrName)
  }
}

/**
 * `const rootPrefix = page.rootPrefix` aliases of a top-level `const page = usePage()`.
 * In non-root components `rootPrefix` arrives per instance via `initXxx(root, { rootPrefix })`,
 * so these aliases behave like runtime props rather than build-time constants.
 */
export function collectRootPrefixAliasNames(analyzed: AnalyzedScript): Set<string> {
  const aliases = new Set<string>()
  const pageIds = new Set<string>()
  for (const d of analyzed.usePageDecls) {
    if (d.destructuredKeys) {
      for (const entry of d.destructuredKeys) {
        if (entry.pageKey === 'rootPrefix') aliases.add(entry.localName)
      }
    } else {
      const id = d.patternSrc.trim()
      if (/^[A-Za-z_$][\w$]*$/.test(id)) pageIds.add(id)
    }
  }
  if (pageIds.size === 0) return aliases
  for (const sc of analyzed.staticConsts) {
    const m = /^([A-Za-z_$][\w$]*)\.rootPrefix$/.exec(sc.initExpr.trim())
    if (m && pageIds.has(m[1]!)) aliases.add(sc.name)
  }
  return aliases
}

/**
 * Collect props and static consts derived from them. With `includeRootPrefixAliases`
 * (non-root components only), `usePage().rootPrefix` aliases are seeded as runtime inputs
 * so derived consts (e.g. `${rootPrefix}assets/index.json`) stay symbolic and the
 * component JS is shared across directory depths instead of forking per `rootPrefix`.
 */
export function collectPropDerivedNames(
  analyzed: AnalyzedScript,
  includeRootPrefixAliases = false,
): {
  propNames: Set<string>
  propDerivedConsts: Map<string, string>
} {
  const propNames = new Set(analyzed.props.map((p) => p.localName))
  if (includeRootPrefixAliases) {
    for (const alias of collectRootPrefixAliasNames(analyzed)) propNames.add(alias)
  }
  const propDerivedConsts = new Map<string, string>()
  const tracked = new Set(propNames)

  for (const sc of analyzed.staticConsts) {
    if (propNames.has(sc.name)) continue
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
