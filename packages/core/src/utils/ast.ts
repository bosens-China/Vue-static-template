import { walk, type Node as EstreeNode } from 'estree-walker'
import type { Expression, Node, Program } from 'oxc-parser'
import { Scope, analyze, extract_names } from 'periscopic'
import { getCompilerRuntime } from '../runtime/adapter.js'
import {
  getOrComputeFreeIdentifiersCached,
  parseJsExpressionCached,
  stripTypeScriptCached,
} from './eval/ast-cache.js'

export type AstScope = Scope

export interface OffsetLineCol {
  line: number
  column: number
}

const TS_UNWRAP_EXPR_TYPES = new Set(
  'TSAsExpression TSSatisfiesExpression TSNonNullExpression TSTypeAssertion TSInstantiationExpression'.split(
    ' ',
  ),
)
const TS_RUNTIME_NODE_TYPES = new Set([
  ...TS_UNWRAP_EXPR_TYPES,
  'TSParameterProperty',
  'TSEnumDeclaration',
  'TSEnumMember',
  'TSEnumBody',
])
const TS_TYPE_ONLY_KEYS = new Set(
  'typeAnnotation typeParameters typeArguments superTypeParameters superTypeArguments returnType implements'.split(
    ' ',
  ),
)
const PROJECT_SKIP_KEYS = new Set([
  ...'start end loc extra raw range tokens comments'.split(' '),
  ...TS_TYPE_ONLY_KEYS,
])

interface RawAstRecord {
  type: string
  [key: string]: unknown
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
  return getCompilerRuntime().parseScriptAst(code, enableJsx)
}

export function parseJsExpression(code: string): { expr: Expression; offsetShift: number } {
  return parseJsExpressionCached(code)
}

export function isAstNode(value: unknown): value is Node {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}

function isTypeOnlyNode(node: RawAstRecord): boolean {
  if (node.type === 'ImportDeclaration' || node.type === 'ImportSpecifier') {
    return node.importKind === 'type'
  }
  if (
    node.type === 'ExportNamedDeclaration' ||
    node.type === 'ExportAllDeclaration' ||
    node.type === 'ExportSpecifier'
  ) {
    return node.exportKind === 'type'
  }
  if (node.type === 'TSEnumDeclaration') return node.declare === true
  if (node.type.startsWith('TS')) return !TS_RUNTIME_NODE_TYPES.has(node.type)
  return false
}

export type AstVisitor = (node: Node, parent: Node | null, key: string | null) => boolean | void

export function walkAst(node: Node, visitor: AstVisitor): void {
  walk(node as unknown as EstreeNode, {
    enter(cur, parent, prop) {
      const key = typeof prop === 'string' ? prop : null
      if (visitor(cur as unknown as Node, (parent as unknown as Node) ?? null, key) === false) {
        this.skip()
      }
    },
  })
}

export interface RuntimeAstHandlers {
  enter?: AstVisitor
  leave?: (node: Node, parent: Node | null, key: string | null) => void
}

/** Walk runtime AST nodes via `estree-walker`, skipping TS type-only declarations and fields. */
export function walkRuntimeAst(node: Node, handlers: RuntimeAstHandlers): void {
  walk(node as unknown as EstreeNode, {
    enter(cur, parent, prop) {
      const key = typeof prop === 'string' ? prop : null
      if (
        (key !== null && TS_TYPE_ONLY_KEYS.has(key)) ||
        isTypeOnlyNode(cur as unknown as RawAstRecord)
      ) {
        this.skip()
        return
      }
      if (
        handlers.enter?.(cur as unknown as Node, (parent as unknown as Node) ?? null, key) === false
      ) {
        this.skip()
      }
    },
    leave: handlers.leave
      ? (cur, parent, prop) => {
          handlers.leave!(
            cur as unknown as Node,
            (parent as unknown as Node) ?? null,
            typeof prop === 'string' ? prop : null,
          )
        }
      : undefined,
  })
}

/** True when a node is in a non-reference key/label position (`obj.prop`, `{ k: 1 }`, `label:`). */
export function isNonReferenceKeyPosition(parent: Node | null, key: string | null): boolean {
  if (!parent || !key) return false
  switch (parent.type) {
    case 'MemberExpression':
      return !parent.computed && key === 'property'
    case 'Property':
    case 'MethodDefinition':
    case 'PropertyDefinition':
      return !parent.computed && key === 'key'
    case 'LabeledStatement':
    case 'BreakStatement':
    case 'ContinueStatement':
      return key === 'label'
    case 'MetaProperty':
      return true
    default:
      return false
  }
}

