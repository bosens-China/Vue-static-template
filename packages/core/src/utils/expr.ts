import type { Expression, Node } from 'oxc-parser'
import { VueStaticCompileError } from '../types.js'
import {
  collectBindingNames,
  extractFreeIdentifiers,
  isAstNode,
  parseJsExpression,
  stripTsExpressionForEval,
  walkAst,
} from './ast.js'

const PURE_GLOBALS = new Set(
  'Array Boolean JSON Math Number Object String Intl Map Set RegExp encodeURIComponent decodeURIComponent encodeURI decodeURI isFinite isNaN parseFloat parseInt Infinity NaN undefined'.split(
    ' ',
  ),
)

const BROWSER_SIDE_EFFECT_GLOBALS = new Set(
  'window document navigator location history localStorage sessionStorage fetch setInterval setTimeout requestAnimationFrame console alert confirm prompt XMLHttpRequest WebSocket EventSource CustomEvent Event HTMLElement Element Node Date'.split(
    ' ',
  ),
)

export function isPureStaticExpression(
  node: Expression,
  knownStaticBindings: ReadonlySet<string>,
  reactiveBindings: ReadonlySet<string>,
): boolean {
  let pure = true

  walkAst(node, (cur) => {
    if (!pure) return false
    if (
      cur.type === 'AssignmentExpression' ||
      cur.type === 'UpdateExpression' ||
      cur.type === 'AwaitExpression' ||
      cur.type === 'YieldExpression' ||
      cur.type === 'NewExpression' ||
      cur.type === 'ThisExpression'
    ) {
      pure = false
      return false
    }
    if (cur.type === 'CallExpression' && cur.callee.type === 'Identifier') {
      if (!PURE_GLOBALS.has(cur.callee.name) && !knownStaticBindings.has(cur.callee.name)) {
        pure = false
        return false
      }
    }
    return undefined
  })

  if (!pure) return false

  const checkIds = (n: Node, locals: Set<string>): boolean => {
    if (n.type === 'Identifier') {
      if (locals.has(n.name) || PURE_GLOBALS.has(n.name)) return true
      if (BROWSER_SIDE_EFFECT_GLOBALS.has(n.name) || reactiveBindings.has(n.name)) return false
      return knownStaticBindings.has(n.name)
    }
    if (n.type === 'MemberExpression') {
      if (!checkIds(n.object, locals)) return false
      return n.computed ? checkIds(n.property, locals) : true
    }
    if (n.type === 'Property') {
      if (n.computed && !checkIds(n.key, locals)) return false
      return checkIds(n.value, locals)
    }
    if (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression') {
      const inner = new Set(locals)
      for (const p of n.params) collectBindingNames(p, inner)
      return n.body ? checkIds(n.body, inner) : true
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'start' || k === 'end' || k === 'typeAnnotation' || k === 'typeArguments') {
        continue
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (isAstNode(item) && !checkIds(item, locals)) return false
        }
      } else if (isAstNode(v) && !checkIds(v, locals)) {
        return false
      }
    }
    return true
  }

  return checkIds(node, new Set())
}

export function evaluateStaticExpression(
  expr: string,
  scope: Record<string, unknown>,
  file: string,
  line?: number,
  column?: number,
): unknown {
  const trimmed = expr.trim()
  if (!trimmed) return undefined

  let parsedExpr: Expression
  try {
    parsedExpr = parseJsExpression(trimmed).expr
  } catch (err) {
    throw new VueStaticCompileError({
      code: 'INVALID_EXPRESSION',
      message: `Failed to parse template expression \`${trimmed}\`: ${err instanceof Error ? err.message : String(err)}`,
      file,
      line,
      column,
    })
  }

  const jsExpr = stripTsExpressionForEval(trimmed, parsedExpr)
  const keys = Object.keys(scope)
  const values = keys.map((k) => scope[k])

  try {
    const fn = new Function(...keys, `"use strict"; return (${jsExpr});`) as (
      ...args: unknown[]
    ) => unknown
    return fn(...values)
  } catch (err) {
    throw new VueStaticCompileError({
      code: 'STATIC_EVAL_ERROR',
      message: `Failed to evaluate static expression \`${trimmed}\`: ${err instanceof Error ? err.message : String(err)}`,
      file,
      line,
      column,
    })
  }
}

