import {
  compilePage as compilePageCore,
  compileSfc as compileSfcCore,
} from './compiler/compile-page.js'
import { applyFormatOption } from './format.js'
import {
  setDefaultCompilerRuntime,
  type FormatOption,
  type FormatParser,
} from './runtime/adapter.js'
import { browserRuntime } from './runtime/browser.js'
import type {
  CompilePageOptions,
  CompilePageResult,
  CompileSfcOptions,
  CompiledComponent,
} from './types.js'

setDefaultCompilerRuntime(browserRuntime, false)

export {
  VueStaticCompileError,
  type CompileDiagnostic,
  type StaticDataResolver,
  type CompiledComponent,
  type CompiledAsset,
  type CompilePageOptions,
  type CompilePageResult,
  type CompileSfcOptions,
  type PageMeta,
} from './types.js'

export {
  type CodeFormatter,
  type CompilerRuntime,
  type FormatOption,
  type FormatParser,
  type JsExpressionParseResult,
  type ScriptParseResult,
} from './runtime/adapter.js'

export {
  computed,
  definePageMeta,
  ref,
  useId,
  useTemplateRef,
  type ComputedRef,
  type Ref,
  type TemplateRef,
} from './macros.js'

export { browserRuntime } from './runtime/browser.js'

export function compileSfcBrowser(
  source: string,
  filePath = 'Playground.vue',
  options: CompileSfcOptions = {},
): Promise<CompiledComponent> {
  return compileSfcCore(source, filePath, {
    ...options,
    runtime: options.runtime ?? browserRuntime,
  })
}

export const compileSfc = compileSfcBrowser

export function compilePageBrowser(options: CompilePageOptions): Promise<CompilePageResult> {
  return compilePageCore({ ...options, runtime: options.runtime ?? browserRuntime })
}

export const compilePage = compilePageBrowser

export function formatCode(
  code: string,
  parser: FormatParser,
  format?: FormatOption,
): Promise<string> {
  return applyFormatOption(code, parser, format ?? true, browserRuntime)
}
