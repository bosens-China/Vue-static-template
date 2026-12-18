import type { CallExpression, Node } from 'oxc-parser'
import { collectBindingNames, isAstNode } from '../../../utils/ast.js'

/** Methods safe ONLY when called on a known local `ref.value` (no in-place mutation of the ref). */
const REF_VALUE_READ_METHODS = new Set(
  'at concat endsWith entries every filter find findIndex flat flatMap get has includes indexOf join keys lastIndexOf map match reduce reduceRight replace slice some split startsWith test toFixed toLowerCase toString toUpperCase trim valueOf values'.split(
    ' ',
  ),
)

/** Side-effect-free global functions safe in arbitrary expressions (no callbacks). */
const PURE_GLOBAL_FNS = new Set(
  'Boolean Number String parseInt parseFloat isNaN isFinite'.split(' '),
)

/** Side-effect-free static namespace methods safe in arbitrary expressions (no callbacks). */
const PURE_STATIC_NS: Readonly<Record<string, ReadonlySet<string>>> = {
  Math: new Set('abs ceil floor max min round trunc sign pow sqrt'.split(' ')),
  Array: new Set(['isArray']),
  Object: new Set(['keys', 'values', 'entries']),
  Number: new Set('isFinite isInteger isNaN parseInt parseFloat'.split(' ')),
}

/** Narrow side-effect-free value methods with no callback arguments and no common service side effects. */
const PURE_EXPR_METHODS = new Set(
  'slice trim toLowerCase toUpperCase startsWith endsWith includes indexOf lastIndexOf join concat toFixed'.split(
    ' ',
  ),
)

const PURE_REF_UNWRAP_FNS = new Set(['unref', 'isRef', 'toValue'])
const SKIP_AST_KEYS = new Set(
  'start end typeAnnotation typeParameters typeArguments returnType'.split(' '),
)

function isPureCall(node: CallExpression): boolean {
  const argsPure = node.arguments.every((a) =>
    isPureExpression(a.type === 'SpreadElement' ? a.argument : a),
  )
  if (!argsPure) return false
  if (node.callee.type === 'Identifier') return PURE_GLOBAL_FNS.has(node.callee.name)
  if (
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property.type === 'Identifier'
  ) {
    const method = node.callee.property.name
    if (
      node.callee.object.type === 'Identifier' &&
      PURE_STATIC_NS[node.callee.object.name]?.has(method)
    ) {
      return true
    }
    return PURE_EXPR_METHODS.has(method) && isPureExpression(node.callee.object)
  }
  return false
}

export function isPureExpression(node: Node): boolean {
  switch (node.type) {
    case 'Literal':
    case 'Identifier':
    case 'ThisExpression':
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
      return true
    case 'CallExpression':
      return isPureCall(node)
    case 'TemplateLiteral':
      return node.expressions.every((expr) => isPureExpression(expr))
    case 'ArrayExpression':
      return node.elements.every(
        (el) => el === null || isPureExpression(el.type === 'SpreadElement' ? el.argument : el),
      )
    case 'ObjectExpression':
      return node.properties.every((prop) =>
        prop.type === 'SpreadElement'
          ? isPureExpression(prop.argument)
          : prop.kind === 'init' &&
            (!prop.computed || isPureExpression(prop.key)) &&
            isPureExpression(prop.value),
      )
    case 'UnaryExpression':
      return node.operator !== 'delete' && isPureExpression(node.argument)
    case 'BinaryExpression':
    case 'LogicalExpression':
      return isPureExpression(node.left) && isPureExpression(node.right)
    case 'ConditionalExpression':
      return (
        isPureExpression(node.test) &&
        isPureExpression(node.consequent) &&
        isPureExpression(node.alternate)
      )
    case 'MemberExpression':
      return isPureExpression(node.object) && (!node.computed || isPureExpression(node.property))
    case 'ChainExpression':
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
      return isPureExpression(node.expression)
    default:
      return false
  }
}

