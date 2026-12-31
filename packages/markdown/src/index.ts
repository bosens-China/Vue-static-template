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
import {
  deriveMarkdownRoute,
  getActiveMarkdownContext,
  runWithMarkdownContext,
  setActiveMarkdownContext,
} from './content.js'
import { isAsyncValidation } from './frontmatter.js'
import { rewriteMarkdownHtmlAndExcerpt } from './rewrite.js'
import type { MarkdownExtensionOptions, MarkdownI18nConfig } from './types.js'

export { getPages } from './content.js'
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
  MarkdownI18nConfig,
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
  let configuredI18n: MarkdownI18nConfig | undefined
  const resolveActiveI18n = (root?: string): MarkdownI18nConfig | undefined => {
    const active = getActiveMarkdownContext(root)
    return active ? active.i18n : configuredI18n
  }

  return {
    name: '@vue-static-template/markdown',
    extensions,
    diagnosticCodes: ['INVALID_FRONTMATTER'],
    getCacheDirs(root) {
      const dir = resolveDiskCacheDir(options.cache, root)
      return dir ? [dir] : []
    },
    configure(ctx) {
      configuredI18n = ctx.i18n
      setActiveMarkdownContext({ ...ctx, ...optionMeta })
    },
    runWithContext(ctx, fn) {
      return runWithMarkdownContext({ ...ctx, ...optionMeta }, fn)
    },
    inspectPage({ filePath, source, root, pagesRoot }) {
      let parsed = getCachedFrontmatter(source, filePath, enableFrontmatter)
      if (validator) {
        // Sync validators apply here so route/meta/layout see normalized data; async validators
        // are awaited in `transformPage` (their rejection is surfaced there, not swallowed twice).
        const derived = deriveMarkdownRoute(
          filePath,
          pagesRoot,
          extensions,
          resolveActiveI18n(root),
        )
        const validated = getValidatedFrontmatter(parsed, source, validator, {
          filePath,
          route: derived.route,
          slug: derived.slug,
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
      const activeI18n = resolveActiveI18n(ctx.root)
      return runWithMarkdownContext(
        {
          root: ctx.root,
          pagesDir: ctx.pagesRoot,
          cleanUrls: ctx.cleanUrls,
          explicitBase: ctx.explicitBase,
          ...(activeI18n ? { i18n: activeI18n } : {}),
          ...optionMeta,
        },
        async () => {
          let parsed = getCachedFrontmatter(ctx.source, ctx.filePath, enableFrontmatter)
          if (validator) {
            const derived = deriveMarkdownRoute(ctx.filePath, ctx.pagesRoot, extensions, activeI18n)
            parsed = await getValidatedFrontmatter(parsed, ctx.source, validator, {
              filePath: ctx.filePath,
              route: derived.route,
              slug: derived.slug,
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
              ...(activeI18n ? { i18n: activeI18n } : {}),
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
            ...(activeI18n ? { i18n: activeI18n } : {}),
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
