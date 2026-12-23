import type MagicString from 'magic-string'
import type { Node, Program } from 'oxc-parser'
import type { AnalyzedScript, PropDefInfo } from '../../../sfc/analyze-script.js'
import {
  analyzeAstScope,
  isNonReferenceKeyPosition,
  parseJsExpression,
  stripTsExpressionForEval,
  walkScopedRuntimeAst,
} from '../../../utils/ast.js'
import { applyPatches, isBindingIdentifierPosition } from '../../../utils/expr.js'
import { toCamelCase } from '../../../utils/html.js'
import {
  isNonPrimitiveTsType,
  isProvablyPrimitiveExpr,
  isPurelyPrimitiveTsType,
} from '../erasure/primitive-check.js'
import { walkRuntimeAstWithAncestors } from '../erasure/write-safety.js'
import { collectLhsRefWrites, isDirectRefValue } from '../pruning/ast.js'

export function computeShallowSafeSignalRefs(ast: Program, result: AnalyzedScript): Set<string> {
  const candidates = new Set<string>()
  const empty = new Set<string>()
  for (const [rName, refDef] of result.refs) {
    if (refDef.shallow) {
      candidates.add(rName)
      continue
    }
    const stmt = ast.body[refDef.statementIndex]
    if (!stmt || stmt.type !== 'VariableDeclaration') continue
    const decl = stmt.declarations[0]
    if (!decl || decl.init?.type !== 'CallExpression') continue
    const callTypeArg = decl.init.typeArguments?.params[0]
    if (callTypeArg && isNonPrimitiveTsType(callTypeArg)) continue
    const idTypeAnn = (decl.id as unknown as { typeAnnotation?: { typeAnnotation?: Node } })
      .typeAnnotation?.typeAnnotation
    if (
      idTypeAnn?.type === 'TSTypeReference' &&
      'typeArguments' in idTypeAnn &&
      idTypeAnn.typeArguments?.params[0] &&
      isNonPrimitiveTsType(idTypeAnn.typeArguments.params[0])
    ) {
      continue
    }
    const arg = decl.init.arguments[0]
    const hasPureType = Boolean(callTypeArg && isPurelyPrimitiveTsType(callTypeArg))
    const isNullishArg =
      !arg ||
      (arg.type === 'Literal' && arg.value === null) ||
      (arg.type === 'Identifier' && arg.name === 'undefined')
    if (hasPureType) {
      if (!arg || isProvablyPrimitiveExpr(arg, empty, empty)) candidates.add(rName)
    } else if (!isNullishArg && arg && isProvablyPrimitiveExpr(arg, empty, empty)) {
      candidates.add(rName)
    }
  }
  if (candidates.size === 0) return candidates
  const readonlyRefApis = new Set(['watch', 'isRef', 'unref', 'toValue'])
  const refNames = new Set(result.refs.keys())
  ast.body.forEach((stmt, idx) => {
    if (stmt.type === 'ImportDeclaration') return
    const stack: Node[] = []
    walkRuntimeAstWithAncestors(stmt, stack, (node, parent, key) => {
      if (isNonReferenceKeyPosition(parent, key)) return false
      if (
        node.type === 'Identifier' &&
        candidates.has(node.name) &&
        !result.refs.get(node.name)?.shallow &&
        !(
          parent?.type === 'VariableDeclarator' &&
          key === 'id' &&
          result.refs.get(node.name)?.statementIndex === idx
        )
      ) {
        const isDotValue =
          parent?.type === 'MemberExpression' &&
          key === 'object' &&
          !parent.computed &&
          !parent.optional &&
          parent.property.type === 'Identifier' &&
          parent.property.name === 'value'
        const grandParent = stack[stack.length - 3]
        const callParent =
          parent?.type === 'CallExpression' && key !== 'callee'
            ? parent
            : parent?.type === 'ArrayExpression' &&
                grandParent?.type === 'CallExpression' &&
                grandParent.arguments[0] === parent
              ? grandParent
              : null
        const isReadonlyApiArg =
          callParent?.callee.type === 'Identifier' && readonlyRefApis.has(callParent.callee.name)
        if (!isDotValue && !isReadonlyApiArg) candidates.delete(node.name)
      }
      if (node.type === 'AssignmentExpression') {
        const direct = isDirectRefValue(node.left, refNames, () => false)
        if (direct && candidates.has(direct)) {
          if (
            !result.refs.get(direct)?.shallow &&
            !isProvablyPrimitiveExpr(node.right, empty, candidates)
          ) {
            candidates.delete(direct)
          }
        } else {
          const touched = new Set<string>()
          collectLhsRefWrites(node.left, candidates, () => false, touched)
          for (const t of touched) {
            if (!result.refs.get(t)?.shallow) candidates.delete(t)
          }
        }
      }
      return undefined
    })
  })
  return candidates
}

