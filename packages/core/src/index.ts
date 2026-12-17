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

export { compilePage, compileSfc } from './compiler/compile-page.js'
export { formatCode, type FormatParser } from './format.js'