export function isDynamicExpression(
  expr: string,
  reactiveVars: ReadonlySet<string>,
  localStaticVars: ReadonlySet<string> = new Set(),
): boolean {
  const ids = extractFreeIdentifiers(expr)
  for (const id of ids) {
    if (localStaticVars.has(id)) continue
    if (reactiveVars.has(id)) return true
  }
  return false
}

export function bindDestructuredPattern(
  patternExpr: string,
  value: unknown,
  file: string,
  line?: number,
): Record<string, unknown> {
  const trimmed = patternExpr.trim()
  if (!trimmed) return {}

  let names: string[] = []
  try {
    const { expr: fnAst } = parseJsExpression(`(${trimmed}) => {}`)
    if (fnAst.type === 'ArrowFunctionExpression' && fnAst.params.length > 0) {
      const collected = new Set<string>()
      for (const param of fnAst.params) {
        collectBindingNames(param, collected)
      }
      names = [...collected]
    }
  } catch (err) {
    throw new VueStaticCompileError({
      code: 'INVALID_DESTRUCTURE',
      message: `Failed to parse destructuring pattern \`${trimmed}\`: ${err instanceof Error ? err.message : String(err)}`,
      file,
      line,
    })
  }

  if (names.length === 0) return {}

  const safeExtractor = new Function(
    '__val__',
    `"use strict"; return ((${trimmed}) => ({ ${names.join(', ')} }))(__val__);`,
  ) as (val: unknown) => Record<string, unknown>

  return safeExtractor(value)
}

function resolveStaticMemberChain(
  node: Node,
  locals: ReadonlySet<string>,
  staticSubstitutions: ReadonlyMap<string, unknown>,
): { resolved: true; value: unknown } | { resolved: false } {
  if (node.type === 'Identifier') {
    if (!locals.has(node.name) && staticSubstitutions.has(node.name)) {
      return { resolved: true, value: staticSubstitutions.get(node.name) }
    }
    return { resolved: false }
  }
  if (node.type === 'MemberExpression') {
    const obj = resolveStaticMemberChain(node.object, locals, staticSubstitutions)
    if (!obj.resolved || obj.value === null || obj.value === undefined) return { resolved: false }
    const key =
      !node.computed && node.property.type === 'Identifier'
        ? node.property.name
        : node.computed && node.property.type === 'Literal'
          ? String(node.property.value)
          : null
    if (key !== null) {
      const val = (obj.value as Record<string, unknown>)[key]
      return typeof val === 'function' ? { resolved: false } : { resolved: true, value: val }
    }
  }
  return { resolved: false }
}

function serializeStaticValue(val: unknown, wrapForMemberAccess = false): string {
  if (val === undefined) return 'undefined'
  if (typeof val === 'number') {
    const literal = Number.isNaN(val)
      ? 'NaN'
      : val === Infinity
        ? 'Infinity'
        : val === -Infinity
          ? '-Infinity'
          : JSON.stringify(val)
    return wrapForMemberAccess ? `(${literal})` : literal
  }
  const serialized = JSON.stringify(val) ?? 'undefined'
  if (wrapForMemberAccess && typeof val === 'object' && val !== null && !Array.isArray(val)) {
    return `(${serialized})`
  }
  return serialized
}

