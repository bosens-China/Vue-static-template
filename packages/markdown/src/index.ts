import type { ContentExtension } from 'vite-plugin-vue-static'
import {
  getCachedComponentsRender,
  getCachedFrontmatter,
  getCachedRenderedBody,
  getValidatedFrontmatter,
  resolveDiskCacheDir,
} from './cache/index.js'
import {
  hasComponentOrContainerMapping,
  renderMarkdownWithComponents,
} from './components/render-sfc.js'
import { deriveMarkdownRoute, runWithMarkdownContext, setActiveMarkdownContext } from './content.js'
import { isAsyncValidation } from './frontmatter.js'
import { rewriteMarkdownHtmlAndExcerpt } from './rewrite.js'
import type { MarkdownExtensionOptions } from './types.js'

export { getPages } from './content.js'
/** @internal */
export { parseContainerBlocks } from './components/meta.js'
/** @internal */
export { parseContainerHeader } from './components/meta.js'
/** @internal */
export { parseFenceMeta } from './components/meta.js'
/** @internal */
export { stampVPreOnProseHtml } from './components/prose.js'
/** @internal */
export { parseMarkdownFrontmatter } from './frontmatter.js'
/** @internal */
export { renderMarkdownBody } from './render.js'
/** @internal */
export { sanitizeRawHtml } from './render.js'
/** @internal */
export { slugifyHeading } from './render.js'
export type {
  GetPagesOptions,
  MarkdownBlockquoteComponentContext,
  MarkdownCodeComponentContext,
  MarkdownComponentKey,
  MarkdownComponentMapping,
  MarkdownComponentsOption,
  MarkdownContainerContext,
  MarkdownContainerMapping,
  MarkdownExtensionOptions,
  MarkdownFrontmatterContext,
  MarkdownFrontmatterValidator,
  MarkdownHighlightFn,
  MarkdownHtmlPolicy,
  MarkdownImgComponentContext,
  MarkdownLinkComponentContext,
  MarkdownPageEntry,
  MarkdownTableComponentContext,
  ParsedFrontmatterResult,
} from './types.js'

export function markdown(options: MarkdownExtensionOptions = {}): ContentExtension {
  const extensions = options.extensions ?? ['.md']
  const enableFrontmatter = options.frontmatter ?? true
  const containerNames = options.containers ? Object.keys(options.containers) : undefined
  const useComponentsPipeline = hasComponentOrContainerMapping(options)
  const optionMeta = {
    extensions,
    frontmatter: enableFrontmatter,
    ...(options.gfm !== undefined ? { gfm: options.gfm } : {}),
    ...(options.headingIds !== undefined ? { headingIds: options.headingIds } : {}),
    ...(options.html !== undefined ? { html: options.html } : {}),
    ...(containerNames && containerNames.length > 0 ? { containerNames } : {}),
    ...(options.validateFrontmatter ? { validateFrontmatter: options.validateFrontmatter } : {}),
    ...(options.cache !== undefined ? { cache: options.cache } : {}),
  }
  const validator = enableFrontmatter ? options.validateFrontmatter : undefined

  return {
    name: '@vue-static-template/markdown',
    extensions,
    diagnosticCodes: ['INVALID_FRONTMATTER'],
    getCacheDirs(root) {
      const dir = resolveDiskCacheDir(options.cache, root)
      return dir ? [dir] : []
    },
    configure(ctx) {
      setActiveMarkdownContext({ ...ctx, ...optionMeta })
    },
    runWithContext(ctx, fn) {
      return runWithMarkdownContext({ ...ctx, ...optionMeta }, fn)
    },
    inspectPage({ filePath, source, pagesRoot }) {
      let parsed = getCachedFrontmatter(source, filePath, enableFrontmatter)
      if (validator) {
        // Sync validators apply here so route/meta/layout see normalized data; async validators
        // are awaited in `transformPage` (their rejection is surfaced there, not swallowed twice).
        const validated = getValidatedFrontmatter(parsed, source, validator, {
          filePath,
          ...deriveMarkdownRoute(filePath, pagesRoot, extensions),
        })
        if (isAsyncValidation(validated)) validated.catch(() => undefined)
        else parsed = validated
      }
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
          let parsed = getCachedFrontmatter(ctx.source, ctx.filePath, enableFrontmatter)
          if (validator) {
            parsed = await getValidatedFrontmatter(parsed, ctx.source, validator, {
              filePath: ctx.filePath,
              ...deriveMarkdownRoute(ctx.filePath, ctx.pagesRoot, extensions),
            })
          }
          const diskCacheDir = resolveDiskCacheDir(options.cache, ctx.root)
          if (useComponentsPipeline) {
            const componentsParams = {
              body: parsed.body,
              options,
              frontmatter: parsed.frontmatter,
              ctx,
              handledExts: extensions,
            }
            const rendered = await getCachedComponentsRender(componentsParams, () =>
              renderMarkdownWithComponents(componentsParams),
            )
            const meta =
              parsed.meta?.title || !rendered.firstH1Title
                ? parsed.meta
                : { ...parsed.meta, title: rendered.firstH1Title }
            return {
              html: rendered.html,
              ...(rendered.sfc !== undefined ? { sfc: rendered.sfc } : {}),
              meta,
              frontmatter: parsed.frontmatter,
              layout: parsed.layout,
              headings: rendered.headings,
              excerpt: rendered.excerpt,
              usedFiles: rendered.usedFiles,
            }
          }
          const rendered = await getCachedRenderedBody(parsed.body, {
            filePath: ctx.filePath,
            ...(options.gfm !== undefined ? { gfm: options.gfm } : {}),
            ...(options.headingIds !== undefined ? { headingIds: options.headingIds } : {}),
            ...(options.html !== undefined ? { html: options.html } : {}),
            ...(options.highlight !== undefined ? { highlight: options.highlight } : {}),
            ...(diskCacheDir ? { diskCacheDir } : {}),
          })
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
