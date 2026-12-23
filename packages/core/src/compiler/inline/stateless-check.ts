import type { CallExpression, Expression, Node, Statement } from 'oxc-parser'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { NODE_TYPES, type ParsedSfc, type TemplateChildNode } from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { getStringLiteralValue, sliceNodeSource } from '../../utils/ast.js'

export interface EmitForwardHelperInfo {
  params: string[]
  eventName: string
  argExprs: string[]
}

export type StatelessCheckResult =
  | { ok: true; emitHelpers: Map<string, EmitForwardHelperInfo> }
  | { ok: false; reason: string }

function unwrapParensAndTs(node: Node | null | undefined): Node | null {
  let cur: Node | null | undefined = node
  while (
    cur &&
    (cur.type === 'ParenthesizedExpression' ||
      cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSNonNullExpression')
  ) {
    cur = cur.expression
  }
  return cur ?? null
}

function extractSimpleParams(params: readonly Node[]): string[] | null {
  const out: string[] = []
  for (const p of params) {
    if (p.type === 'Identifier') {
      out.push(p.name)
    } else {
      return null
    }
  }
  return out
}

function extractPureEmitCall(
  expr: Node | null | undefined,
  emitVarName: string | null,
  source: string,
): { eventName: string; argExprs: string[] } | null {
  const unwrapped = unwrapParensAndTs(expr)
  if (!unwrapped || unwrapped.type !== 'CallExpression') return null
  const call = unwrapped as CallExpression
  if (
    call.callee.type !== 'Identifier' ||
    !emitVarName ||
    call.callee.name !== emitVarName ||
    call.arguments.length === 0
  ) {
    return null
  }
  const eventName = getStringLiteralValue(call.arguments[0])
  if (!eventName) return null
  const argExprs: string[] = []
  for (let i = 1; i < call.arguments.length; i++) {
    const arg = call.arguments[i]!
    if (arg.type === 'SpreadElement') return null
    argExprs.push(sliceNodeSource(source, arg as Expression))
  }
  return { eventName, argExprs }
}

function extractEmitHelperFromStmt(
  stmt: Statement,
  emitVarName: string | null,
  source: string,
): { name: string; info: EmitForwardHelperInfo } | null {
  if (!emitVarName) return null
  if (
    stmt.type === 'FunctionDeclaration' &&
    stmt.id &&
    !stmt.async &&
    !stmt.generator &&
    stmt.body
  ) {
    const params = extractSimpleParams(stmt.params)
    if (!params || stmt.body.body.length !== 1) return null
    const only = stmt.body.body[0]!
    const expr =
      only.type === 'ExpressionStatement'
        ? only.expression
        : only.type === 'ReturnStatement'
          ? only.argument
          : null
    const parsed = extractPureEmitCall(expr, emitVarName, source)
    if (!parsed) return null
    return { name: stmt.id.name, info: { params, ...parsed } }
  }

  if (
    stmt.type === 'VariableDeclaration' &&
    stmt.kind === 'const' &&
    stmt.declarations.length === 1
  ) {
    const decl = stmt.declarations[0]!
    if (decl.id.type !== 'Identifier' || !decl.init) return null
    const fn = unwrapParensAndTs(decl.init)
    if (
      !fn ||
      (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression') ||
      fn.async ||
      fn.generator
    ) {
      return null
    }
    const params = extractSimpleParams(fn.params)
    if (!params || !fn.body) return null
    let targetExpr: Node | null = null
    if (fn.body.type === 'BlockStatement') {
      if (fn.body.body.length !== 1) return null
      const only = fn.body.body[0]!
      targetExpr =
        only.type === 'ExpressionStatement'
          ? only.expression
          : only.type === 'ReturnStatement'
            ? only.argument
            : null
    } else {
      targetExpr = fn.body
    }
    const parsed = extractPureEmitCall(targetExpr, emitVarName, source)
    if (!parsed) return null
    return { name: decl.id.name, info: { params, ...parsed } }
  }

  return null
}

function hasUnsupportedDynamicSlot(nodes: readonly TemplateChildNode[]): string | null {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (node.tag === 'slot') {
      for (const p of node.props) {
        if (
          p.type === NODE_TYPES.DIRECTIVE &&
          p.name === 'bind' &&
          (!p.arg || p.arg.content === 'name')
        ) {
          return 'uses dynamic `<slot :name>`'
        }
      }
    }
    if (node.children.length > 0) {
      const inner = hasUnsupportedDynamicSlot(node.children)
      if (inner) return inner
    }
  }
  return null
}

export function checkStatelessInlinableComponent(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
): StatelessCheckResult {
  if (analyzed.refs.size > 0) {
    return { ok: false, reason: 'declares internal reactive `ref()` state' }
  }
  if (analyzed.models.size > 0) {
    return { ok: false, reason: 'declares stateful `defineModel()` state' }
  }
  if (analyzed.computeds.size > 0) {
    return { ok: false, reason: 'declares internal `computed()` state' }
  }
  if (analyzed.templateRefs.size > 0) {
    return { ok: false, reason: 'uses `useTemplateRef()` DOM handles' }
  }
  if (analyzed.useIdVars.length > 0) {
    return { ok: false, reason: 'calls per-instance `useId()`' }
  }
  if (analyzed.composableBindings.size > 0 || analyzed.localBrowserImports.length > 0) {
    return { ok: false, reason: 'calls external `useXxx` composables or runtime modules' }
  }
  if (analyzed.npmImports.length > 0) {
    return { ok: false, reason: 'imports client-side npm runtime modules' }
  }

  const emitHelpers = new Map<string, EmitForwardHelperInfo>()
  if (analyzed.browserStatementIndices.size > 0) {
    if (!sfc.scriptAst || !sfc.scriptContent) {
      return { ok: false, reason: 'contains runtime `<script setup>` statements' }
    }
    for (const idx of analyzed.browserStatementIndices) {
      const stmt = sfc.scriptAst.body[idx]
      if (!stmt) continue
      const helper = extractEmitHelperFromStmt(stmt, analyzed.emitVarName, sfc.scriptContent)
      if (!helper) {
        return {
          ok: false,
          reason: 'contains stateful runtime statements, watchers, or imperative side effects',
        }
      }
      emitHelpers.set(helper.name, helper.info)
    }
  }

  if (sfc.templateAst) {
    const slotIssue = hasUnsupportedDynamicSlot(sfc.templateAst.children)
    if (slotIssue) return { ok: false, reason: slotIssue }
  }

  return { ok: true, emitHelpers }
}

export function resolveInlineChildFilePath(params: {
  tag: string
  specifier: string
  resolvedPath?: string
  filePath: string
  line: number
  resolver: { resolveImport(specifier: string, importer: string): string | null } | null
}): string {
  const { tag, specifier, resolvedPath, filePath, line, resolver } = params
  if (!resolver) {
    throw new VueStaticCompileError({
      code: 'RESOLVER_REQUIRED',
      message: `Component \`${tag}\` (\`${specifier}\`) requires a \`resolver\` option in \`compilePage()\`.`,
      file: filePath,
      line,
    })
  }
  const childFilePath = resolvedPath ?? resolver.resolveImport(specifier, filePath)
  if (!childFilePath) {
    throw new VueStaticCompileError({
      code: 'COMPONENT_NOT_FOUND',
      message: `Cannot find child component \`${specifier}\` imported from ${filePath}.`,
      file: filePath,
      line,
    })
  }
  return childFilePath
}

export function throwDynamicBlockComponentError(params: {
  tag: string
  blockKind: 'v-if' | 'v-for'
  reason: string
  file: string
  line: number
  column?: number
}): never {
  const { tag, blockKind, reason, file, line, column } = params
  throw new VueStaticCompileError({
    code: 'NO_COMPONENT_IN_DYNAMIC_BLOCK',
    message: `Stateful Vue component \`<${tag}>\` cannot be used inside a reactive \`${blockKind}\` block (${reason}). Only stateless display and event-forwarding components can be inlined inside dynamic \`${blockKind}\`; move stateful components (such as dialogs or drawers) outside the \`${blockKind}\`, render \`<${tag}>\` statically with \`v-show\`, or use native HTML elements.`,
    file,
    line,
    column,
  })
}
