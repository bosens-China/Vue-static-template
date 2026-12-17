import {
  compilePage as compilePageCore,
  compileSfc as compileSfcCore,
} from './compiler/compile-page.js'
import { formatCode as formatCodeCore } from './format.js'
import { setDefaultCompilerRuntime, type FormatParser } from './runtime/adapter.js'
import { nodeRuntime } from './runtime/node.js'
import type {
  CompilePageOptions,
  CompilePageResult,
  CompileSfcOptions,
  CompiledComponent,
} from './types.js'

setDefaultCompilerRuntime(nodeRuntime)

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
  type CompilerRuntime,
  type FormatParser,
  type JsExpressionParseResult,
  type ScriptParseResult,
} from './runtime/adapter.js'

export { nodeRuntime } from './runtime/node.js'
export {
  createNodeResolver,
  renderHtmlDocument,
  type NodeResolverOptions,
  type RenderHtmlDocumentOptions,
  type RenderHtmlDocumentResult,
} from './node-render.js'

export function compilePage(options: CompilePageOptions): Promise<CompilePageResult> {
  return compilePageCore({ ...options, runtime: options.runtime ?? nodeRuntime })
}

export function compileSfc(
  source: string,
  filePath: string,
  options: CompileSfcOptions = {},
): Promise<CompiledComponent> {
  return compileSfcCore(source, filePath, { ...options, runtime: options.runtime ?? nodeRuntime })
}

export function formatCode(code: string, parser: FormatParser): Promise<string> {
  return formatCodeCore(code, parser, nodeRuntime)
}
