import type { Expression, Program } from 'oxc-parser'

export type FormatParser = 'html' | 'css' | 'js'

export type CodeFormatter = (code: string, parser: FormatParser) => string | Promise<string>

export type FormatOption = boolean | CodeFormatter

export interface ScriptSyntaxError {
  message: string
  offset: number
}

export interface ScriptParseResult {
  program: Program
  error: ScriptSyntaxError | null
}

export interface JsExpressionParseResult {
  expr: Expression
  offsetShift: number
}

export interface StaticModuleSource {
  value: string
  start: number
  end: number
}

export interface ScannedStaticImport {
  source: string
  start: number
  end: number
  sourceStart: number
  sourceEnd: number
  isTypeOnly: boolean
  isSideEffectOnly: boolean
  hasDefault: boolean
  hasNamespace: boolean
  named: string[]
}

export interface ModuleMetadataResult {
  hasError: boolean
  error?: ScriptSyntaxError | null
  hasImportMeta?: boolean
  sources: StaticModuleSource[]
  imports: ScannedStaticImport[]
}

export interface CompilerRuntime {
  parseScriptAst(code: string, enableJsx?: boolean): ScriptParseResult
  parseJsExpression(code: string): JsExpressionParseResult
  stripTypeScript(code: string, filename?: string): string
  formatCode(code: string, parser: FormatParser): Promise<string>
  checkScriptSyntax?(code: string, enableJsx?: boolean): ScriptSyntaxError | null
  scanModuleMetadata?(code: string): ModuleMetadataResult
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
