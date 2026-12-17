import { parseSync, type Expression, type Node, type Program, type Statement } from 'oxc-parser'

export type AstNode = Node
export type AstProgram = Program
export type AstStatement = Statement
export type AstExpression = Expression

export interface OffsetLineCol {
  line: number
  column: number
}

export function offsetToLineCol(source: string, offset: number): OffsetLineCol {
  let line = 1
  let lastNewline = -1
  const clamped = Math.max(0, Math.min(offset, source.length))
  for (let i = 0; i < clamped; i++) {
    if (source.charCodeAt(i) === 10) {
      line++
      lastNewline = i
    }
  }
  return { line, column: clamped - lastNewline }
}

export function parseScriptAst(
  code: string,
  enableJsx = false,
): { program: Program; error: { message: string; offset: number } | null } {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    const offset = first.labels[0]?.start ?? 0
    return {
      program: res.program,
      error: { message: first.message, offset },
    }
  }
  return { program: res.program, error: null }
}

export function parseJsExpression(code: string): { expr: Expression; offsetShift: number } {
  const wrapped = `(${code})`
  const res = parseSync('expr.ts', wrapped, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    throw new Error(res.errors[0]!.message)
  }
  const first = res.program.body[0]
  if (!first || first.type !== 'ExpressionStatement') {
    throw new Error(`Invalid expression: ${code}`)
  }
  return { expr: first.expression, offsetShift: 1 }
}

export function isAstNode(value: unknown): value is Node {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}

export type AstVisitor = (node: Node, parent: Node | null, key: string | null) => boolean | void

export function walkAst(
  node: Node,
  visitor: AstVisitor,
  parent: Node | null = null,
  parentKey: string | null = null,
): void {
  const shouldDescend = visitor(node, parent, parentKey)
  if (shouldDescend === false) {
    return
  }

  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end' || key === 'loc' || key === 'raw') {
      continue
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isAstNode(item)) {
          walkAst(item, visitor, node, key)
        }
      }
    } else if (isAstNode(value)) {
      walkAst(value, visitor, node, key)
    }
  }
}

export function collectBindingNames(pattern: Node, out: Set<string> = new Set()): Set<string> {
  switch (pattern.type) {
    case 'Identifier':
      out.add(pattern.name)
      break
    case 'AssignmentPattern':
      collectBindingNames(pattern.left, out)
      break
    case 'RestElement':
      collectBindingNames(pattern.argument, out)
      break
    case 'ArrayPattern':
      for (const el of pattern.elements) {
        if (el) collectBindingNames(el, out)
      }
      break
    case 'ObjectPattern':
      for (const prop of pattern.properties) {
        if (prop.type === 'RestElement') {
          collectBindingNames(prop.argument, out)
        } else {
          collectBindingNames(prop.value, out)
        }
      }
      break
    default:
      break
  }
  return out
}

export function extractFreeIdentifiers(exprCode: string): Set<string> {
  const identifiers = new Set<string>()
  let parsed: { expr: Expression; offsetShift: number }
  try {
    parsed = parseJsExpression(exprCode)
  } catch {
    return identifiers
  }

  const visit = (node: Node, scoped: Set<string>): void => {
    if (node.type === 'Identifier') {
      if (!scoped.has(node.name)) {
        identifiers.add(node.name)
      }
      return
    }

    if (node.type === 'MemberExpression') {
      visit(node.object, scoped)
      if (node.computed) {
        visit(node.property, scoped)
      }
      return
    }

    if (node.type === 'Property') {
      if (node.computed) {
        visit(node.key, scoped)
      }
      visit(node.value, scoped)
      return
    }

    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
      const inner = new Set(scoped)
      for (const param of node.params) {
        collectBindingNames(param, inner)
      }
      if (node.body) visit(node.body, inner)
      return
    }

    if (node.type === 'VariableDeclarator') {
      if (node.init) visit(node.init, scoped)
      return
    }

    if (
      node.type === 'TSAsExpression' ||
      node.type === 'TSNonNullExpression' ||
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'TSTypeAssertion'
    ) {
      visit(node.expression, scoped)
      return
    }

    for (const [key, value] of Object.entries(node)) {
      if (
        key === 'start' ||
        key === 'end' ||
        key === 'typeAnnotation' ||
        key === 'typeParameters' ||
        key === 'typeArguments' ||
        key === 'returnType'
      ) {
        continue
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          if (isAstNode(item)) visit(item, scoped)
        }
      } else if (isAstNode(value)) {
        visit(value, scoped)
      }
    }
  }

  visit(parsed.expr, new Set())
  return identifiers
}

export function sliceNodeSource(source: string, node: { start: number; end: number }): string {
  return source.slice(node.start, node.end)
}

export function getStringLiteralValue(node: Node | null | undefined): string | null {
  if (!node) return null
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }
  return null
}
