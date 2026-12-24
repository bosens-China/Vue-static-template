export interface AstNode {
  type: string
  [key: string]: unknown
}

export const NOT_STATIC = Symbol('NOT_STATIC')

export type StaticPrimitive = string | number | boolean | null | undefined
export type StaticObject = { readonly [k: string]: EvalResult }
export type StaticValue = StaticPrimitive | readonly StaticValue[] | StaticObject
export type EvalResult = StaticValue | typeof NOT_STATIC

export function asAstNode(value: unknown): AstNode | null {
  return typeof value === 'object' && value !== null && 'type' in value ? (value as AstNode) : null
}

export function unwrapExpr(raw: unknown): AstNode | null {
  let node = asAstNode(raw)
  while (node) {
    if (
      node.type === 'ParenthesizedExpression' ||
      node.type === 'TSAsExpression' ||
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'TSTypeAssertion' ||
      node.type === 'TSNonNullExpression'
    ) {
      node = asAstNode(node.expression)
      continue
    }
    return node
  }
  return null
}

export function isStaticObject(value: EvalResult): value is StaticObject {
  return (
    value !== NOT_STATIC && value !== null && typeof value === 'object' && !Array.isArray(value)
  )
}

function readPropertyKey(rawKey: unknown, computed: boolean): string | null {
  const key = unwrapExpr(rawKey)
  if (!key) return null
  if (!computed && key.type === 'Identifier' && typeof key.name === 'string') return key.name
  if (key.type === 'Literal' && (typeof key.value === 'string' || typeof key.value === 'number')) {
    return String(key.value)
  }
  if (
    key.type === 'TemplateLiteral' &&
    Array.isArray(key.expressions) &&
    key.expressions.length === 0
  ) {
    const quasis = Array.isArray(key.quasis) ? key.quasis : []
    const first = asAstNode(quasis[0])
    const val = first?.value as { cooked?: string | null } | undefined
    return typeof val?.cooked === 'string' ? val.cooked : null
  }
  return null
}

export function evalStaticExpr(
  rawNode: unknown,
  consts: ReadonlyMap<string, StaticValue>,
  depth = 0,
): EvalResult {
  if (depth > 8) return NOT_STATIC
  const node = unwrapExpr(rawNode)
  if (!node) return NOT_STATIC

  if (node.type === 'Literal') {
    const v = node.value
    if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      return v
    }
    return NOT_STATIC
  }

  if (node.type === 'Identifier' && typeof node.name === 'string') {
    if (node.name === 'undefined') return undefined
    return consts.has(node.name) ? consts.get(node.name)! : NOT_STATIC
  }

  if (node.type === 'TemplateLiteral') {
    const quasis = Array.isArray(node.quasis) ? node.quasis : []
    const expressions = Array.isArray(node.expressions) ? node.expressions : []
    let out = ''
    for (let i = 0; i < quasis.length; i++) {
      const q = asAstNode(quasis[i])
      const cooked = (q?.value as { cooked?: string | null } | undefined)?.cooked
      if (typeof cooked !== 'string') return NOT_STATIC
      out += cooked
      if (i < expressions.length) {
        const part = evalStaticExpr(expressions[i], consts, depth + 1)
        if (part === NOT_STATIC || (typeof part !== 'string' && typeof part !== 'number')) {
          return NOT_STATIC
        }
        out += String(part)
      }
    }
    return out
  }

  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = evalStaticExpr(node.left, consts, depth + 1)
    const right = evalStaticExpr(node.right, consts, depth + 1)
    if (
      (typeof left === 'string' || typeof left === 'number') &&
      (typeof right === 'string' || typeof right === 'number')
    ) {
      return typeof left === 'string' || typeof right === 'string'
        ? `${left}${right}`
        : left + right
    }
    return NOT_STATIC
  }

  if (node.type === 'ArrayExpression' && Array.isArray(node.elements)) {
    const items: StaticValue[] = []
    for (const el of node.elements) {
      const elNode = asAstNode(el)
      if (!elNode || elNode.type === 'SpreadElement') return NOT_STATIC
      const val = evalStaticExpr(elNode, consts, depth + 1)
      if (val === NOT_STATIC) return NOT_STATIC
      items.push(val)
    }
    return items
  }

  if (node.type === 'ObjectExpression' && Array.isArray(node.properties)) {
    const out: Record<string, EvalResult> = Object.create(null) as Record<string, EvalResult>
    for (const rawProp of node.properties) {
      const prop = asAstNode(rawProp)
      if (!prop) return NOT_STATIC
      if (prop.type === 'SpreadElement') {
        const spreadVal = evalStaticExpr(prop.argument, consts, depth + 1)
        if (!isStaticObject(spreadVal)) return NOT_STATIC
        for (const [k, v] of Object.entries(spreadVal)) out[k] = v
        continue
      }
      if (prop.type !== 'Property' || prop.kind !== 'init') return NOT_STATIC
      const key = readPropertyKey(prop.key, Boolean(prop.computed))
      if (key === null) return NOT_STATIC
      // Keep NOT_STATIC sentinels on object keys so dynamic `serializer`/`persist`/`key`
      // are never silently treated as omitted.
      out[key] = evalStaticExpr(prop.value, consts, depth + 1)
    }
    return out
  }

  return NOT_STATIC
}

export function collectTopLevelConsts(body: readonly AstNode[]): Map<string, StaticValue> {
  const consts = new Map<string, StaticValue>()
  for (const rawStmt of body) {
    const stmt =
      rawStmt.type === 'ExportNamedDeclaration' && rawStmt.declaration
        ? asAstNode(rawStmt.declaration)
        : rawStmt
    if (!stmt || stmt.type !== 'VariableDeclaration' || stmt.kind !== 'const') continue
    if (!Array.isArray(stmt.declarations)) continue
    for (const rawDecl of stmt.declarations) {
      const decl = asAstNode(rawDecl)
      const id = asAstNode(decl?.id)
      if (!decl || id?.type !== 'Identifier' || typeof id.name !== 'string') continue
      const val = evalStaticExpr(decl.init, consts)
      if (val !== NOT_STATIC) consts.set(id.name, val)
    }
  }
  return consts
}
