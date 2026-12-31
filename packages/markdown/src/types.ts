import type { HrefStaticRoutePattern, PageMeta, RegisteredLocale } from '@vue-static-template/core'
import type { ContentHeading } from 'vite-plugin-vue-static'

export type MarkdownHtmlPolicy = 'sanitize' | 'escape' | 'allow' | boolean

export type MarkdownHighlightFn = (code: string, lang: string) => string | Promise<string>

export type MarkdownComponentKey = 'code' | 'blockquote' | 'table' | 'img' | 'a'

export type MarkdownComponentMapping<Ctx> =
  | string
  | {
      component: string
      props?: (ctx: Ctx) => Record<string, unknown>
    }

export interface MarkdownCodeComponentContext {
  code: string
  lang: string
  meta: string
  title?: string
  attrs: Record<string, string | boolean>
  highlightedHtml?: string
}

export interface MarkdownBlockquoteComponentContext {
  html: string
  text: string
}

export interface MarkdownTableComponentContext {
  html: string
}

export interface MarkdownImgComponentContext {
  src: string
  alt: string
  title?: string
}

export interface MarkdownLinkComponentContext {
  href: string
  title?: string
  text: string
  isExternal: boolean
}

export interface MarkdownContainerContext {
  name: string
  title?: string
  params: string
  attrs: Record<string, string | boolean>
  body: string
}

export type MarkdownContainerMapping =
  | string
  | {
      component: string
      props?: (ctx: MarkdownContainerContext) => Record<string, unknown>
    }

export type MarkdownComponentsOption = Partial<{
  code: MarkdownComponentMapping<MarkdownCodeComponentContext>
  blockquote: MarkdownComponentMapping<MarkdownBlockquoteComponentContext>
  table: MarkdownComponentMapping<MarkdownTableComponentContext>
  img: MarkdownComponentMapping<MarkdownImgComponentContext>
  a: MarkdownComponentMapping<MarkdownLinkComponentContext>
}>

/** Where the frontmatter being validated came from. */
export interface MarkdownFrontmatterContext {
  /** Absolute path of the `.md` file. */
  filePath: string
  /** Logical route pattern (e.g. `/blog/hello`, `/blog/` for `blog/index.md`). */
  route: string
  /** File name without extension (e.g. `hello`, `index`). */
  slug: string
}

/**
 * Schema-agnostic frontmatter validator. Works with any library (Zod `schema.parse`, Valibot `parse`)
 * or a plain function. Throw to reject; return the (optionally normalized) data to accept.
 */
export type MarkdownFrontmatterValidator = (
  data: Record<string, unknown>,
  context: MarkdownFrontmatterContext,
) => Record<string, unknown> | Promise<Record<string, unknown>>

export interface MarkdownExtensionOptions {
  /** Enable YAML frontmatter extraction. Defaults to `true`. */
  frontmatter?: boolean
  /** Enable GitHub Flavored Markdown. Defaults to `true`. */
  gfm?: boolean
  /** Emit deterministic heading `id` attributes and extract `headings`. Defaults to `true`. */
  headingIds?: boolean
  /** Raw HTML policy: `'sanitize'` (default), `'escape'`/`false`, or `'allow'`/`true`. */
  html?: MarkdownHtmlPolicy
  /** Optional sync or async code highlighter callback returning HTML. Defaults to `false`. */
  highlight?: false | MarkdownHighlightFn
  /** Map Markdown elements (`code`, `blockquote`, `table`, `img`, `a`) to Vue SFC components. */
  components?: MarkdownComponentsOption
  /** Map custom `:::name ... :::` containers to Vue SFC components. */
  containers?: Record<string, MarkdownContainerMapping>
  /** File extensions handled by this extension. Defaults to `['.md']`. */
  extensions?: readonly string[]
  /** Validate / normalize frontmatter for page rendering and `getPages()`. A thrown error becomes an `INVALID_FRONTMATTER` diagnostic. */
  validateFrontmatter?: MarkdownFrontmatterValidator
  /**
   * Opt-in persistent render cache shared across builds. `true` stores entries in
   * `<root>/node_modules/.cache/vue-static/markdown`; a string is a custom directory (resolved against
   * the project root). Entries are validated by content, render options and package versions, and an
   * unreadable, corrupted or unwritable cache silently falls back to rendering. Defaults to `false`.
   */
  cache?: boolean | string
}

export interface ParsedFrontmatterResult {
  body: string
  bodyLineOffset: number
  frontmatter: Record<string, unknown>
  meta?: PageMeta
  layout?: boolean
}

export interface MarkdownI18nConfig {
  defaultLocale: string
  locales: readonly string[]
  prefixDefaultLocale: boolean
}

export interface MarkdownPageEntry<Frontmatter extends object = Record<string, unknown>> {
  path: string
  route: HrefStaticRoutePattern
  slug: string
  /** Active locale for this entry when site-level `i18n` is configured. */
  locale?: RegisteredLocale
  frontmatter: Frontmatter
  excerpt: string
  headings: ContentHeading[]
}

export interface GetPagesOptions {
  root?: string
  pagesDir?: string
  cleanUrls?: boolean
  base?: string | null
  frontmatter?: boolean
  gfm?: boolean
  headingIds?: boolean
  /** Overrides the active site `i18n` configuration for this query. */
  i18n?: MarkdownI18nConfig
  /** Overrides the validator configured on `markdown({ validateFrontmatter })` for this query. */
  validateFrontmatter?: MarkdownFrontmatterValidator
}
