export {
  VueStaticCompileError,
  computed,
  definePageMeta,
  ref,
  useId,
  useTemplateRef,
  type CodeFormatter,
  type CompiledAsset,
  type ComputedRef,
  type FormatOption,
  type FormatParser,
  type PageMeta,
  type Ref,
  type StaticDataResolver,
  type TemplateRef,
} from '@vue-static-template/core'

export { compileFile, compileSource, createCompiler } from './compile.js'
export { injectHtmlShell } from './html-shell.js'
export { createNodeResolver } from './resolver.js'
export type {
  CreateCompilerOptions,
  HtmlInjectionItem,
  HtmlShellInjectOptions,
  HtmlSlotInjection,
  HtmlTagDescriptor,
  NodeCompileOptions,
  NodeCompileResult,
  NodeCompileSourceOptions,
  NodeCompiler,
  NodeResolverOptions,
} from './types.js'
