import MagicString from 'magic-string'
import type { ArrowFunctionExpression, ImportDeclaration, Node } from 'oxc-parser'
import { rewriteFrameworkMacroImport } from '../../macros.js'
import { VueStaticCompileError } from '../../types.js'
import {
  analyzeAstScope,
  getStringLiteralValue,
  isAstNode,
  offsetToLineCol,
  parseJsExpression,
  walkRuntimeAst,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { checkScriptSyntaxCached, stripTypeScriptCached } from '../../utils/eval/ast-cache.js'
import { toEmitCallbackName } from '../../utils/html.js'

export interface RewriteImportStatementParams {
  stmt: ImportDeclaration
  source: string
  ms: MagicString
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
  localModuleTarget?: string
}

/**
 * Safely wrap an arbitrary JS expression on the left-hand side of `??` so
 * lower-precedence or non-mixable operators (`||`, `&&`, `?:`) never produce
 * invalid syntax when combined with nullish coalescing.
 */
export function wrapNullishFallback(expr: string, fallback: string): string {
  return `(${expr}) ?? ${fallback}`
}

/**
 * Rewrite a local browser ESM `ImportDeclaration` to point at its mapped output
 * path and strip TypeScript syntax / type-only specifiers.
 */
export function rewriteLocalImport(
  stmt: ImportDeclaration,
  source: string,
  mappedSpec: string,
): string | null {
  const escaped = mappedSpec.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  const impMs = new MagicString(source.slice(stmt.start, stmt.end))
  impMs.overwrite(stmt.source.start - stmt.start, stmt.source.end - stmt.start, `'${escaped}'`)
  const stripped = stripTypeScriptCached(impMs.toString(), 'import.ts').trim()
  return stripped || null
}

/**
 * Rewrite an external/framework `ImportDeclaration` into a vendor import,
 * stripping compile-time framework macros and TypeScript syntax.
 */
export function rewriteExternalImport(
  stmt: ImportDeclaration,
  source: string,
  vendorPrefix: string,
): { code: string | null; npmPackage: string | null } {
  const origSpec = stmt.source.value
  const targetSource = `'${vendorPrefix}${origSpec}.js'`
  const macroRewrite = rewriteFrameworkMacroImport(stmt, targetSource)

  let strippedImport: string | null
  if (macroRewrite.matched) {
    strippedImport = macroRewrite.code
  } else {
    const impMs = new MagicString(source.slice(stmt.start, stmt.end))
    impMs.overwrite(stmt.source.start - stmt.start, stmt.source.end - stmt.start, targetSource)
    strippedImport = stripTypeScriptCached(impMs.toString(), 'import.ts').trim() || null
  }

  return strippedImport
    ? { code: strippedImport, npmPackage: origSpec }
    : { code: null, npmPackage: null }
}

/**
 * Shared handler for browser-retained `ImportDeclaration` statements across
 * both 0 B erased mode (`script-transform.ts`) and signal mode (`signal-codegen.ts`).
 */
export function rewriteBrowserImportStatement(params: RewriteImportStatementParams): void {
  const { stmt, source, ms, vendorPrefix, topImports, usedNpmPackages, localModuleTarget } = params
  if (localModuleTarget !== undefined) {
    const stripped = rewriteLocalImport(stmt, source, localModuleTarget)
    if (stripped) topImports.push(stripped)
  } else {
    const rewritten = rewriteExternalImport(stmt, source, vendorPrefix)
    if (rewritten.code) {
      if (rewritten.npmPackage) usedNpmPackages.push(rewritten.npmPackage)
      topImports.push(rewritten.code)
    }
  }
  ms.remove(stmt.start, stmt.end)
}

/**
 * Rewrite a single `emit('evt', ...args)` call expression into `onEvt?.(...args)`.
 * Returns `true` when `node` was matched and rewritten.
 */
export function rewriteEmitCall(
  node: Node,
  ms: MagicString,
  emitVarName: string | null,
  visitArg?: (arg: Node) => void,
  emitCallbackMap?: ReadonlyMap<string, string>,
): boolean {
  if (
    !emitVarName ||
    node.type !== 'CallExpression' ||
    node.callee.type !== 'Identifier' ||
    node.callee.name !== emitVarName ||
    node.arguments.length < 1
  ) {
    return false
  }
  const evtName = getStringLiteralValue(node.arguments[0])
  if (evtName === null) return false

  const cbName = toEmitCallbackName(evtName)
  const target = emitCallbackMap?.get(cbName) ?? cbName
  if (node.arguments.length === 1) {
    ms.overwrite(node.start, node.end, `${target}?.()`)
  } else {
    const secondArg = node.arguments[1]!
    ms.overwrite(node.start, secondArg.start, `${target}?.(`)
    if (visitArg) {
      for (let i = 1; i < node.arguments.length; i++) visitArg(node.arguments[i]!)
    }
  }
  return true
}

/**
 * Walk a runtime AST subtree and rewrite every matching `emit(...)` call.
 */
export function rewriteAllEmitCalls(
  root: Node,
  ms: MagicString,
  emitVarName: string,
  emitCallbackMap?: ReadonlyMap<string, string>,
): void {
  walkRuntimeAst(root, {
    enter(node) {
      const matched = rewriteEmitCall(
        node,
        ms,
        emitVarName,
        (arg) => rewriteAllEmitCalls(arg, ms, emitVarName, emitCallbackMap),
        emitCallbackMap,
      )
      return matched ? false : undefined
    },
  })
}

/**
 * Rewrite `$emit('evt', ...)` / `<emitVar>('evt', ...)` calls inside a template
 * event expression into `onEvt?.(...)`, skipping locally shadowed callees.
 */
export function rewriteEmitCallInExpr(
  expr: string,
  emitVarName: string | null,
  localVars: ReadonlySet<string> = new Set(),
  emitCallbackMap?: ReadonlyMap<string, string>,
): string {
  if (!expr.includes('$emit') && !(emitVarName && expr.includes(emitVarName))) return expr
  let parsed: ReturnType<typeof parseJsExpression>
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
    (node, _parent, _key, scope) => {
      if (
        node.type === 'CallExpression' &&
        node.callee.type === 'Identifier' &&
        node.arguments.length >= 1
      ) {
        const name = node.callee.name
        const isEmit = name === '$emit' || (emitVarName !== null && name === emitVarName)
        if (!isEmit || localVars.has(name) || scope.find_owner(name) !== null) return undefined
        const evtName = getStringLiteralValue(node.arguments[0])
        if (evtName === null) return undefined
        const cbName = toEmitCallbackName(evtName)
        const target = emitCallbackMap?.get(cbName) ?? cbName
        const start = node.start - shift
        if (node.arguments.length === 1) {
          patches.push({ start, end: node.end - shift, replacement: `${target}?.()` })
          return false
        }
        patches.push({ start, end: node.arguments[1]!.start - shift, replacement: `${target}?.(` })
      }
      return undefined
    },
    analysis,
  )
  if (patches.length === 0) return expr
  patches.sort((a, b) => b.start - a.start)
  let out = expr
  for (const p of patches) out = out.slice(0, p.start) + p.replacement + out.slice(p.end)
  return out
}

