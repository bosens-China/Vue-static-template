import type { Expression, Node } from 'oxc-parser'
import { isBindingIdentifierPosition } from '../codegen/helpers/pruning/ast.js'
import {
  DISALLOWED_STATIC_MEMBER_PROPS,
  hasPureStaticAstOperations,
} from '../codegen/helpers/pruning/watch.js'
export { isBindingIdentifierPosition }
import { VueStaticCompileError } from '../types.js'
import {
  type AstScope,
  analyzeAstScope,
  collectBindingNames,
  extractFreeIdentifiers,
  isAstNode,
  isNonReferenceKeyPosition,
  parseJsExpression,
  stripTsExpressionForEval,
  walkScopedRuntimeAst,
} from './ast.js'
import { serializeStaticValue } from './eval/serialize.js'
import {
  WEB_RUNTIME_GLOBALS,
  evaluateWithWebGlobalTrap,
  isWebGlobalAccessError,
  markWebGlobalCompileError,
} from './eval/web-globals.js'

export const PURE_GLOBALS = new Set(
  'Array Boolean JSON Math Number Object String Intl Map Set RegExp encodeURIComponent decodeURIComponent encodeURI decodeURI isFinite isNaN parseFloat parseInt Infinity NaN undefined'.split(
    ' ',
  ),
)

export const PURE_CALLABLE_GLOBALS = new Set(
  'Array Boolean Number Object RegExp String encodeURIComponent decodeURIComponent encodeURI decodeURI isFinite isNaN parseFloat parseInt href'.split(
    ' ',
  ),
)

export const BROWSER_SIDE_EFFECT_GLOBALS = new Set([
  ...WEB_RUNTIME_GLOBALS,
  ...'fetch setInterval setTimeout console Date'.split(' '),
])

