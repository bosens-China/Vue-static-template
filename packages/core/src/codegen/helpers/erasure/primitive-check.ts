import type { CallExpression, Expression, Node } from 'oxc-parser'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { extractFreeIdentifiers, parseJsExpression } from '../../../utils/ast.js'
import { evaluateStaticExpression } from '../../../utils/expr.js'
import { PURE_GLOBAL_FNS, PURE_STATIC_NS } from '../pruning/ast.js'

export const PRIMITIVE_READ_PROPS = new Set(['length'])

export const PRIMITIVE_READ_METHODS = new Set([
  'at',
  'charAt',
  'charCodeAt',
  'codePointAt',
  'concat',
  'endsWith',
  'includes',
  'indexOf',
  'lastIndexOf',
  'localeCompare',
  'padEnd',
  'padStart',
  'repeat',
  'replace',
  'replaceAll',
  'search',
  'slice',
  'split',
  'startsWith',
  'substring',
  'toExponential',
  'toFixed',
  'toLocaleLowerCase',
  'toLocaleUpperCase',
  'toLowerCase',
  'toPrecision',
  'toString',
  'toUpperCase',
  'trim',
  'trimEnd',
  'trimStart',
  'valueOf',
])

const COLLECTION_RETURNING_OBJECT_METHODS = new Set([
  'assign',
  'create',
  'entries',
  'fromEntries',
  'groupBy',
  'keys',
  'values',
])

const COLLECTION_RETURNING_ARRAY_METHODS = new Set(['from', 'of'])

const PRIMITIVE_TS_NODE_TYPES = new Set([
  'TSBigIntKeyword',
  'TSBooleanKeyword',
  'TSLiteralType',
  'TSNullKeyword',
  'TSNumberKeyword',
  'TSStringKeyword',
  'TSSymbolKeyword',
  'TSUndefinedKeyword',
  'TSVoidKeyword',
])

export function unwrapTsAndParens(node: Node | null | undefined): Node | null {
  let cur: Node | null | undefined = node
  while (
    cur &&
    (cur.type === 'ParenthesizedExpression' ||
      cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSNonNullExpression' ||
      cur.type === 'TSTypeAssertion' ||
      cur.type === 'TSInstantiationExpression' ||
      cur.type === 'ChainExpression')
  ) {
    cur = cur.expression
  }
  return cur ?? null
}

export function isPurelyPrimitiveTsType(typeNode: Node | null | undefined): boolean {
  if (!typeNode) return false
  if (PRIMITIVE_TS_NODE_TYPES.has(typeNode.type)) return true
  if (typeNode.type === 'TSParenthesizedType') {
    return isPurelyPrimitiveTsType(
      (typeNode as unknown as { typeAnnotation?: Node }).typeAnnotation,
    )
  }
  if (typeNode.type === 'TSUnionType') {
    const types = (typeNode as unknown as { types?: Node[] }).types ?? []
    return types.length > 0 && types.every((t) => isPurelyPrimitiveTsType(t))
  }
  return false
}

export function isNonPrimitiveTsType(typeNode: Node | null | undefined): boolean {
  if (!typeNode) return false
  return !isPurelyPrimitiveTsType(typeNode)
}

function checkCallIsDefinitelyNonPrimitive(call: CallExpression): boolean {
  if (call.callee.type === 'Identifier') {
    const name = call.callee.name
    return name === 'Object' || name === 'Array' || name === 'structuredClone'
  }
  if (
    call.callee.type === 'MemberExpression' &&
    !call.callee.computed &&
    call.callee.object.type === 'Identifier' &&
    call.callee.property.type === 'Identifier'
  ) {
    const ns = call.callee.object.name
    const method = call.callee.property.name
    if (ns === 'Object' && COLLECTION_RETURNING_OBJECT_METHODS.has(method)) return true
    if (ns === 'Array' && COLLECTION_RETURNING_ARRAY_METHODS.has(method)) return true
    if (ns === 'JSON' && method === 'parse') return true
    if (ns === 'Map' && method === 'groupBy') return true
  }
  return false
}

export function isDefinitelyNonPrimitiveExpr(
  rawNode: Node | null | undefined,
  knownNonPrimitives: ReadonlySet<string>,
): boolean {
  const node = unwrapTsAndParens(rawNode)
  if (!node) return false
  switch (node.type) {
    case 'ObjectExpression':
    case 'ArrayExpression':
    case 'NewExpression':
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
    case 'ClassExpression':
      return true
    case 'Identifier':
      return knownNonPrimitives.has(node.name)
    case 'CallExpression':
      return checkCallIsDefinitelyNonPrimitive(node)
    case 'ConditionalExpression':
      return (
        isDefinitelyNonPrimitiveExpr(node.consequent, knownNonPrimitives) ||
        isDefinitelyNonPrimitiveExpr(node.alternate, knownNonPrimitives)
      )
    case 'LogicalExpression':
      return (
        isDefinitelyNonPrimitiveExpr(node.left, knownNonPrimitives) ||
        isDefinitelyNonPrimitiveExpr(node.right, knownNonPrimitives)
      )
    case 'SequenceExpression':
      return node.expressions.length > 0
        ? isDefinitelyNonPrimitiveExpr(
            node.expressions[node.expressions.length - 1],
            knownNonPrimitives,
          )
        : false
    case 'AssignmentExpression':
      return isDefinitelyNonPrimitiveExpr(node.right, knownNonPrimitives)
    default:
      return false
  }
}