/**
 * Fast syntax self-check on generated component JavaScript using the active
 * `CompilerRuntime` parser (Node oxc-parser / Browser Babel), preventing
 * malformed output from silently leaking to Rolldown or the browser.
 */
export function assertValidGeneratedJs(code: string, filePath: string): void {
  if (!code.trim()) return
  const error = checkScriptSyntaxCached(code, false)
  if (!error) return
  const { line, column } = offsetToLineCol(code, error.offset)
  throw new VueStaticCompileError(
    {
      code: 'CODEGEN_SYNTAX_ERROR',
      message: `Generated JavaScript contains a syntax error: ${error.message}`,
      file: filePath,
      line,
      column,
    },
    code,
  )
}

export function findOuterExprSpan(
  source: string,
  prefixEnd: number,
  innerStart: number,
  innerEnd: number,
): { outerStart: number; outerEnd: number } {
  let openParens = 0
  let firstParen = -1
  let idx = prefixEnd
  while (idx < innerStart) {
    const ch = source.charCodeAt(idx)
    if (ch === 47 && source.charCodeAt(idx + 1) === 47) {
      idx += 2
      while (idx < innerStart && source.charCodeAt(idx) !== 10) idx++
      continue
    }
    if (ch === 47 && source.charCodeAt(idx + 1) === 42) {
      idx += 2
      while (
        idx < innerStart &&
        !(source.charCodeAt(idx) === 42 && source.charCodeAt(idx + 1) === 47)
      ) {
        idx++
      }
      idx += 2
      continue
    }
    if (ch === 40) {
      if (firstParen === -1) firstParen = idx
      openParens++
    }
    idx++
  }

  if (openParens === 0) return { outerStart: innerStart, outerEnd: innerEnd }

  let cursor = innerEnd
  let outerEnd = innerEnd
  let remaining = openParens
  while (cursor < source.length && remaining > 0) {
    const ch = source.charCodeAt(cursor)
    if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
      cursor++
      continue
    }
    if (ch === 47 && source.charCodeAt(cursor + 1) === 47) {
      cursor += 2
      while (cursor < source.length && source.charCodeAt(cursor) !== 10) cursor++
      continue
    }
    if (ch === 47 && source.charCodeAt(cursor + 1) === 42) {
      cursor += 2
      while (
        cursor < source.length &&
        !(source.charCodeAt(cursor) === 42 && source.charCodeAt(cursor + 1) === 47)
      ) {
        cursor++
      }
      cursor += 2
      continue
    }
    if (ch === 41) {
      remaining--
      cursor++
      outerEnd = cursor
      continue
    }
    break
  }
  return { outerStart: firstParen !== -1 ? firstParen : innerStart, outerEnd }
}