export function rewriteExpressionForRuntime(
  expr: string,
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  staticSubstitutions: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = new Set(),
): string {
  let parsed: { expr: Expression; offsetShift: number }
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }

  const shift = parsed.offsetShift
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  const visit = (node: Node, locals: Set<string>, wrapForMemberAccess = false): void => {
    const start = ('start' in node && typeof node.start === 'number' ? node.start : shift) - shift
    const end = ('end' in node && typeof node.end === 'number' ? node.end : shift) - shift

    if (
      node.type === 'TSAsExpression' ||
      node.type === 'TSNonNullExpression' ||
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'TSTypeAssertion'
    ) {
      const innerStart = node.expression.start - shift
      const innerEnd = node.expression.end - shift
      const inner = rewriteExpressionForRuntime(
        expr.slice(innerStart, innerEnd),
        computedNames,
        templateRefNames,
        staticSubstitutions,
        locals,
      )
      const replacement =
        wrapForMemberAccess && !inner.startsWith('(') && /^(?:-?\d|\{)/.test(inner)
          ? `(${inner})`
          : inner
      patches.push({ start, end, replacement })
      return
    }

    if (node.type === 'Identifier') {
      if (locals.has(node.name)) return
      if (computedNames.has(node.name)) {
        patches.push({ start, end, replacement: `${computedGetterName(node.name)}()` })
        return
      }
      if (staticSubstitutions.has(node.name)) {
        patches.push({
          start,
          end,
          replacement: serializeStaticValue(
            staticSubstitutions.get(node.name),
            wrapForMemberAccess,
          ),
        })
        return
      }
      return
    }

    if (node.type === 'MemberExpression') {
      if (
        !node.computed &&
        node.object.type === 'Identifier' &&
        !locals.has(node.object.name) &&
        node.property.type === 'Identifier' &&
        node.property.name === 'value' &&
        templateRefNames.has(node.object.name)
      ) {
        patches.push({ start, end, replacement: node.object.name })
        return
      }
      const staticMember = resolveStaticMemberChain(node, locals, staticSubstitutions)
      if (staticMember.resolved) {
        patches.push({
          start,
          end,
          replacement: serializeStaticValue(staticMember.value, wrapForMemberAccess),
        })
        return
      }
      visit(node.object, locals, !node.computed)
      if (node.computed) visit(node.property, locals)
      return
    }

    if (node.type === 'Property') {
      if (node.shorthand && node.key.type === 'Identifier' && node.value.type === 'Identifier') {
        const name = node.value.name
        if (!locals.has(name)) {
          if (computedNames.has(name)) {
            patches.push({ start, end, replacement: `${name}: ${computedGetterName(name)}()` })
            return
          }
          if (staticSubstitutions.has(name)) {
            patches.push({
              start,
              end,
              replacement: `${name}: ${serializeStaticValue(staticSubstitutions.get(name))}`,
            })
            return
          }
        }
        return
      }
      if (node.computed) visit(node.key, locals)
      visit(node.value, locals)
      return
    }

    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
      const inner = new Set(locals)
      for (const p of node.params) collectBindingNames(p, inner)
      if (node.body) visit(node.body, inner)
      return
    }

    for (const [k, v] of Object.entries(node)) {
      if (k === 'start' || k === 'end' || k === 'typeAnnotation' || k === 'typeArguments') {
        continue
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (isAstNode(item)) visit(item, locals)
        }
      } else if (isAstNode(v)) {
        visit(v, locals)
      }
    }
  }

  visit(parsed.expr, new Set(localVars))
  return applyPatches(expr, patches)
}

export function applyPatches(
  source: string,
  patches: Array<{ start: number; end: number; replacement: string }>,
): string {
  if (patches.length === 0) return source
  const sorted = [...patches].sort((a, b) => b.start - a.start)
  let out = source
  for (const patch of sorted) {
    out = out.slice(0, patch.start) + patch.replacement + out.slice(patch.end)
  }
  return out
}

export function computedGetterName(name: string): string {
  return `get${name.charAt(0).toUpperCase()}${name.slice(1)}`
}