export function buildTraverseHelperCode(fnName = '__traverse'): string {
  return `function ${fnName}(v, s) {
  if (typeof v !== 'object' || v === null) return v
  if (!s) s = new Set()
  if (s.has(v)) return v
  s.add(v)
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) ${fnName}(v[i], s)
  } else if (v instanceof Map || v instanceof Set) {
    v.forEach((x, k) => { ${fnName}(k, s); ${fnName}(x, s) })
  } else {
    const p = Object.getPrototypeOf(v)
    if (p === null || p === Object.prototype) {
      for (const k in v) ${fnName}(v[k], s)
    }
  }
  return v
}`
}

export function collectShallowSafeRefNames(analyzed?: AnalyzedScript): Set<string> {
  if (!analyzed) return new Set()
  if (analyzed.shallowSafeRefs) return new Set(analyzed.shallowSafeRefs)
  const out = new Set<string>()
  const emptyScope = new Set<string>()
  for (const [rName, info] of analyzed.refs) {
    if (info.shallow) {
      out.add(rName)
      continue
    }
    const raw = info.initExpr.trim()
    if (!raw || raw === 'null' || raw === 'undefined') continue
    try {
      const parsed = parseJsExpression(raw).expr
      if (
        !(parsed.type === 'Literal' && parsed.value === null) &&
        !(parsed.type === 'Identifier' && parsed.name === 'undefined') &&
        isProvablyPrimitiveExpr(parsed, emptyScope, emptyScope)
      ) {
        out.add(rName)
      }
    } catch {
      // Keep deep-sync fallback when initializer cannot be parsed
    }
  }
  return out
}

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
    ...analyzed.models.keys(),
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

/**
 * Scope-safely rewrite free references to reactive destructured props in Signal Child
 * browser script statements to `__prop_<name>.value` using `periscopic`.
 */
export function rewriteReactivePropRefs(
  program: Program,
  browserStatementIndices: ReadonlySet<number>,
  propSignalMap: ReadonlyMap<string, string>,
  ms: MagicString,
  skipStatementIndices?: ReadonlySet<number>,
): void {
  if (propSignalMap.size === 0) return
  const analysis = analyzeAstScope(program)
  const rootScope = analysis.rootScope

  program.body.forEach((stmt, index) => {
    if (
      !browserStatementIndices.has(index) ||
      skipStatementIndices?.has(index) ||
      stmt.type === 'ImportDeclaration'
    ) {
      return
    }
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

export function formatPropDerivedInitExpr(
  rawExpr: string,
  useSignalPropBox: boolean,
  propSignalMap: ReadonlyMap<string, string>,
): string {
  let stripped = rawExpr
  try {
    stripped = stripTsExpressionForEval(rawExpr, parseJsExpression(rawExpr).expr)
  } catch {
    // Keep original expression if stripping fails
  }
  return useSignalPropBox ? rewritePropExprForSignal(stripped, propSignalMap) : stripped
}
