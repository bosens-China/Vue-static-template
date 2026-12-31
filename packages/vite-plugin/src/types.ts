import type {
  CompileDiagnostic,
  CompilePageResult,
  ContentHeading,
  DiagnosticCatalogCode,
  DiagnosticSeverity,
  FormatOption,
  PageMeta,
  StaticDataResolver,
} from '@vue-static-template/core'

export type KnownDiagnosticCode = DiagnosticCatalogCode | 'COMPILE_ERROR'

export type DiagnosticRuleCode = KnownDiagnosticCode | (string & {})

export interface VueStaticDiagnosticsOptions {
  /** Override severity (`'error' | 'warn' | 'off'`) for policy and audit diagnostic codes. */
  rules?: Partial<Record<DiagnosticRuleCode, DiagnosticSeverity>>
}

export interface VueStaticMetaDefaults {
  /** Default `<html lang>` when a page does not specify `definePageMeta({ lang })`. */
  lang?: string
  /** Title template applied to non-empty page titles (e.g. `'%s - My Blog'` or `(title) => ...`). */
  titleTemplate?: string | ((title: string) => string)
}

export type { ContentHeading }

export interface VueStaticI18nOptions {
  defaultLocale: string
  /** Recommended lowercase URL codes (e.g. `['zh', 'en']`), case-sensitive. */
  locales: readonly string[]
  /** Default `false`: `defaultLocale` has no prefix (`'/'`), others are prefixed (`'/en/'`); `true` prefixes all locales. */
  prefixDefaultLocale?: boolean
  /** Optional BCP-47 `<html lang>` and `hreflang` map (e.g. `{ zh: 'zh-CN', en: 'en-US' }`). */
  htmlLangs?: Partial<Record<string, string>>
  /** Auto-inject `<link rel="alternate" hreflang>` and `x-default` when `site` is configured. Defaults to `true`. */
  hreflang?: boolean
}

export interface ContentExtensionI18nConfig {
  defaultLocale: string
  locales: readonly string[]
  prefixDefaultLocale: boolean
}

export interface ContentExtensionConfigContext {
  root: string
  pagesDir: string
  cleanUrls: boolean
  explicitBase: string | null
  i18n?: ContentExtensionI18nConfig
}

export interface ContentPageInspection {
  layout?: boolean
  meta?: PageMeta
  frontmatter?: Record<string, unknown>
  warnings?: CompileDiagnostic[]
}

export interface ContentTransformContext {
  filePath: string
  source: string
  root: string
  pagesRoot: string
  routePath: string
  htmlFileName: string
  rootPrefix: string
  cleanUrls: boolean
  explicitBase: string | null
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
  resolvePublicAsset?: StaticDataResolver['resolvePublicAsset']
  resolveImageDimensions?: StaticDataResolver['resolveImageDimensions']
}

export interface ContentTransformResult {
  html: string
  /** Optional virtual SFC source compiled via `compilePage({ inlineSource })` instead of injecting `rawHtml`. */
  sfc?: string
  meta?: PageMeta
  frontmatter?: Record<string, unknown>
  layout?: boolean
  headings?: readonly ContentHeading[]
  excerpt?: string
  usedFiles?: string[]
  warnings?: CompileDiagnostic[]
}

export interface ContentExtension {
  name: string
  extensions: readonly string[]
  /** Optional diagnostic rule codes emitted by this extension so `diagnostics.rules` recognizes them. */
  diagnosticCodes?: readonly string[]
  configure?(ctx: ContentExtensionConfigContext): void
  runWithContext?<T>(ctx: ContentExtensionConfigContext, fn: () => T): T
  inspectPage?(ctx: {
    filePath: string
    source: string
    root: string
    pagesRoot: string
  }): ContentPageInspection
  transformPage(
    ctx: ContentTransformContext,
  ): Promise<ContentTransformResult> | ContentTransformResult
  /** Optional directories (absolute or root-relative) written by this extension that watchers should ignore. */
  getCacheDirs?(root: string): readonly string[]
}

export type StaticFileValue =
  | string
  | Uint8Array
  | {
      /** UTF-8 string or raw binary bytes to emit/serve. */
      content: string | Uint8Array
      /** Optional explicit HTTP Content-Type header for Vite dev server. */
      contentType?: string
    }

export type StaticFilesMap = Record<string, StaticFileValue>

