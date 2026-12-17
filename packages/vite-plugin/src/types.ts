import type { CompilePageResult, PageMeta } from '@vue-static-template/core'

export interface StaticFileEntry {
  /** Output file path relative to dist/ (e.g. 'rss.xml', 'assets/search-index.json'). */
  fileName: string
  /** UTF-8 string or raw binary bytes to emit/serve. */
  content: string | Uint8Array
  /** Optional explicit HTTP Content-Type header for Vite dev server. */
  contentType?: string
}

export interface VueStaticPluginOptions {
  /** Directory containing page .vue files (relative to Vite root or absolute). Defaults to 'src/pages'. */
  pagesDir?: string
  /** Initial static props passed to every page component. */
  props?: Record<string, unknown>
  /** Whether to format emitted HTML, CSS, and JS output with Prettier. Defaults to true. */
  format?: boolean
  /** Output JavaScript build/transform target (e.g. 'es2023'). Defaults to 'es2023'. */
  target?: string
  /** Progressive multi-page navigation transitions. Defaults to 'css' (auto-enabled only for multi-page + layout sites). */
  navigation?: 'css' | false
  /** When true, emit non-index/non-404 routes as <route>/index.html instead of <route>.html (trailing-slash clean URLs). Defaults to false. */
  cleanUrls?: boolean
  /** Generate additional non-page static files (e.g. rss.xml, search-index.json) emitted in build and served in dev. */
  staticFiles?: () => Promise<StaticFileEntry[]> | StaticFileEntry[]
  /** UnoCSS output strategy: 'split' (default) puts preflights + shared utilities (>=2 pages) in uno.css and page-exclusive utilities in assets/css/pages/<page>.css; 'shared' puts all utilities in uno.css. */
  unoStrategy?: 'split' | 'shared'
}

export interface DynamicPagePathEntry {
  params: Record<string, string>
  props?: Record<string, unknown>
  meta?: PageMeta
}

export interface PageRoute {
  /** Absolute path to the page .vue file. */
  entryFile: string
  /** Relative output HTML path using POSIX separators (e.g. 'index.html', 'docs/syntax.html', '404.html'). */
  htmlFileName: string
  /** Output asset stem without extension (e.g. 'index', 'docs/syntax', '404'). */
  pagePrefix: string
  /** Normalized route path (e.g. '/', '/docs/syntax', '/404'). */
  routePath: string
  /** Ancestor layout.vue absolute paths ordered outermost -> innermost. */
  layouts: string[]
  /** Static per-page props supplied by a companion .paths file. */
  props?: Record<string, unknown>
  /** Per-page head metadata override supplied by a companion .paths file. */
  meta?: PageMeta
  /** Companion .paths.{ts,js,json} absolute file path for batch routes (used for HMR tracking). */
  pathsFile?: string
  /** Optional shared CSS filename for batch [param].vue templates (e.g. 'assets/css/components/docs-slug.css'). */
  styleFileName?: string
  /** Shared kebab slug for batch [param].vue templates (e.g. 'docs-slug'), used to deduplicate identical entry JS. */
  batchSlug?: string
}

export interface VendorBindings {
  pkgName: string
  fileName: string
  named: Set<string>
  hasDefault: boolean
  hasNamespace: boolean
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
