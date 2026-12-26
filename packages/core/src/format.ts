import {
  getCompilerRuntime,
  type CompilerRuntime,
  type FormatOption,
  type FormatParser,
} from './runtime/adapter.js'
import { minifyHtmlLight } from './runtime/html-minify.js'
import { formatCodeCached } from './utils/eval/ast-cache.js'

export type { CodeFormatter, FormatOption, FormatParser } from './runtime/adapter.js'

export function minifyHtml(code: string): string {
  return minifyHtmlLight(code)
}

export async function formatCode(
  code: string,
  parser: FormatParser,
  runtime?: CompilerRuntime,
): Promise<string> {
  return formatCodeCached(code, parser, runtime ?? getCompilerRuntime())
}

export async function applyFormatOption(
  code: string,
  parser: FormatParser,
  format: FormatOption | undefined,
  runtime?: CompilerRuntime,
): Promise<string> {
  if (format === false || !code.trim()) {
    return code
  }
  if (typeof format === 'function') {
    return format(code, parser)
  }
  return formatCode(code, parser, runtime)
}