export type AssetHashStrategy = 'external' | 'all' | 'none'

export type BundleStrategy = 'auto' | 'readable' | 'compact'

export interface StaticFileEntry {
  /** Output file path relative to dist/ (e.g. 'rss.xml', 'assets/search-index.json'). */
  fileName: string
  /** UTF-8 string or raw binary bytes to emit/serve. */
  content: string | Uint8Array
  /** Optional explicit HTTP Content-Type header for Vite dev server. */
  contentType?: string
}

export interface VueStaticPluginOptions {
  /** Directory containing page .vue files and optional .ts static endpoints. Defaults to 'src/pages'. */
  pagesDir?: string
  /** Format emitted HTML, business JS, and CSS when minification is disabled (`true` for built-in lightweight formatter, `false` to disable, or a custom formatter callback). Defaults to `true`. Applies when `minifyHtml: false`, `build: { minify: false }`, or `build: { cssMinify: false }`. */
  format?: FormatOption
  /** Asset filename hashing strategy: `'all'` (default: hash all generated CSS, JS, and media assets), `'external'` (hash shared `common`/`style` CSS, global CSS, vendor JS, and media while keeping page CSS and business JS readable), or `'none'` (no content hashes on generated assets). */
  hash?: AssetHashStrategy
  /**
   * Client JS chunking strategy during `vite build`:
   * - `'auto'` (default): resolves to `'compact'` when Vite `build.minify` is enabled (the default), and `'readable'` when `build: { minify: false }`.
   * - `'readable'`: preserves 1-to-1 readable component/composable/util chunks (`assets/js/components/*`, `assets/js/composables/*`, `assets/js/utils/*`).
   * - `'compact'`: lets Rolldown consolidate sub-KB single-page component/composable glue into page entries and coalesce multi-page shared modules into `assets/js/chunks/*` while preserving 0 B JS static pages and shared `reactivity`/`dom` vendor chunks.
   */
  bundleStrategy?: BundleStrategy
  /**
   * Minify emitted HTML during `vite build` with the built-in zero-dependency safe HTML minifier
   * (preserves `<pre>`, `<code>`, `<textarea>`, `<script>`, `<style>`, SVG text, attribute values, and inline spacing).
   * Dev server output remains unminified. Defaults to `true`; set `false` to emit formatted readable HTML.
   */
  minifyHtml?: boolean
  /** Progressive multi-page transitions (`@view-transition`) and Speculation Rules. Defaults to auto-enabled when the site has more than 1 page. */
  navigation?: boolean
  /** Emit non-index/non-404 routes as `<route>/index.html` instead of `<route>.html`. Defaults to `false`. */
  cleanUrls?: boolean
  /** Generate virtual static files (`{ [outputPath]: content }`) emitted in build and served in dev. */
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  /** Public site origin (e.g. `'https://example.com'`) used to compute `usePage().url`. */
  site?: string
  /** Multi-locale static routing configuration. Unset disables i18n routing completely. */
  i18n?: VueStaticI18nOptions
  /** Site-wide SEO defaults applied when a page omits `lang` or sets `title`. */
  metaDefaults?: VueStaticMetaDefaults
  /** Automatically write `<root>/.vue-static/routes.d.ts` for type-safe `href()`. Defaults to `true`. */
  writeRoutesDts?: boolean
  /** Official or custom content page extensions (e.g. `@vue-static-template/markdown`). */
  extensions?: readonly ContentExtension[]
  /** Throw `VueStaticCompileError` (`MISSING_REQUIRED_PROP`) when an entry/batch page is missing required props. Defaults to `false` (emit warning). */
  strictProps?: boolean
  /** Enforce zero page-emitted client JS (compiled scripts or executable page HTML `<script>` tags, excluding shell scripts authored in `index.html`) on all pages (`true`) or matching glob/path patterns (e.g. `['minimal-*.html', 'email/**']`), failing with `[STRICT_STATIC_VIOLATION]`. */
  strictStatic?: boolean | readonly string[]
  /** Log a per-page client-JS and shared-reactivity runtime attribution summary during `vite build`. Defaults to `false`. */
  reportStatic?: boolean
  /** Configure severities for policy and audit diagnostics (e.g. `MISSING_REQUIRED_PROP`, `STRICT_STATIC_VIOLATION`, `LARGE_INLINE_DATA`, `LARGE_PAGE_SCRIPT`, `BROKEN_STATIC_LINK`, `LARGE_IMAGE_ASSET`). */
  diagnostics?: VueStaticDiagnosticsOptions
  /** Auto-inject integer `width` and `height` onto static local `<img>` tags (`.vue` and Markdown) when omitted. Defaults to `false`. */
  imageDimensions?: boolean
  /** Byte threshold above which static images (png/jpg/gif/bmp/webp/avif/svg/ico) trigger `[LARGE_IMAGE_ASSET]`. Defaults to `500 * 1024` (500 KB). */
  largeImageThreshold?: number
  /** Byte threshold above which a page's entry script, local `utils/` / `composables/` closure, or any single component script triggers `[LARGE_PAGE_SCRIPT]`. Defaults to `48 * 1024` (48 KB). */
  largePageScriptThreshold?: number
  /** Serve the compilation and erasure inspector at `/__vue-static/` (plus `/__vue-static/api/inspect.json`) in `vite dev`. Defaults to `true`; never injected into `vite build`. */
  devtools?: boolean
  /** Callback invoked whenever a structured compile or build diagnostic is emitted. */
  onDiagnostic?: (diagnostic: CompileDiagnostic) => void
  /** Print a per-phase timing breakdown at the end of `vite build`. Also enabled by `VUE_STATIC_TIMINGS=1`. Defaults to `false`. */
  timings?: boolean
}

