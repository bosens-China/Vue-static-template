import {
  getCompilerRuntime,
  type CompilerRuntime,
  type FormatOption,
  type FormatParser,
} from './runtime/adapter.js'

export type { CodeFormatter, FormatOption, FormatParser } from './runtime/adapter.js'

export async function formatCode(
  code: string,
  parser: FormatParser,
  runtime?: CompilerRuntime,
): Promise<string> {
  return (runtime ?? getCompilerRuntime()).formatCode(code, parser)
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
