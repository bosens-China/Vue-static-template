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
  type CompilePageCache,
  type StaticAssetResolveMode,
  type StaticAssetResolveOptions,
  type StaticDataResolver,
  type CompiledComponent,
  type CompiledAsset,
  type CompiledLocalModule,
  type ComponentIdentity,
  type ComponentIdentityRegistry,
  type ComponentIdentityRegistryOptions,
  type CompilePageOptions,
  type CompilePageResult,
  type CompileSfcOptions,
  type PageMeta,
} from './types.js'

export {
  classifyViteImportQuery,
  encodeDataUri,
  isStaticAssetPath,
  parseImportSpecifier,
} from './compiler/assets/index.js'
export { createCompilePageCache, createComponentIdentityRegistry } from './compiler/context.js'
export {
  analyzeEntryRequiredProps,
  findMissingRequiredProps,
  validateEntryRequiredProps,
  type RequiredPropsInfo,
  type ValidateEntryRequiredPropsOptions,
} from './sfc/type-resolve/index.js'

export {
  extractOxcModuleMetadata,
  type CodeFormatter,
  type CompilerRuntime,
  type FormatOption,
  type FormatParser,
  type JsExpressionParseResult,
  type ModuleMetadataResult,
  type OxcModuleRecord,
  type ScannedStaticImport,
  type ScriptParseResult,
  type ScriptSyntaxError,
  type StaticModuleSource,
} from './runtime/adapter.js'

export { scanModuleMetadata } from './utils/eval/ast-cache.js'

export {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  computed,
  definePageMeta,
  effect,
  findCompileOnlyMacroImports,
  isRef,
  ref,
  toValue,
  unref,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
  type ComputedRef,
  type MaybeRef,
  type MaybeRefOrGetter,
  type OnCleanup,
  type Ref,
  type TemplateRef,
  type WatchCallback,
  type WatchOptions,
  type WatchSource,
  type WatchStopHandle,
} from './macros.js'

export { nodeRuntime } from './runtime/node.js'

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

export function formatCode(
  code: string,
  parser: FormatParser,
  format?: FormatOption,
): Promise<string> {
  return applyFormatOption(code, parser, format ?? true, nodeRuntime)
}