export interface PhaseTiming {
  /** Phase name, e.g. `scanPages`, `compileRoutes`, `bundleCss`. */
  phase: string
  durationMs: number
  /** Items processed in the phase (routes, chunks, pages, ...). */
  count?: number
  detail?: string
}

export interface BuildTimingsSummary {
  phases: PhaseTiming[]
  /** Sum of all measured phase durations. */
  totalMs: number
}

export interface CheckSiteOptions {
  root?: string
  configFile?: string | false
  full?: boolean
  pluginOptions?: VueStaticPluginOptions
  /** Collect per-phase timings into `CheckSiteResult.timings`. */
  timings?: boolean
}

export interface CheckSiteResult {
  ok: boolean
  mode: 'fast' | 'full'
  filesChecked: number
  routesChecked: number
  errorCount: number
  warningCount: number
  durationMs: number
  diagnostics: CompileDiagnostic[]
  /** Present only when `CheckSiteOptions.timings` is set. */
  timings?: BuildTimingsSummary
}

export interface DynamicPagePathEntry {
  params: Record<string, string>
  props?: Record<string, unknown>
  meta?: PageMeta
}

export interface PageRoute {
  entryFile: string
  htmlFileName: string
  pagePrefix: string
  routePath: string
  routePattern?: string
  /** Logical resolved route path without leading locale prefix (e.g. `'/'`, `'/docs/intro'`). */
  logicalRoutePath?: string
  /** Active locale for this route when `i18n` is enabled. */
  locale?: string
  /** True when the page opted out of locale fan-out via `definePageMeta({ locales: false })`. */
  unlocalized?: boolean
  params?: Record<string, string>
  layouts: string[]
  /** Layouts available to a content page, kept so removing `layout: false` can restore them. */
  inheritedLayouts?: string[]
  props?: Record<string, unknown>
  meta?: PageMeta
  frontmatter?: Record<string, unknown>
  pathsFile?: string
  styleFileName?: string
  batchSlug?: string
}

export interface VendorBindings {
  pkgName: string
  fileName: string
  hasDefault: boolean
}

export interface UnoGenerateResult {
  css: string
  matched: Set<string>
}

export interface UnoGeneratorLike {
  generate(
    input: string | Set<string>,
    options?: { preflights?: boolean; safelist?: boolean; minify?: boolean },
  ): Promise<UnoGenerateResult>
  applyExtractors?(code: string, id?: string, set?: Set<string>): Promise<Set<string>>
}

export interface UnoContextLike {
  ready: Promise<unknown>
  uno: UnoGeneratorLike
  tokens: Set<string>
  extract(code: string, id?: string): Promise<void>
  flushTasks(): Promise<void>
}

export interface UnoPluginApiLike {
  getContext(): UnoContextLike
}

export interface CachedPageCompilation {
  route: PageRoute
  result: CompilePageResult
}
