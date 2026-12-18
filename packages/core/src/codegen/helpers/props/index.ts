import type MagicString from 'magic-string'
import type { Node, Program } from 'oxc-parser'
import type { AnalyzedScript, PropDefInfo } from '../../../sfc/analyze-script.js'
import {
  analyzeAstScope,
  isNonReferenceKeyPosition,
  parseJsExpression,
  walkScopedRuntimeAst,
} from '../../../utils/ast.js'
import { applyPatches } from '../../../utils/expr.js'
import { toCamelCase } from '../../../utils/html.js'

const SIMPLE_DEFAULT_RE =
  /^(?:true|false|null|undefined|-?\d+(?:\.\d+)?|'[^'\\]*'|"[^"\\]*"|[A-Za-z_$][\w$]*|\[\]|\{\})$/
const IDENT_KEY_RE = /^[A-Za-z_$][\w$]*$/

export function formatPropAccess(objName: string, key: string): string {
  return IDENT_KEY_RE.test(key) ? `${objName}.${key}` : `${objName}[${JSON.stringify(key)}]`
}

export function formatPropKeyExpr(key: string): string {
  return IDENT_KEY_RE.test(key) ? key : JSON.stringify(key)
}

export function formatPropWithDefault(accessExpr: string, defaultExpr: string | null): string {
  if (defaultExpr === null) return accessExpr
  const trimmed = defaultExpr.trim()
  const safeDefault = SIMPLE_DEFAULT_RE.test(trimmed) ? trimmed : `(${trimmed})`
  return `${accessExpr} === undefined ? ${safeDefault} : ${accessExpr}`
}

/**
 * Immutably overlay parent-driven dynamic prop keys onto an analyzed child script
 * so cached `AnalyzedScript` instances in `CompilePageCache` are never mutated.
 */
export function applyReactivePropsOverlay(
  analyzed: AnalyzedScript,
  reactivePropKeys?: ReadonlySet<string>,
): AnalyzedScript {
  if (!reactivePropKeys || reactivePropKeys.size === 0 || analyzed.props.length === 0) {
    return analyzed
  }
  const reactivePropNames = new Set<string>(analyzed.reactivePropNames)
  for (const prop of analyzed.props) {
    if (
      reactivePropKeys.has(prop.propName) ||
      reactivePropKeys.has(toCamelCase(prop.propName)) ||
      reactivePropKeys.has(prop.localName)
    ) {
      reactivePropNames.add(prop.localName)
    }
  }
  if (reactivePropNames.size === analyzed.reactivePropNames.size) {
    return analyzed
  }
  const reactiveVarNames = new Set<string>(analyzed.reactiveVarNames)
  for (const name of reactivePropNames) reactiveVarNames.add(name)
  return {
    ...analyzed,
    reactivePropNames,
    reactiveVarNames,
  }
}

/**
 * Deterministically map each reactive prop `localName` to an internal signal ref
 * identifier (`__prop_<localName>`), avoiding collisions with user script bindings.
 */
export function buildPropSignalMap(analyzed: AnalyzedScript): Map<string, string> {
  const map = new Map<string, string>()
  if (analyzed.reactivePropNames.size === 0) return map

  const taken = new Set<string>([
    ...analyzed.refs.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.templateRefs.keys(),
    ...analyzed.composableBindings,
    ...analyzed.props.map((p) => p.localName),
    ...analyzed.staticConsts.map((c) => c.name),
    ...analyzed.useIdVars.map((u) => u.name),
  ])
  for (const imp of analyzed.staticDataImports) {
    for (const b of imp.bindings) taken.add(b.localName)
  }

  for (const prop of analyzed.props) {
    if (!analyzed.reactivePropNames.has(prop.localName) || map.has(prop.localName)) continue
    let candidate = `__prop_${prop.localName}`
    let idx = 2
    while (taken.has(candidate)) {
      candidate = `__prop_${prop.localName}_${idx++}`
    }
    taken.add(candidate)
    map.set(prop.localName, candidate)
  }
  return map
}

