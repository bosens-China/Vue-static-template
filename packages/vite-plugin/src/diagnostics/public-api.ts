/** Public API barrel: core macros, diagnostics helpers, `checkSite`, `definePaths` and plugin option types. */
export {
  VueStaticCompileError,
  checkSfc,
  defineAsyncComponent,
  definePageMeta,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  generateCodeFrame,
  href,
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
  inspectSfcReactivity,
  resolvePageHref,
  useId,
  usePage,
  useTemplateRef,
  type AsyncComponentLoader,
  type AsyncComponentOptions,
  type CheckSfcOptions,
  type CheckSfcResult,
  type CodeFormatter,
  type CompileDiagnostic,
  type DiagnosticLocation,
  type DiagnosticSeverity,
  type ErasedReactiveBinding,
  type FormatOption,
  type FormatParser,
  type HrefParamsTuple,
  type HrefResolveOptions,
  type HrefRoutePattern,
  type HrefStaticRoutePattern,
  type HydrateInteraction,
  type HydrateVisibleOptions,
  type HydrationStrategy,
  type InspectSfcReactivityOptions,
  type PageContext,
  type PageHeading,
  type PageMeta,
  type ReactivityMode,
  type ReactivityReport,
  type VueStaticRouteRegistry,
} from '@vue-static-template/core'
import { checkSite as checkSiteImpl } from '../cli/check.js'
import { typecheckSite as typecheckSiteImpl } from '../cli/typecheck.js'

/**
 * Programmatically runs SFC static checks across a Vue Static Template project.
 * Also available via the dedicated `vite-plugin-vue-static/tools` sub-entry.
 */
export const checkSite: typeof checkSiteImpl = checkSiteImpl
export type { CheckSiteOptions, CheckSiteResult } from '../cli/check.js'

/**
 * Programmatically runs shadow-file typechecking for a Vue Static Template project.
 *
 * @deprecated Prefer native tsc with TypeScript 7.1 Content Mapper ("contentMappers": [{ "package": "vite-plugin-vue-static" }]).
 */
export const typecheckSite: typeof typecheckSiteImpl = typecheckSiteImpl
export type { TypecheckSiteOptions, TypecheckSiteResult } from '../cli/typecheck.js'
export {
  definePaths,
  type PagePathsLoader,
  type TypedDynamicPagePathEntry,
} from '../routing/define-paths.js'
export type {
  AssetHashStrategy,
  ContentExtension,
  ContentExtensionConfigContext,
  ContentHeading,
  ContentPageInspection,
  ContentTransformContext,
  ContentTransformResult,
  DynamicPagePathEntry,
  StaticFileEntry,
  StaticFilesMap,
  StaticFileValue,
  VueStaticDiagnosticsOptions,
  VueStaticMetaDefaults,
  VueStaticOptions,
  VueStaticPluginOptions,
} from '../types.js'