export function collectBindingNames(pattern: Node, out: Set<string> = new Set()): Set<string> {
  const raw = pattern as unknown as RawAstRecord
  const target =
    raw.type === 'TSParameterProperty' && isAstNode(raw.parameter) ? raw.parameter : pattern
  for (const name of extract_names(target as unknown as EstreeNode)) out.add(name)
  return out
}

function projectChild(value: unknown, cloneToOrig: Map<EstreeNode, Node>): EstreeNode | null {
  return isAstNode(value) ? projectToEstree(value as unknown as RawAstRecord, cloneToOrig) : null
}

function projectToEstree(
  node: RawAstRecord,
  cloneToOrig: Map<EstreeNode, Node>,
): EstreeNode | null {
  if (TS_UNWRAP_EXPR_TYPES.has(node.type)) return projectChild(node.expression, cloneToOrig)
  if (node.type === 'TSParameterProperty') return projectChild(node.parameter, cloneToOrig)
  if (node.type === 'ImportNamespaceSpecifier') {
    const local = projectChild(node.local, cloneToOrig)
    return local ? ({ type: 'ImportDefaultSpecifier', local } as unknown as EstreeNode) : null
  }
  if (node.type === 'MetaProperty') return { type: 'ThisExpression' } as unknown as EstreeNode
  if (isTypeOnlyNode(node)) return null
  if (node.type === 'TSEnumDeclaration') {
    const id = projectChild(node.id, cloneToOrig)
    if (!id) return null
    const bodyMembers =
      isAstNode(node.body) && Array.isArray((node.body as unknown as RawAstRecord).members)
        ? ((node.body as unknown as RawAstRecord).members as unknown[])
        : null
    const members = bodyMembers ?? (Array.isArray(node.members) ? node.members : [])
    const initExprs: EstreeNode[] = []
    for (const m of members) {
      const init = isAstNode(m)
        ? projectChild((m as unknown as RawAstRecord).initializer, cloneToOrig)
        : null
      if (init) initExprs.push(init)
    }
    const init =
      initExprs.length > 0 ? { type: 'SequenceExpression', expressions: initExprs } : null
    return {
      type: 'VariableDeclaration',
      kind: 'const',
      declarations: [{ type: 'VariableDeclarator', id, init }],
    } as unknown as EstreeNode
  }

  const clone: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(node)) {
    if (PROJECT_SKIP_KEYS.has(k)) continue
    if (Array.isArray(v)) {
      const arr: unknown[] = []
      for (const item of v) {
        if (item === null) arr.push(null)
        else if (isAstNode(item)) {
          const projected = projectToEstree(item as unknown as RawAstRecord, cloneToOrig)
          if (projected !== null) arr.push(projected)
        } else arr.push(item)
      }
      clone[k] = arr
    } else if (isAstNode(v)) {
      clone[k] = projectToEstree(v as unknown as RawAstRecord, cloneToOrig)
    } else {
      clone[k] = v
    }
  }

  const estreeNode = clone as unknown as EstreeNode
  cloneToOrig.set(estreeNode, node as unknown as Node)
  return estreeNode
}

export interface AstScopeAnalysis {
  /** Free (unbound) runtime identifiers referenced anywhere in the analyzed AST. */
  globals: Set<string>
  /** Root lexical scope produced by `periscopic`. */
  rootScope: Scope
  /** Maps original AST scope-creating nodes to their `periscopic` `Scope`. */
  scopeMap: WeakMap<Node, Scope>
}

const astScopeCache = new WeakMap<Node, AstScopeAnalysis>()

/** Perform TS-safe lexical scope analysis on an `oxc-parser` or Babel AST via `periscopic`. */
export function analyzeAstScope(node: Node): AstScopeAnalysis {
  const cached = astScopeCache.get(node)
  if (cached) return cached

  const cloneToOrig = new Map<EstreeNode, Node>()
  const projected = projectToEstree(node as unknown as RawAstRecord, cloneToOrig)
  if (!projected) {
    const empty: AstScopeAnalysis = {
      globals: new Set(),
      rootScope: new Scope(null, false),
      scopeMap: new WeakMap(),
    }
    astScopeCache.set(node, empty)
    return empty
  }

  const root: EstreeNode =
    projected.type === 'Program'
      ? projected
      : projected.type.endsWith('Statement') || projected.type.endsWith('Declaration')
        ? ({ type: 'Program', sourceType: 'module', body: [projected] } as unknown as EstreeNode)
        : ({ type: 'ExpressionStatement', expression: projected } as unknown as EstreeNode)

  const { map, scope, globals } = analyze(root)
  const scopeMap = new WeakMap<Node, Scope>()
  for (const [cloned, orig] of cloneToOrig) {
    const nodeScope = map.get(cloned)
    if (nodeScope) scopeMap.set(orig, nodeScope)
  }
  const result: AstScopeAnalysis = { globals: new Set(globals.keys()), rootScope: scope, scopeMap }
  astScopeCache.set(node, result)
  return result
}

