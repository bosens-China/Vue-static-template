import type { CompilePageResult, FormatOption, PageMeta } from '@vue-static-template/core'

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
  /** Format emitted HTML and business JS with the built-in lightweight formatter (`true`), disable (`false`), or pass a custom formatter callback. Defaults to `true`. Note: production CSS is minified by Vite 8 Lightning CSS by default (`build.cssMinify: true`); set `build: { cssMinify: false }` to format emitted CSS with `format`. */
  format?: FormatOption
  /** Asset filename hashing strategy: `'external'` (default: hash shared `common`/`style` CSS, global CSS, vendor JS, and media while keeping page CSS and business JS clean), `'all'` (also hash page CSS and business JS), or `'none'`. */
  hash?: AssetHashStrategy
  /** Progressive multi-page transitions (`@view-transition`) and Speculation Rules. Defaults to auto-enabled when the site has more than 1 page. */
  navigation?: boolean
  /** Emit non-index/non-404 routes as `<route>/index.html` instead of `<route>.html`. Defaults to `false`. */
  cleanUrls?: boolean
  /** Generate virtual static files (`{ [outputPath]: content }`) emitted in build and served in dev. */
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  /** Throw `VueStaticCompileError` (`MISSING_REQUIRED_PROP`) when an entry/batch page is missing required props. Defaults to `false` (emit warning). */
  strictProps?: boolean
  /** Enforce zero client-side `<script>` output on all pages (`true`) or pages matching glob/path patterns (e.g. `['minimal-*.html', 'email/**']`), failing the build with `[STRICT_STATIC_VIOLATION]`. */
  strictStatic?: boolean | readonly string[]
  /** Log a per-page client-JS and shared-reactivity runtime attribution summary during `vite build`. Defaults to `false`. */
  reportStatic?: boolean
}

export type VueStaticOptions = VueStaticPluginOptions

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
  layouts: string[]
  props?: Record<string, unknown>
  meta?: PageMeta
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
