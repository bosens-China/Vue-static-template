import { getCompilerRuntime, type CompilerRuntime, type FormatParser } from './runtime/adapter.js'

export type { FormatParser } from './runtime/adapter.js'

export async function formatCode(
  code: string,
  parser: FormatParser,
  runtime?: CompilerRuntime,
): Promise<string> {
  return (runtime ?? getCompilerRuntime()).formatCode(code, parser)
}