export type ScopedAstVisitor = (
  node: Node,
  parent: Node | null,
  key: string | null,
  scope: Scope,
) => boolean | void

/** Walk runtime AST nodes while tracking the active `periscopic` lexical `Scope`. */
export function walkScopedRuntimeAst(
  root: Node,
  visitor: ScopedAstVisitor,
  analysis: AstScopeAnalysis = analyzeAstScope(root),
): void {
  const scopeStack: Scope[] = [analysis.rootScope]
  const pushedNodes = new WeakSet<Node>()

  walkRuntimeAst(root, {
    enter(node, parent, key) {
      const enteredScope = analysis.scopeMap.get(node)
      const activeScope = enteredScope ?? scopeStack[scopeStack.length - 1]!
      if (visitor(node, parent, key, activeScope) === false) return false
      if (enteredScope) {
        scopeStack.push(enteredScope)
        pushedNodes.add(node)
      }
      return undefined
    },
    leave(node) {
      if (pushedNodes.has(node)) scopeStack.pop()
    },
  })
}

export function collectFreeIdentifiersFromNode(
  node: Node,
  initialLocals?: ReadonlySet<string>,
  out: Set<string> = new Set(),
): Set<string> {
  for (const name of analyzeAstScope(node).globals) {
    if (!initialLocals || !initialLocals.has(name)) out.add(name)
  }
  return out
}

export function extractFreeIdentifiers(exprCode: string): Set<string> {
  return getOrComputeFreeIdentifiersCached(exprCode, (expr) => analyzeAstScope(expr).globals)
}

export function sliceNodeSource(source: string, node: { start: number; end: number }): string {
  return source.slice(node.start, node.end)
}

export function unwrapTsExpr(node: Node | null | undefined): Node | null {
  let cur: Node | null | undefined = node
  while (cur && TS_UNWRAP_EXPR_TYPES.has(cur.type) && 'expression' in cur) {
    cur = (cur as { expression: Node | null | undefined }).expression
  }
  return cur ?? null
}

/** Static string value of a `'str'` literal or an interpolation-free `` `str` `` template literal. */
export function getStringLiteralValue(node: Node | null | undefined): string | null {
  if (node?.type === 'Literal') return typeof node.value === 'string' ? node.value : null
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? null
  }
  return null
}

/**
 * Strip an optional trailing semicolon from a validated single-statement
 * `@event` handler (e.g. `handle($event);` or `emit('a');`) so downstream
 * expression parsers (`parseJsExpression`) always receive a pure expression.
 */
export function normalizeEventHandlerExpr(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed.includes(';')) return trimmed
  const parsed = parseScriptAst(trimmed, false)
  if (
    !parsed.error &&
    parsed.program.body.length === 1 &&
    parsed.program.body[0]!.type === 'ExpressionStatement'
  ) {
    const expr = parsed.program.body[0]!.expression
    return trimmed.slice(expr.start, expr.end).trim()
  }
  return trimmed.replace(/;+\s*$/, '').trim()
}

export function stripTsExpressionForEval(expr: string, astExpr: Expression): string {
  let hasTs = false
  walkAst(astExpr, (node) => {
    if (hasTs) return false
    if (
      node.type.startsWith('TS') ||
      ('typeAnnotation' in node && Boolean(node.typeAnnotation)) ||
      ('typeArguments' in node && Boolean(node.typeArguments)) ||
      ('typeParameters' in node && Boolean(node.typeParameters)) ||
      ('returnType' in node && Boolean(node.returnType))
    ) {
      hasTs = true
      return false
    }
    return undefined
  })
  if (!hasTs) return expr
  return stripTypeScriptCached(`(${expr})`, 'expr.ts').trim().replace(/;\s*$/, '')
}
