import type { HrefStaticRoutePattern, PageMeta } from '@vue-static-template/core'
import type { ContentHeading } from 'vite-plugin-vue-static'

export type MarkdownHtmlPolicy = 'sanitize' | 'escape' | 'allow' | boolean

export type MarkdownHighlightFn = (code: string, lang: string) => string | Promise<string>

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
  /** File extensions handled by this extension. Defaults to `['.md']`. */
  extensions?: readonly string[]
}

export interface ParsedFrontmatterResult {
  body: string
  bodyLineOffset: number
  frontmatter: Record<string, unknown>
  meta?: PageMeta
  layout?: boolean
}

export interface MarkdownPageEntry<Frontmatter extends object = Record<string, unknown>> {
  path: string
  route: HrefStaticRoutePattern
  slug: string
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
}
