import type { Expression, Program } from 'oxc-parser'

export type FormatParser = 'html' | 'css' | 'js'

export type CodeFormatter = (code: string, parser: FormatParser) => string | Promise<string>

export type FormatOption = boolean | CodeFormatter

export interface ScriptParseResult {
  program: Program
  error: { message: string; offset: number } | null
}

export interface JsExpressionParseResult {
  expr: Expression
  offsetShift: number
}

export interface CompilerRuntime {
  parseScriptAst(code: string, enableJsx?: boolean): ScriptParseResult
  parseJsExpression(code: string): JsExpressionParseResult
  stripTypeScript(code: string, filename?: string): string
  formatCode(code: string, parser: FormatParser): Promise<string>
}

let defaultRuntime: CompilerRuntime | null = null
let activeRuntime: CompilerRuntime | null = null

export function setDefaultCompilerRuntime(runtime: CompilerRuntime, override = true): void {
  if (override || defaultRuntime === null) {
    defaultRuntime = runtime
  }
}

export function getCompilerRuntime(): CompilerRuntime {
  const runtime = activeRuntime ?? defaultRuntime
  if (!runtime) {
    throw new Error(
      'CompilerRuntime is not initialized. Import from "@vue-static-template/core" or "@vue-static-template/core/browser".',
    )
  }
  return runtime
}

export function withCompilerRuntime<T>(runtime: CompilerRuntime, fn: () => T): T {
  const prev = activeRuntime
  activeRuntime = runtime
  try {
    return fn()
  } finally {
    activeRuntime = prev
  }
}