export function findArrowTokenAfter(source: string, node: ArrowFunctionExpression): number {
  let searchFrom = node.start
  if ('returnType' in node && isAstNode(node.returnType)) {
    searchFrom = node.returnType.end
  } else if (node.params.length > 0) {
    searchFrom = node.params[node.params.length - 1]!.end
  }
  const arrowIdx = source.indexOf('=>', searchFrom)
  return arrowIdx === -1 ? node.body.start : arrowIdx + 2
}

export function formatUpdateCalls(
  mutatedRefs: ReadonlySet<string>,
  refUpdateFnMap: ReadonlyMap<string, string>,
  sep = '\n',
): string {
  const fns: string[] = []
  for (const refName of mutatedRefs) {
    const fnName = refUpdateFnMap.get(refName)
    if (fnName && !fns.includes(fnName)) fns.push(fnName)
  }
  return fns.map((fn) => `${fn}();`).join(sep)
}

export const CAN_EMIT_STMT_UPDATES = new Set([
  'ExpressionStatement',
  'VariableDeclaration',
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'DoWhileStatement',
  'IfStatement',
  'SwitchStatement',
  'LabeledStatement',
])

export function hasTrailingStmtTerminator(
  source: string,
  stmt: { start: number; end: number },
): boolean {
  const trimmedEnd = source.slice(stmt.start, stmt.end).trimEnd()
  return trimmedEnd.endsWith(';') || trimmedEnd.endsWith('}')
}

export function collectAssignedRefsInExpr(
  rawExpr: string,
  refNames: ReadonlySet<string>,
  localVars: ReadonlySet<string>,
): string[] {
  if (refNames.size === 0) return []
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    return []
  }
  const analysis = analyzeAstScope(parsed.expr)
  const out = new Set<string>()
  walkScopedRuntimeAst(
    parsed.expr,
    (node, _parent, _key, scope) => {
      if (node.type !== 'AssignmentExpression' && node.type !== 'UpdateExpression') return undefined
      let target: Node = node.type === 'AssignmentExpression' ? node.left : node.argument
      while (target.type === 'MemberExpression') target = target.object
      if (
        target.type === 'Identifier' &&
        !localVars.has(target.name) &&
        scope.find_owner(target.name) === null &&
        refNames.has(target.name)
      ) {
        out.add(target.name)
      }
      return undefined
    },
    analysis,
  )
  return [...out]
}
