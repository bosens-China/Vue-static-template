import {
  compilePage as compilePageCore,
  compileSfc as compileSfcCore,
} from './compiler/compile-page.js'
import { applyFormatOption, minifyHtml } from './format.js'
import { parseSfc } from './sfc/parse.js'
import { validateScript } from './sfc/validate-script.js'
import { validateTemplate } from './sfc/validate-template.js'
import {
  setDefaultCompilerRuntime,
  withCompilerRuntime,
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
  type CompilePageCache,
  type DiagnosticLocation,
  type DiagnosticSeverity,
  type OwnerStackFrame,
  type ImageDimensions,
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
  type ContentHeading,
  type HasRegisteredLocales,
  type PageContext,
  type PageHeading,
  type PageI18nConfig,
  type PageMeta,
  type RegisteredLocale,
  type VueStaticRouteRegistry,
} from './types.js'

export {
  classifyViteImportQuery,
  encodeDataUri,
  isStaticAssetPath,
  parseImportSpecifier,
} from './compiler/assets/index.js'
import {
  checkSfc as checkSfcCore,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  generateCodeFrame,
  type CheckSfcOptions,
  type CheckSfcResult,
} from './diagnostics/index.js'
import {
  buildReactivityReport,
  inspectSfcReactivity as inspectSfcReactivityCore,
  type ErasedReactiveBinding,
  type InspectSfcReactivityOptions,
  type ReactivityMode,
  type ReactivityReason,
  type ReactivityReport,
} from './diagnostics/reactivity-report.js'
export {
  buildReactivityReport,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  generateCodeFrame,
  type CheckSfcOptions,
  type CheckSfcResult,
  type ErasedReactiveBinding,
  type InspectSfcReactivityOptions,
  type ReactivityMode,
  type ReactivityReason,
  type ReactivityReport,
}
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
  buildBrowserHrefHelperCode,
  resolveLocaleHref,
  resolvePageHref,
  type HrefResolveOptions,
} from './compiler/routing/index.js'
import {
  inspectPageMetaLocales as inspectPageMetaLocalesCore,
  type PageMetaLocalesInspection,
} from './sfc/page-meta/index.js'
export type { PageMetaLocalesInspection }
export {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  computed,
  defineAsyncComponent,
  definePageMeta,
  effect,
  findCompileOnlyMacroImports,
  href,
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
  isRef,
  nextTick,
  onWatcherCleanup,
  ref,
  shallowRef,
  toValue,
  unref,
  useId,
  useModel,
  usePage,
  useTemplateRef,
  watch,
  watchEffect,
  type AsyncComponentLoader,
  type AsyncComponentOptions,
  type ComputedRef,
  type HrefFunction,
  type HrefParamsTuple,
  type HrefRoutePattern,
  type HrefStaticRoutePattern,
  type HydrateInteraction,
  type HydrateVisibleOptions,
  type HydrationStrategy,
  type MaybeRef,
  type MaybeRefOrGetter,
  type OnCleanup,
  type Ref,
  type ShallowRef,
  type TemplateRef,
  type WatchCallback,
  type WatchEffectOptions,
  type WatchFlush,
  type WatchOptions,
  type WatchSource,
  type WatchStopHandle,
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

export function checkSfc(source: string, options: CheckSfcOptions = {}): CheckSfcResult {
  return checkSfcCore(source, { ...options, runtime: options.runtime ?? browserRuntime })
}

export function inspectPageMetaLocales(
  source: string,
  filePath: string,
  runtime = browserRuntime,
): PageMetaLocalesInspection {
  return inspectPageMetaLocalesCore(source, filePath, runtime)
}

export function inspectSfcReactivity(
  source: string,
  options: InspectSfcReactivityOptions = {},
): ReactivityReport {
  return inspectSfcReactivityCore(source, {
    ...options,
    runtime: options.runtime ?? browserRuntime,
  })
}

export function validateSfc(source: string, filePath: string): void {
  withCompilerRuntime(browserRuntime, () => {
    const sfc = parseSfc(source, filePath)
    validateScript(sfc)
    validateTemplate(sfc)
  })
}

export { minifyHtml }

export function formatCode(
  code: string,
  parser: FormatParser,
  format?: FormatOption,
): Promise<string> {
  return applyFormatOption(code, parser, format ?? true, browserRuntime)
}