export function buildSignalToPropMap(analyzed: AnalyzedScript): Map<string, string> {
  const reverse = new Map<string, string>()
  for (const [localName, sigName] of buildPropSignalMap(analyzed)) {
    reverse.set(sigName, localName)
  }
  return reverse
}

export function collectActiveReactiveProps(
  analyzed: AnalyzedScript,
  runtimePropNames: ReadonlySet<string>,
): PropDefInfo[] {
  if (analyzed.reactivePropNames.size === 0) return []
  const active: PropDefInfo[] = []
  const seen = new Set<string>()
  for (const prop of analyzed.props) {
    if (
      analyzed.reactivePropNames.has(prop.localName) &&
      runtimePropNames.has(prop.localName) &&
      !seen.has(prop.localName)
    ) {
      seen.add(prop.localName)
      active.push(prop)
    }
  }
  return active
}

function isBindingIdentifierPosition(parent: Node | null, key: string | null): boolean {
  if (!parent || !key) return false
  switch (parent.type) {
    case 'VariableDeclarator':
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ClassDeclaration':
    case 'ClassExpression':
      return key === 'id' || key === 'params'
    case 'ArrowFunctionExpression':
      return key === 'params'
    case 'RestElement':
      return key === 'argument'
    case 'CatchClause':
      return key === 'param'
    case 'AssignmentPattern':
      return key === 'left'
    case 'ArrayPattern':
      return key === 'elements'
    case 'ObjectPattern':
      return key === 'properties'
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
      return true
    default:
      return false
  }
}

/**
 * Scope-safely rewrite free references to reactive destructured props in Signal Child
 * browser script statements to `__prop_<name>.value` using `periscopic`.
 */
export function rewriteReactivePropRefs(
  program: Program,
  browserStatementIndices: ReadonlySet<number>,
  propSignalMap: ReadonlyMap<string, string>,
  ms: MagicString,
): void {
  if (propSignalMap.size === 0) return
  const analysis = analyzeAstScope(program)
  const rootScope = analysis.rootScope

  program.body.forEach((stmt, index) => {
    if (!browserStatementIndices.has(index) || stmt.type === 'ImportDeclaration') return
    walkScopedRuntimeAst(
      stmt,
      (node, parent, key, scope) => {
        if (node.type !== 'Identifier') return undefined
        const sigName = propSignalMap.get(node.name)
        if (!sigName) return undefined
        if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
          return undefined
        }
        const owner = scope.find_owner(node.name)
        if (owner !== null && owner !== rootScope) {
          return undefined
        }
        if (parent?.type === 'Property' && parent.shorthand && key === 'value') {
          ms.overwrite(parent.start, parent.end, `${node.name}: ${sigName}.value`)
          return undefined
        }
        ms.overwrite(node.start, node.end, `${sigName}.value`)
        return undefined
      },
      analysis,
    )
  })
}

/**
 * Rewrite free references to reactive props inside a standalone JS expression
 * (e.g. a prop-derived `staticConst` initializer emitted in Signal Child).
 */
export function rewritePropExprForSignal(
  expr: string,
  propSignalMap: ReadonlyMap<string, string>,
): string {
  if (propSignalMap.size === 0) return expr
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }
  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const rootScope = analysis.rootScope
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (node.type !== 'Identifier') return undefined
      const sigName = propSignalMap.get(node.name)
      if (!sigName) return undefined
      if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
        return undefined
      }
      const owner = scope.find_owner(node.name)
      if (owner !== null && owner !== rootScope) return undefined
      if (parent?.type === 'Property' && parent.shorthand && key === 'value') {
        patches.push({
          start: parent.start - shift,
          end: parent.end - shift,
          replacement: `${node.name}: ${sigName}.value`,
        })
        return undefined
      }
      patches.push({
        start: node.start - shift,
        end: node.end - shift,
        replacement: `${sigName}.value`,
      })
      return undefined
    },
    analysis,
  )
  return applyPatches(expr, patches)
}
