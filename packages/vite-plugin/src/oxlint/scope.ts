export interface TextPosition {
  line: number
  column: number
}

export interface EstreeLoc {
  start: TextPosition
  end: TextPosition
}

export interface EstreeNode {
  type: string
  loc?: EstreeLoc
  parent?: EstreeNode
  name?: string
  value?: unknown
  computed?: boolean
  kind?: string
  object?: EstreeNode
  property?: EstreeNode
  callee?: EstreeNode
  id?: EstreeNode | null
  init?: EstreeNode | null
  left?: EstreeNode
  right?: EstreeNode
  argument?: EstreeNode
  parameter?: EstreeNode
  param?: EstreeNode | null
  params?: readonly EstreeNode[]
  body?: EstreeNode | readonly EstreeNode[]
  declarations?: readonly EstreeNode[]
  elements?: readonly (EstreeNode | null)[]
  properties?: readonly EstreeNode[]
  consequent?: EstreeNode | readonly EstreeNode[]
  alternate?: EstreeNode | null
  block?: EstreeNode
  handler?: EstreeNode | null
  finalizer?: EstreeNode | null
  cases?: readonly EstreeNode[]
}

function isEstreeNode(value: unknown): value is EstreeNode {
  return typeof value === 'object' && value !== null && 'type' in value
}

function patternBindsName(pattern: EstreeNode | null | undefined, name: string): boolean {
  if (!pattern) return false
  switch (pattern.type) {
    case 'Identifier':
      return pattern.name === name
    case 'AssignmentPattern':
      return patternBindsName(pattern.left, name)
    case 'RestElement':
      return patternBindsName(pattern.argument, name)
    case 'TSParameterProperty':
      return patternBindsName(pattern.parameter, name)
    case 'ArrayPattern':
      return Boolean(pattern.elements?.some((el) => patternBindsName(el, name)))
    case 'ObjectPattern':
      return Boolean(
        pattern.properties?.some((prop) =>
          prop.type === 'RestElement'
            ? patternBindsName(prop.argument, name)
            : isEstreeNode(prop.value) && patternBindsName(prop.value, name),
        ),
      )
    default:
      return false
  }
}

function statementsBindName(stmts: readonly EstreeNode[], name: string): boolean {
  for (const stmt of stmts) {
    if (
      stmt.type === 'VariableDeclaration' &&
      stmt.declarations?.some((decl) => patternBindsName(decl.id, name))
    ) {
      return true
    }
    if (
      (stmt.type === 'FunctionDeclaration' || stmt.type === 'ClassDeclaration') &&
      stmt.id?.type === 'Identifier' &&
      stmt.id.name === name
    ) {
      return true
    }
  }
  return false
}

function hasHoistedVar(node: EstreeNode | null | undefined, name: string): boolean {
  if (!node) return false
  switch (node.type) {
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
    case 'StaticBlock':
      return false
    case 'VariableDeclaration':
      return (
        node.kind === 'var' && Boolean(node.declarations?.some((d) => patternBindsName(d.id, name)))
      )
    case 'BlockStatement':
      return Array.isArray(node.body) && node.body.some((stmt) => hasHoistedVar(stmt, name))
    case 'IfStatement':
      return (
        (isEstreeNode(node.consequent) && hasHoistedVar(node.consequent, name)) ||
        hasHoistedVar(node.alternate, name)
      )
    case 'ForStatement':
      return (
        hasHoistedVar(node.init, name) ||
        (isEstreeNode(node.body) && hasHoistedVar(node.body, name))
      )
    case 'ForInStatement':
    case 'ForOfStatement':
      return (
        hasHoistedVar(node.left, name) ||
        (isEstreeNode(node.body) && hasHoistedVar(node.body, name))
      )
    case 'WhileStatement':
    case 'DoWhileStatement':
    case 'WithStatement':
    case 'LabeledStatement':
      return isEstreeNode(node.body) && hasHoistedVar(node.body, name)
    case 'TryStatement':
      return (
        hasHoistedVar(node.block, name) ||
        (isEstreeNode(node.handler?.body) && hasHoistedVar(node.handler.body, name)) ||
        hasHoistedVar(node.finalizer, name)
      )
    case 'SwitchStatement':
      return Boolean(
        node.cases?.some(
          (c) => Array.isArray(c.consequent) && c.consequent.some((s) => hasHoistedVar(s, name)),
        ),
      )
    default:
      return false
  }
}

/**
 * Returns `true` when `name` is shadowed by a lexical, parameter, catch, loop, or hoisted `var`
 * binding in any enclosing non-Program scope above `refNode`.
 */
export function isIdentifierShadowed(refNode: EstreeNode, name: string): boolean {
  let cur: EstreeNode = refNode
  let parent = cur.parent
  while (parent && parent.type !== 'Program') {
    switch (parent.type) {
      case 'BlockStatement':
        if (Array.isArray(parent.body) && statementsBindName(parent.body, name)) return true
        break
      case 'SwitchStatement':
        if (
          parent.cases?.some(
            (c) => Array.isArray(c.consequent) && statementsBindName(c.consequent, name),
          )
        ) {
          return true
        }
        break
      case 'ForStatement':
        if (
          cur !== parent.init &&
          parent.init?.type === 'VariableDeclaration' &&
          parent.init.declarations?.some((d) => patternBindsName(d.id, name))
        ) {
          return true
        }
        break
      case 'ForInStatement':
      case 'ForOfStatement':
        if (
          cur !== parent.right &&
          parent.left?.type === 'VariableDeclaration' &&
          parent.left.declarations?.some((d) => patternBindsName(d.id, name))
        ) {
          return true
        }
        break
      case 'CatchClause':
        if (cur === parent.body && patternBindsName(parent.param, name)) return true
        break
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        if (parent.params?.some((p) => patternBindsName(p, name))) return true
        if (
          parent.type === 'FunctionExpression' &&
          parent.id?.type === 'Identifier' &&
          parent.id.name === name
        ) {
          return true
        }
        if (cur === parent.body && isEstreeNode(parent.body) && hasHoistedVar(parent.body, name)) {
          return true
        }
        break
      case 'StaticBlock':
        if (
          Array.isArray(parent.body) &&
          (statementsBindName(parent.body, name) || parent.body.some((s) => hasHoistedVar(s, name)))
        ) {
          return true
        }
        break
    }
    cur = parent
    parent = parent.parent
  }
  return false
}