/** Visit default values (`AssignmentPattern.right`) and computed keys inside binding patterns. */
function visitPatternExpressions(
  pattern: Node,
  locals: ReadonlySet<string>,
  recurse: (child: Node, nextLocals: ReadonlySet<string>) => void,
): void {
  if (pattern.type === 'AssignmentPattern') {
    recurse(pattern.right, locals)
    visitPatternExpressions(pattern.left, locals, recurse)
    return
  }
  if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties) {
      if (prop.type === 'RestElement') {
        visitPatternExpressions(prop.argument, locals, recurse)
      } else {
        if (prop.computed) recurse(prop.key, locals)
        visitPatternExpressions(prop.value, locals, recurse)
      }
    }
    return
  }
  if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements) {
      if (el) visitPatternExpressions(el, locals, recurse)
    }
    return
  }
  if (pattern.type === 'RestElement') {
    visitPatternExpressions(pattern.argument, locals, recurse)
  }
}

function walkScopedChildren(
  node: Node,
  locals: ReadonlySet<string>,
  recurse: (child: Node, nextLocals: ReadonlySet<string>) => void,
): void {
  if (node.type === 'Property') {
    if (node.computed) recurse(node.key, locals)
    recurse(node.value, locals)
    return
  }
  if (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  ) {
    const inner = new Set(locals)
    if ('id' in node && node.id) inner.add(node.id.name)
    for (const p of node.params) {
      visitPatternExpressions(p, inner, recurse)
      collectBindingNames(p, inner)
    }
    if (node.body) recurse(node.body, inner)
    return
  }
  if (node.type === 'VariableDeclarator') {
    visitPatternExpressions(node.id, locals, recurse)
    if (node.init) recurse(node.init, locals)
    return
  }
  if (node.type === 'BlockStatement') {
    const inner = new Set(locals)
    for (const st of node.body) {
      if (st.type === 'FunctionDeclaration' && st.id) inner.add(st.id.name)
      else if (st.type === 'VariableDeclaration') {
        for (const d of st.declarations) collectBindingNames(d.id, inner)
      }
    }
    for (const st of node.body) recurse(st, inner)
    return
  }
  for (const [k, v] of Object.entries(node)) {
    if (SKIP_AST_KEYS.has(k)) continue
    if (Array.isArray(v)) {
      for (const item of v) if (isAstNode(item)) recurse(item, locals)
    } else if (isAstNode(v)) {
      recurse(v, locals)
    }
  }
}

function isDirectRefValue(
  node: Node,
  refNames: ReadonlySet<string>,
  locals: ReadonlySet<string>,
): string | null {
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.object.type === 'Identifier' &&
    !locals.has(node.object.name) &&
    refNames.has(node.object.name) &&
    node.property.type === 'Identifier' &&
    node.property.name === 'value'
  ) {
    return node.object.name
  }
  return null
}

function getRootRefValueName(
  node: Node,
  refNames: ReadonlySet<string>,
  locals: ReadonlySet<string>,
): string | null {
  const direct = isDirectRefValue(node, refNames, locals)
  if (direct) return direct
  if (node.type === 'MemberExpression') return getRootRefValueName(node.object, refNames, locals)
  if (
    node.type === 'TSNonNullExpression' ||
    node.type === 'ParenthesizedExpression' ||
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'ChainExpression'
  ) {
    return getRootRefValueName(node.expression, refNames, locals)
  }
  return null
}

/** Collect `ref.value` mutations inside assignment / for-in / for-of LHS targets (including destructuring). */
function collectLhsRefWrites(
  target: Node,
  refNames: ReadonlySet<string>,
  locals: ReadonlySet<string>,
  out: Set<string>,
): void {
  const mutated = getRootRefValueName(target, refNames, locals)
  if (mutated) {
    out.add(mutated)
    return
  }
  if (target.type === 'AssignmentPattern') {
    collectLhsRefWrites(target.left, refNames, locals, out)
    collectRefMutationsAndEscapes(target.right, refNames, locals, out)
    return
  }
  if (target.type === 'ArrayPattern') {
    for (const el of target.elements) {
      if (el) collectLhsRefWrites(el, refNames, locals, out)
    }
    return
  }
  if (target.type === 'ObjectPattern') {
    for (const prop of target.properties) {
      if (prop.type === 'RestElement') {
        collectLhsRefWrites(prop.argument, refNames, locals, out)
      } else {
        if (prop.computed) collectRefMutationsAndEscapes(prop.key, refNames, locals, out)
        collectLhsRefWrites(prop.value, refNames, locals, out)
      }
    }
    return
  }
  if (target.type === 'RestElement') {
    collectLhsRefWrites(target.argument, refNames, locals, out)
    return
  }
  collectRefMutationsAndEscapes(target, refNames, locals, out)
}

