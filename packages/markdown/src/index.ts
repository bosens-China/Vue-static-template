import type { ContentExtension } from 'vite-plugin-vue-static'
import { runWithMarkdownContext, setActiveMarkdownContext } from './content.js'
import { parseMarkdownFrontmatter } from './frontmatter.js'
import { renderMarkdownBody } from './render.js'
import { rewriteMarkdownHtmlAndExcerpt } from './rewrite.js'
import type { MarkdownExtensionOptions } from './types.js'

export { getPages } from './content.js'
export { parseMarkdownFrontmatter } from './frontmatter.js'
export { renderMarkdownBody, sanitizeRawHtml, slugifyHeading } from './render.js'
export type {
  GetPagesOptions,
  MarkdownExtensionOptions,
  MarkdownHighlightFn,
  MarkdownHtmlPolicy,
  MarkdownPageEntry,
  ParsedFrontmatterResult,
} from './types.js'

export function markdown(options: MarkdownExtensionOptions = {}): ContentExtension {
  const extensions = options.extensions ?? ['.md']
  const enableFrontmatter = options.frontmatter ?? true
  const optionMeta = {
    extensions,
    frontmatter: enableFrontmatter,
    ...(options.gfm !== undefined ? { gfm: options.gfm } : {}),
    ...(options.headingIds !== undefined ? { headingIds: options.headingIds } : {}),
    ...(options.html !== undefined ? { html: options.html } : {}),
  }

  return {
    name: '@vue-static-template/markdown',
    extensions,
    configure(ctx) {
      setActiveMarkdownContext({ ...ctx, ...optionMeta })
    },
    runWithContext(ctx, fn) {
      return runWithMarkdownContext({ ...ctx, ...optionMeta }, fn)
    },
    inspectPage({ filePath, source }) {
      const parsed = parseMarkdownFrontmatter(source, filePath, enableFrontmatter)
      return {
        layout: parsed.layout,
        meta: parsed.meta,
        frontmatter: parsed.frontmatter,
      }
    },
    async transformPage(ctx) {
      return runWithMarkdownContext(
        {
          root: ctx.root,
          pagesDir: ctx.pagesRoot,
          cleanUrls: ctx.cleanUrls,
          explicitBase: ctx.explicitBase,
          ...optionMeta,
        },
        async () => {
          const parsed = parseMarkdownFrontmatter(ctx.source, ctx.filePath, enableFrontmatter)
          const rendered = await renderMarkdownBody(parsed.body, options)
          const rewritten = rewriteMarkdownHtmlAndExcerpt({
            html: rendered.html,
            frontmatter: parsed.frontmatter,
            ctx,
            handledExts: extensions,
          })
          const meta =
            parsed.meta?.title || !rendered.firstH1Title
              ? parsed.meta
              : { ...parsed.meta, title: rendered.firstH1Title }
          return {
            html: rewritten.html,
            meta,
            frontmatter: parsed.frontmatter,
            layout: parsed.layout,
            headings: rendered.headings,
            excerpt: rewritten.excerpt,
            usedFiles: rewritten.usedFiles,
          }
        },
      )
    },
  }
}
