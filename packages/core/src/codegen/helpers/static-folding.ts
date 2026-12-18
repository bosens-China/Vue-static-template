import type { Expression, Node } from 'oxc-parser'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import { collectBindingNames, parseJsExpression, walkAst } from '../../utils/ast.js'
import { evaluateStaticExpression, isPureStaticExpression } from '../../utils/expr.js'
import { isJsonSerializableValue } from './local-imports.js'

const MAX_FOLDED_OBJECT_CHARS = 256

function isTrivialLiteral(node: Expression): boolean {
  if (node.type === 'Literal') return true
  if (node.type === 'Identifier' && node.name === 'undefined') return true
  if (
    node.type === 'UnaryExpression' &&
    (node.operator === '-' || node.operator === '+') &&
    node.argument.type === 'Literal'
  ) {
    return true
  }
  return false
}

function serializeFoldedValue(val: unknown): string | null {
  if (val === undefined) return 'undefined'
  if (val === null || typeof val === 'boolean' || typeof val === 'string') {
    return JSON.stringify(val)
  }
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN'
    if (val === Infinity) return 'Infinity'
    if (val === -Infinity) return '-Infinity'
    return JSON.stringify(val)
  }
  if (typeof val === 'object') {
    if (!isJsonSerializableValue(val)) return null
    try {
      const json = JSON.stringify(val)
      if (json !== undefined && json.length <= MAX_FOLDED_OBJECT_CHARS) {
        return json
      }
    } catch {
      return null
    }
  }
  return null
}

/**
 * Compute compile-time folded literals for `ref(staticExpr)` initializers (DF-06),
 * so e.g. `ref(ITEMS.length)` emits `18` instead of pulling the entire `ITEMS` catalog into client JS.
 */
export function computeFoldedRefInits(
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  excludedStaticNames: ReadonlySet<string>,
  filePath: string,
): Map<string, string> {
  const folded = new Map<string, string>()
  if (analyzed.refs.size === 0) return folded

  const propNames = new Set(analyzed.props.map((p) => p.localName))
  const blocked = new Set<string>([
    ...analyzed.reactiveVarNames,
    ...excludedStaticNames,
    ...propNames,
  ])

  const knownStatic = new Set<string>()
  for (const key of Object.keys(staticScope)) {
    if (!blocked.has(key)) {
      knownStatic.add(key)
    }
  }
  if (knownStatic.size === 0) return folded

  for (const [refName, refDef] of analyzed.refs) {
    const raw = refDef.initExpr.trim()
    if (!raw || raw === 'undefined') continue
    let exprAst: Expression
    try {
      exprAst = parseJsExpression(raw).expr
    } catch {
      continue
    }
    if (isTrivialLiteral(exprAst)) continue
    if (!isPureStaticExpression(exprAst, knownStatic, blocked)) continue

    try {
      const evaluated = evaluateStaticExpression(raw, staticScope, filePath)
      const literal = serializeFoldedValue(evaluated)
      if (literal !== null) {
        folded.set(refName, literal)
      }
    } catch {
      // Fall back to runtime initializer if static evaluation fails
    }
  }

  return folded
}

/**
 * Collect identifiers referenced by browser script statements, skipping initializers
 * of `ref(...)` declarations whose arguments were already folded to static literals.
 */
export function findBrowserReferencedIdsWithFolding(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  foldedRefInits: ReadonlyMap<string, string>,
): Set<string> {
  const refs = new Set<string>()
  if (!sfc.scriptAst) return refs

  const foldedStmtIndices = new Set<number>()
  for (const refName of foldedRefInits.keys()) {
    const info = analyzed.refs.get(refName)
    if (info) foldedStmtIndices.add(info.statementIndex)
  }

  const body = sfc.scriptAst.body
  for (const idx of analyzed.browserStatementIndices) {
    if (foldedStmtIndices.has(idx)) continue
    const stmt = body[idx]
    if (!stmt || stmt.type === 'ImportDeclaration') continue
    collectIds(stmt, new Set(), refs)
  }
  return refs
}

function collectIds(node: Node, locals: Set<string>, out: Set<string>): void {
  if (node.type === 'Identifier') {
    if (!locals.has(node.name)) out.add(node.name)
    return
  }
  if (node.type === 'MemberExpression') {
    collectIds(node.object, locals, out)
    if (node.computed) collectIds(node.property, locals, out)
    return
  }
  if (node.type === 'Property') {
    if (node.computed) collectIds(node.key, locals, out)
    collectIds(node.value, locals, out)
    return
  }
  if (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  ) {
    const inner = new Set(locals)
    if ('id' in node && node.id) inner.add(node.id.name)
    for (const p of node.params) collectBindingNames(p, inner)
    if (node.body) collectIds(node.body, inner, out)
    return
  }
  if (node.type === 'VariableDeclarator') {
    if (node.init) collectIds(node.init, locals, out)
    return
  }
  walkAst(node, (child, parent, key) => {
    if (child === node) return undefined
    if (
      key === 'typeAnnotation' ||
      key === 'typeParameters' ||
      key === 'typeArguments' ||
      key === 'returnType'
    ) {
      return false
    }
    if (parent === node) {
      collectIds(child, locals, out)
      return false
    }
    return false
  })
}
