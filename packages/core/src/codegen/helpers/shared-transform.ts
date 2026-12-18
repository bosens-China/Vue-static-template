import MagicString from 'magic-string'
import type { ImportDeclaration, Node } from 'oxc-parser'
import { rewriteFrameworkMacroImport } from '../../macros.js'
import { getCompilerRuntime } from '../../runtime/adapter.js'
import { VueStaticCompileError } from '../../types.js'
import {
  getStringLiteralValue,
  offsetToLineCol,
  parseScriptAst,
  walkRuntimeAst,
} from '../../utils/ast.js'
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
  const stripped = getCompilerRuntime().stripTypeScript(impMs.toString(), 'import.ts').trim()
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
    strippedImport =
      getCompilerRuntime().stripTypeScript(impMs.toString(), 'import.ts').trim() || null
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
  if (node.arguments.length === 1) {
    ms.overwrite(node.start, node.end, `${cbName}?.()`)
  } else {
    const secondArg = node.arguments[1]!
    ms.overwrite(node.start, secondArg.start, `${cbName}?.(`)
    if (visitArg) {
      for (let i = 1; i < node.arguments.length; i++) visitArg(node.arguments[i]!)
    }
  }
  return true
}

/**
 * Walk a runtime AST subtree and rewrite every matching `emit(...)` call.
 */
export function rewriteAllEmitCalls(root: Node, ms: MagicString, emitVarName: string): void {
  walkRuntimeAst(root, {
    enter(node) {
      if (
        rewriteEmitCall(node, ms, emitVarName, (arg) => rewriteAllEmitCalls(arg, ms, emitVarName))
      ) {
        return false
      }
      return undefined
    },
  })
}

/**
 * Fast syntax self-check on generated component JavaScript using the active
 * `CompilerRuntime` parser (Node oxc-parser / Browser Babel), preventing
 * malformed output from silently leaking to Rolldown or the browser.
 */
export function assertValidGeneratedJs(code: string, filePath: string): void {
  if (!code.trim()) return
  const { error } = parseScriptAst(code, false)
  if (!error) return
  const { line, column } = offsetToLineCol(code, error.offset)
  throw new VueStaticCompileError({
    code: 'CODEGEN_SYNTAX_ERROR',
    message: `Generated JavaScript contains a syntax error: ${error.message}`,
    file: filePath,
    line,
    column,
  })
}