export function collectFreeIdsFromNode(
  node: Node,
  locals: ReadonlySet<string>,
  out: Set<string>,
): void {
  if (node.type === 'Identifier') {
    if (!locals.has(node.name)) out.add(node.name)
    return
  }
  if (node.type === 'MemberExpression') {
    collectFreeIdsFromNode(node.object, locals, out)
    if (node.computed) collectFreeIdsFromNode(node.property, locals, out)
    return
  }
  walkScopedChildren(node, locals, (child, next) => collectFreeIdsFromNode(child, next, out))
}

export function collectRefMutationsAndEscapes(
  node: Node,
  refNames: ReadonlySet<string>,
  locals: ReadonlySet<string>,
  out: Set<string>,
): void {
  if (node.type === 'Identifier') {
    if (!locals.has(node.name) && refNames.has(node.name)) out.add(node.name)
    return
  }
  if (node.type === 'AssignmentExpression') {
    collectLhsRefWrites(node.left, refNames, locals, out)
    collectRefMutationsAndEscapes(node.right, refNames, locals, out)
    return
  }
  if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') {
    if (node.left.type === 'VariableDeclaration') {
      const inner = new Set(locals)
      for (const d of node.left.declarations) {
        visitPatternExpressions(d.id, inner, (c, next) =>
          collectRefMutationsAndEscapes(c, refNames, next, out),
        )
        collectBindingNames(d.id, inner)
      }
      collectRefMutationsAndEscapes(node.right, refNames, locals, out)
      collectRefMutationsAndEscapes(node.body, refNames, inner, out)
    } else {
      collectLhsRefWrites(node.left, refNames, locals, out)
      collectRefMutationsAndEscapes(node.right, refNames, locals, out)
      collectRefMutationsAndEscapes(node.body, refNames, locals, out)
    }
    return
  }
  if (
    node.type === 'UpdateExpression' ||
    (node.type === 'UnaryExpression' && node.operator === 'delete')
  ) {
    const mutated = getRootRefValueName(node.argument, refNames, locals)
    if (mutated) out.add(mutated)
    else collectRefMutationsAndEscapes(node.argument, refNames, locals, out)
    return
  }
  if (node.type === 'CallExpression') {
    const firstArg = node.arguments[0]
    if (
      node.callee.type === 'Identifier' &&
      !locals.has(node.callee.name) &&
      PURE_REF_UNWRAP_FNS.has(node.callee.name) &&
      node.arguments.length === 1 &&
      firstArg?.type === 'Identifier' &&
      refNames.has(firstArg.name) &&
      !locals.has(firstArg.name)
    ) {
      return
    }
    if (node.callee.type === 'MemberExpression') {
      const rootRef = getRootRefValueName(node.callee.object, refNames, locals)
      if (rootRef) {
        const methodName =
          !node.callee.computed && node.callee.property.type === 'Identifier'
            ? node.callee.property.name
            : null
        if (!methodName || !REF_VALUE_READ_METHODS.has(methodName)) out.add(rootRef)
        if (node.callee.computed) {
          collectRefMutationsAndEscapes(node.callee.property, refNames, locals, out)
        }
        for (const arg of node.arguments) collectRefMutationsAndEscapes(arg, refNames, locals, out)
        return
      }
    }
    collectRefMutationsAndEscapes(node.callee, refNames, locals, out)
    for (const arg of node.arguments) collectRefMutationsAndEscapes(arg, refNames, locals, out)
    return
  }
  if (node.type === 'MemberExpression') {
    if (isDirectRefValue(node, refNames, locals)) return
    collectRefMutationsAndEscapes(node.object, refNames, locals, out)
    if (node.computed) collectRefMutationsAndEscapes(node.property, refNames, locals, out)
    return
  }
  walkScopedChildren(node, locals, (child, next) =>
    collectRefMutationsAndEscapes(child, refNames, next, out),
  )
}