export function isPureStaticExpression(
  node: Expression,
  knownStaticBindings: ReadonlySet<string>,
  reactiveBindings: ReadonlySet<string>,
): boolean {
  if (!hasPureStaticAstOperations(node, knownStaticBindings, PURE_GLOBALS, PURE_CALLABLE_GLOBALS)) {
    return false
  }

  const checkIds = (n: Node, locals: Set<string>): boolean => {
    if (n.type === 'Identifier') {
      if (locals.has(n.name) || PURE_GLOBALS.has(n.name) || PURE_CALLABLE_GLOBALS.has(n.name)) {
        return true
      }
      if (BROWSER_SIDE_EFFECT_GLOBALS.has(n.name) || reactiveBindings.has(n.name)) return false
      return knownStaticBindings.has(n.name)
    }
    if (n.type === 'MemberExpression') {
      return checkIds(n.object, locals) && (!n.computed || checkIds(n.property, locals))
    }
    if (n.type === 'Property') {
      return (!n.computed || checkIds(n.key, locals)) && checkIds(n.value, locals)
    }
    if (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression') {
      const inner = new Set(locals)
      for (const p of n.params) collectBindingNames(p, inner)
      return n.body ? checkIds(n.body, inner) : true
    }
    if (n.type === 'BlockStatement') {
      const inner = new Set(locals)
      const checkAllowedStmt = (stmt: Node, scopeLocals: Set<string>): boolean => {
        if (stmt.type === 'VariableDeclaration') {
          if (stmt.kind !== 'const') return false
          for (const decl of stmt.declarations) {
            if (decl.init && !checkIds(decl.init, scopeLocals)) return false
            collectBindingNames(decl.id, scopeLocals)
          }
          return true
        }
        if (stmt.type === 'EmptyStatement') return true
        if (stmt.type === 'ReturnStatement') {
          return !stmt.argument || checkIds(stmt.argument, scopeLocals)
        }
        if (stmt.type === 'BlockStatement') return checkIds(stmt, scopeLocals)
        if (stmt.type === 'IfStatement') {
          return (
            checkIds(stmt.test, scopeLocals) &&
            checkAllowedStmt(stmt.consequent, new Set(scopeLocals)) &&
            (!stmt.alternate || checkAllowedStmt(stmt.alternate, new Set(scopeLocals)))
          )
        }
        return false
      }
      for (const stmt of n.body) {
        if (!checkAllowedStmt(stmt, inner)) return false
      }
      return true
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'start' || k === 'end' || k === 'typeAnnotation' || k === 'typeArguments') continue
      if (Array.isArray(v)) {
        for (const item of v) if (isAstNode(item) && !checkIds(item, locals)) return false
      } else if (isAstNode(v) && !checkIds(v, locals)) return false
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

  try {
    return evaluateWithWebGlobalTrap(jsExpr, scope, extractFreeIdentifiers(jsExpr))
  } catch (err) {
    const isWebGlobal = isWebGlobalAccessError(err)
    const compileErr = new VueStaticCompileError({
      code: 'STATIC_EVAL_ERROR',
      message: `Failed to evaluate static expression \`${trimmed}\`: ${err instanceof Error ? err.message : String(err)}`,
      file,
      line,
      column,
      ...(isWebGlobal
        ? {
            hint: `Browser global \`${err.globalName}\` cannot be read during build-time HTML generation. Declare a reactive placeholder with \`const value = ref('default')\` and assign \`value.value = ...\` at the top level of \`<script setup>\`, or wrap the browser read in a \`useXxx()\` composable.`,
          }
        : {}),
    })
    if (isWebGlobal) markWebGlobalCompileError(compileErr)
    throw compileErr
  }
}

export function isDynamicExpression(
  expr: string,
  reactiveVars: ReadonlySet<string>,
  localStaticVars: ReadonlySet<string> = new Set(),
): boolean {
  for (const id of extractFreeIdentifiers(expr)) {
    if (!localStaticVars.has(id) && reactiveVars.has(id)) return true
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
      for (const param of fnAst.params) collectBindingNames(param, collected)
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
  const extractorTs = `((${trimmed}) => ({ ${names.join(', ')} }))`
  const extractorJs = stripTsExpressionForEval(extractorTs, parseJsExpression(extractorTs).expr)
  const safeExtractor = new Function(
    '__val__',
    `"use strict"; return ${extractorJs}(__val__);`,
  ) as (val: unknown) => Record<string, unknown>
  return safeExtractor(value)
}

function formatSubstitutedValue(val: unknown, wrapForMemberAccess: boolean): string {
  const serialized = serializeStaticValue(val, wrapForMemberAccess)
  if (serialized.startsWith('(')) return serialized
  return serialized.startsWith('{') || serialized.startsWith('-') ? `(${serialized})` : serialized
}

function collectScopeDeclarations(scope: AstScope, base: ReadonlySet<string>): Set<string> {
  const out = new Set(base)
  for (let cur: AstScope | null = scope; cur; cur = cur.parent) {
    for (const name of cur.declarations.keys()) out.add(name)
  }
  return out
}

function resolveStaticMemberChain(
  node: Node,
  isBoundLocally: (name: string) => boolean,
  staticSubstitutions: ReadonlyMap<string, unknown>,
): { resolved: true; value: unknown } | { resolved: false } {
  if (node.type === 'Identifier') {
    return !isBoundLocally(node.name) && staticSubstitutions.has(node.name)
      ? { resolved: true, value: staticSubstitutions.get(node.name) }
      : { resolved: false }
  }
  if (node.type === 'MemberExpression') {
    const obj = resolveStaticMemberChain(node.object, isBoundLocally, staticSubstitutions)
    if (!obj.resolved || obj.value === null || obj.value === undefined) return { resolved: false }
    const key =
      !node.computed && node.property.type === 'Identifier'
        ? node.property.name
        : node.computed && node.property.type === 'Literal'
          ? String(node.property.value)
          : null
    if (key !== null && !DISALLOWED_STATIC_MEMBER_PROPS.has(key)) {
      const val = (obj.value as Record<string, unknown>)[key]
      return typeof val === 'function' ? { resolved: false } : { resolved: true, value: val }
    }
  }
  return { resolved: false }
}

export function rewriteExpressionForRuntime(
  expr: string,
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  staticSubstitutions: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = new Set(),
  identifierRenames?: ReadonlyMap<string, string>,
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

  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      const start = ('start' in node && typeof node.start === 'number' ? node.start : shift) - shift
      const end = ('end' in node && typeof node.end === 'number' ? node.end : shift) - shift
      const isBoundLocally = (name: string): boolean =>
        localVars.has(name) || scope.find_owner(name) !== null
      const wrapForMember =
        parent?.type === 'MemberExpression' && !parent.computed && key === 'object'

      if (
        node.type === 'TSAsExpression' ||
        node.type === 'TSNonNullExpression' ||
        node.type === 'TSSatisfiesExpression' ||
        node.type === 'TSTypeAssertion' ||
        node.type === 'TSInstantiationExpression'
      ) {
        const innerStart = node.expression.start - shift
        const innerEnd = node.expression.end - shift
        const inner = rewriteExpressionForRuntime(
          expr.slice(innerStart, innerEnd),
          computedNames,
          templateRefNames,
          staticSubstitutions,
          collectScopeDeclarations(scope, localVars),
          identifierRenames,
        )
        const hadExplicitParens =
          node.type === 'TSTypeAssertion'
            ? expr.slice(innerEnd, end).includes(')') ||
              expr.slice(node.typeAnnotation.end - shift, innerStart).includes('(')
            : expr.slice(start, innerStart).includes('(')
        const needsParens =
          hadExplicitParens ||
          (wrapForMember && !inner.startsWith('(') && /^(?:-?\d|\{|new\b)/.test(inner))
        patches.push({ start, end, replacement: needsParens ? `(${inner})` : inner })
        return false
      }

      if (
        node.type === 'Property' &&
        parent?.type === 'ObjectExpression' &&
        node.shorthand &&
        node.key.type === 'Identifier' &&
        node.value.type === 'Identifier'
      ) {
        const name = node.value.name
        if (!isBoundLocally(name)) {
          if (identifierRenames?.has(name)) {
            patches.push({ start, end, replacement: `${name}: ${identifierRenames.get(name)!}` })
          } else if (computedNames.has(name)) {
            patches.push({ start, end, replacement: `${name}: ${computedGetterName(name)}()` })
          } else if (staticSubstitutions.has(name)) {
            patches.push({
              start,
              end,
              replacement: `${name}: ${formatSubstitutedValue(staticSubstitutions.get(name), false)}`,
            })
          }
        }
        return false
      }

      if (node.type === 'MemberExpression') {
        if (
          !node.computed &&
          node.object.type === 'Identifier' &&
          !isBoundLocally(node.object.name) &&
          node.property.type === 'Identifier' &&
          node.property.name === 'value' &&
          templateRefNames.has(node.object.name)
        ) {
          patches.push({ start, end, replacement: node.object.name })
          return false
        }
        const staticMember = resolveStaticMemberChain(node, isBoundLocally, staticSubstitutions)
        if (staticMember.resolved) {
          patches.push({
            start,
            end,
            replacement: formatSubstitutedValue(staticMember.value, wrapForMember),
          })
          return false
        }
        return undefined
      }

      if (node.type === 'Identifier') {
        if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
          return false
        }
        if (isBoundLocally(node.name)) return false
        if (identifierRenames?.has(node.name)) {
          patches.push({ start, end, replacement: identifierRenames.get(node.name)! })
        } else if (computedNames.has(node.name)) {
          patches.push({ start, end, replacement: `${computedGetterName(node.name)}()` })
        } else if (staticSubstitutions.has(node.name)) {
          patches.push({
            start,
            end,
            replacement: formatSubstitutedValue(staticSubstitutions.get(node.name), wrapForMember),
          })
        }
        return false
      }

      return undefined
    },
    analysis,
  )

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