const PRIMITIVE_RETURNING_METHODS = new Set([
  'contains',
  'endsWith',
  'hasAttribute',
  'includes',
  'startsWith',
  'toFixed',
  'toLowerCase',
  'toString',
  'toUpperCase',
  'trim',
  'trimEnd',
  'trimStart',
])

export function isProvablyPrimitiveExpr(
  rawNode: Node | null | undefined,
  knownPrimitives: ReadonlySet<string>,
  primitiveRefs: ReadonlySet<string>,
): boolean {
  const node = unwrapTsAndParens(rawNode)
  if (!node) return true
  switch (node.type) {
    case 'Literal':
      return !('regex' in node && Boolean(node.regex))
    case 'TemplateLiteral':
    case 'UpdateExpression':
    case 'UnaryExpression':
      return true
    case 'Identifier':
      return (
        node.name === 'undefined' ||
        node.name === 'NaN' ||
        node.name === 'Infinity' ||
        knownPrimitives.has(node.name)
      )
    case 'BinaryExpression':
      return node.operator === '+'
        ? isProvablyPrimitiveExpr(node.left, knownPrimitives, primitiveRefs) ||
            isProvablyPrimitiveExpr(node.right, knownPrimitives, primitiveRefs)
        : true
    case 'LogicalExpression':
      return (
        isProvablyPrimitiveExpr(node.left, knownPrimitives, primitiveRefs) &&
        isProvablyPrimitiveExpr(node.right, knownPrimitives, primitiveRefs)
      )
    case 'ConditionalExpression':
      return (
        isProvablyPrimitiveExpr(node.consequent, knownPrimitives, primitiveRefs) &&
        isProvablyPrimitiveExpr(node.alternate, knownPrimitives, primitiveRefs)
      )
    case 'MemberExpression':
      if (
        !node.computed &&
        node.object.type === 'Identifier' &&
        primitiveRefs.has(node.object.name) &&
        node.property.type === 'Identifier' &&
        node.property.name === 'value'
      ) {
        return true
      }
      return (
        !node.computed && node.property.type === 'Identifier' && node.property.name === 'length'
      )
    case 'CallExpression': {
      if (node.callee.type === 'Identifier') return PURE_GLOBAL_FNS.has(node.callee.name)
      if (
        node.callee.type === 'MemberExpression' &&
        !node.callee.computed &&
        node.callee.property.type === 'Identifier'
      ) {
        const method = node.callee.property.name
        if (node.callee.object.type === 'Identifier') {
          const ns = node.callee.object.name
          if (
            (ns === 'Math' && PURE_STATIC_NS.Math?.has(method)) ||
            (ns === 'Number' && PURE_STATIC_NS.Number?.has(method)) ||
            (ns === 'String' && PURE_STATIC_NS.String?.has(method)) ||
            (ns === 'Object' && (method === 'is' || method === 'hasOwn')) ||
            (ns === 'Array' && method === 'isArray') ||
            (ns === 'JSON' && method === 'stringify')
          ) {
            return true
          }
        }
        return PRIMITIVE_RETURNING_METHODS.has(method)
      }
      return false
    }
    default:
      return false
  }
}

export function findNonPrimitiveComputedName(analyzed: AnalyzedScript): string | null {
  for (const [name, def] of analyzed.computeds) {
    let getterAst: Expression
    try {
      getterAst = parseJsExpression(def.getterExpr).expr
    } catch {
      return name
    }
    if (
      (getterAst.type !== 'ArrowFunctionExpression' && getterAst.type !== 'FunctionExpression') ||
      !getterAst.body
    ) {
      return name
    }
    const bodyExpr =
      getterAst.body.type !== 'BlockStatement'
        ? getterAst.body
        : getterAst.body.body.length === 1 && getterAst.body.body[0]?.type === 'ReturnStatement'
          ? getterAst.body.body[0].argument
          : null
    if (!bodyExpr || isDefinitelyNonPrimitiveExpr(bodyExpr, new Set())) {
      return name
    }
  }
  return null
}

export function checkPureComputedReturnsCollection(analyzed: AnalyzedScript): boolean {
  return findNonPrimitiveComputedName(analyzed) !== null
}

export function hasNonPrimitiveScopeRefBinding(
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
): boolean {
  if (analyzed.useSignalRuntime || analyzed.refs.size === 0) return false
  for (const refDef of analyzed.refs.values()) {
    const raw = refDef.initExpr.trim()
    if (!raw || raw === 'undefined') continue
    try {
      const exprAst = parseJsExpression(raw).expr
      if (isProvablyPrimitiveExpr(exprAst, new Set(), new Set())) continue
    } catch {
      continue
    }
    const ids = extractFreeIdentifiers(raw)
    let usesScope = false
    for (const id of ids) {
      if (id in staticScope) {
        usesScope = true
        break
      }
    }
    if (!usesScope) continue
    try {
      const val = evaluateStaticExpression(raw, staticScope, '<ref-init>')
      if ((typeof val === 'object' && val !== null) || typeof val === 'function') return true
    } catch {
      if (raw in staticScope) {
        const val = staticScope[raw]
        if ((typeof val === 'object' && val !== null) || typeof val === 'function') return true
      }
    }
  }
  return false
}
