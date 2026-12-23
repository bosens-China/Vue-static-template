import { Marked, type RendererObject, type Tokens } from 'marked'
import type { ContentHeading, ContentTransformContext } from 'vite-plugin-vue-static'
import { memoizeHighlight } from '../cache/components.js'
import {
  escapeHtmlAttr,
  escapeHtmlText,
  filterHtml,
  isDangerousUrlValue,
  normalizeHtmlPolicy,
  sanitizeRawHtml,
  slugifyHeading,
  stripTagsToPlainText,
} from '../render.js'
import {
  createMarkdownUrlResolvers,
  extractExcerptFromHtml,
  rewriteMarkdownHtmlAndExcerpt,
} from '../rewrite.js'
import type {
  MarkdownBlockquoteComponentContext,
  MarkdownCodeComponentContext,
  MarkdownComponentMapping,
  MarkdownContainerContext,
  MarkdownContainerMapping,
  MarkdownExtensionOptions,
  MarkdownImgComponentContext,
  MarkdownLinkComponentContext,
  MarkdownTableComponentContext,
} from '../types.js'
import { parseContainerBlocks, parseFenceMeta } from './meta.js'
import { stampVPreOnProseHtml } from './prose.js'
import { VirtualSfcBuilder } from './sfc.js'

const BASE_PLACEHOLDER_PREFIX = 'VST_MD_COMP_'
const EXTERNAL_URL_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/

function choosePlaceholderPrefix(source: string): string {
  let prefix = BASE_PLACEHOLDER_PREFIX
  while (source.includes(prefix)) prefix += 'X_'
  return prefix
}

function resolveMapping<Ctx>(
  mapping: MarkdownComponentMapping<Ctx> | MarkdownContainerMapping,
  ctx: Ctx,
  defaultProps: () => Record<string, unknown>,
): { component: string; props: Record<string, unknown> } {
  if (typeof mapping === 'string') return { component: mapping, props: defaultProps() }
  const props = mapping.props
    ? (mapping.props as (c: Ctx) => Record<string, unknown>)(ctx)
    : defaultProps()
  return { component: mapping.component, props }
}

/** Check whether component or container mapping is configured at all. */
export function hasComponentOrContainerMapping(options: MarkdownExtensionOptions): boolean {
  const hasComps = Boolean(
    options.components && Object.values(options.components).some((v) => v !== undefined),
  )
  const hasContainers = Boolean(options.containers && Object.keys(options.containers).length > 0)
  return hasComps || hasContainers
}

/** Recursively unwrap registered `:::name ... :::` containers to plain Markdown for metadata extraction. */
export function unwrapContainersForMetadata(
  source: string,
  registeredNames: ReadonlySet<string>,
): string {
  if (registeredNames.size === 0 || !source.includes(':::')) return source
  return parseContainerBlocks(source, registeredNames)
    .map((seg) =>
      seg.kind === 'markdown' ? seg.text : unwrapContainersForMetadata(seg.body, registeredNames),
    )
    .join('\n\n')
}

interface PendingSegment {
  build: () => Promise<{ sfc: string; fallbackHtml: string }>
}

export interface RenderWithComponentsResult {
  html: string
  sfc?: string
  headings: ContentHeading[]
  firstH1Title?: string
  excerpt: string
  usedFiles: string[]
}

export async function renderMarkdownWithComponents(params: {
  body: string
  options: MarkdownExtensionOptions
  frontmatter: Record<string, unknown>
  ctx: Pick<
    ContentTransformContext,
    | 'root'
    | 'filePath'
    | 'pagesRoot'
    | 'rootPrefix'
    | 'cleanUrls'
    | 'resolveAssetUrl'
    | 'resolvePublicAsset'
    | 'resolveImageDimensions'
  >
  handledExts: readonly string[]
}): Promise<RenderWithComponentsResult> {
  const { body, options, frontmatter, ctx, handledExts } = params
  const gfm = options.gfm ?? true
  const headingIds = options.headingIds ?? true
  const htmlPolicy = normalizeHtmlPolicy(options.html)
  const highlightFn =
    options.highlight && typeof options.highlight === 'function'
      ? memoizeHighlight(options.highlight)
      : null
  const components = options.components ?? {}
  const containers = options.containers ?? {}
  const containerNames = new Set(Object.keys(containers))
  const placeholderPrefix = choosePlaceholderPrefix(body)
  const resolvers = createMarkdownUrlResolvers({ ctx, handledExts })

  const sfcBuilder = new VirtualSfcBuilder()
  const headings: ContentHeading[] = []
  const slugCounts = new Map<string, number>()
  let firstH1Title: string | undefined
  let matchedAny = false
  let segSeq = 0
  const pending = new Map<string, PendingSegment>()
  const plainTextMap = new Map<string, string>()

  const registerPlaceholder = (build: PendingSegment['build'], plainText = ''): string => {
    matchedAny = true
    const token = `<!--${placeholderPrefix}${segSeq++}-->`
    pending.set(token, { build })
    plainTextMap.set(token, plainText)
    return token
  }

  const expandPlainPlaceholders = (html: string): string => {
    if (!html.includes(placeholderPrefix)) return html
    let out = html
    for (const [token, text] of plainTextMap) {
      if (out.includes(token)) out = out.replaceAll(token, text)
    }
    return out
  }

  const applyHtmlPolicy = (raw: string): string => {
    if (htmlPolicy === 'sanitize') return sanitizeRawHtml(raw)
    if (htmlPolicy === 'escape') return filterHtml(raw, false)
    return raw
  }

  const finalizeChunk = async (rawHtml: string): Promise<{ sfc: string; fallbackHtml: string }> => {
    const sanitized = applyHtmlPolicy(rawHtml)
    const rewritten = rewriteMarkdownHtmlAndExcerpt({
      html: sanitized,
      frontmatter,
      ctx,
      handledExts,
    })
    resolvers.usedFiles.push(...rewritten.usedFiles)

    let sfcHtml = stampVPreOnProseHtml(rewritten.html, placeholderPrefix)
    let fallbackHtml = rewritten.html

    for (const [token, seg] of pending) {
      if (!sfcHtml.includes(token) && !fallbackHtml.includes(token)) continue
      pending.delete(token)
      const built = await seg.build()
      sfcHtml = sfcHtml.replace(token, () => built.sfc)
      fallbackHtml = fallbackHtml.replace(token, () => built.fallbackHtml)
    }
    return { sfc: sfcHtml, fallbackHtml }
  }

  const buildMarked = (): Marked => {
    const marked = new Marked({ gfm, breaks: false })
    const renderer: RendererObject = {
      heading(token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens)
        const plain = stripTagsToPlainText(expandPlainPlaceholders(inner))
        if (token.depth === 1 && firstH1Title === undefined && plain) firstH1Title = plain
        const id = slugifyHeading(plain, slugCounts)
        headings.push({ depth: token.depth, text: plain, id })
        const idAttr = headingIds ? ` id="${escapeHtmlAttr(id)}"` : ''
        return `<h${token.depth}${idAttr}>${inner}</h${token.depth}>\n`
      },
      code(token: Tokens.Code) {
        const parsedMeta = parseFenceMeta(token.lang ?? '')
        const codeMapping = components.code
        const renderFallback = (hl?: string) => {
          if (hl !== undefined) return hl
          const cls = parsedMeta.lang ? ` class="language-${escapeHtmlAttr(parsedMeta.lang)}"` : ''
          return `<pre><code${cls}>${escapeHtmlText(token.text)}\n</code></pre>\n`
        }
        if (codeMapping) {
          return (
            registerPlaceholder(async () => {
              const highlightedHtml = highlightFn
                ? await Promise.resolve(highlightFn(token.text, parsedMeta.lang))
                : undefined
              const codeCtx: MarkdownCodeComponentContext = {
                code: token.text,
                lang: parsedMeta.lang,
                meta: parsedMeta.meta,
                ...(parsedMeta.title !== undefined ? { title: parsedMeta.title } : {}),
                attrs: parsedMeta.attrs,
                ...(highlightedHtml !== undefined ? { highlightedHtml } : {}),
              }
              const resolved = resolveMapping(codeMapping, codeCtx, () => ({
                code: token.text,
                lang: parsedMeta.lang,
                ...(parsedMeta.title !== undefined ? { title: parsedMeta.title } : {}),
                ...(highlightedHtml !== undefined ? { highlightedHtml } : {}),
              }))
              return {
                sfc: sfcBuilder.renderTag(resolved.component, resolved.props),
                fallbackHtml: renderFallback(highlightedHtml),
              }
            }) + '\n'
          )
        }
        if (highlightFn) {
          return (
            registerPlaceholder(async () => {
              const hl = await Promise.resolve(highlightFn(token.text, parsedMeta.lang))
              return { sfc: stampVPreOnProseHtml(hl, placeholderPrefix), fallbackHtml: hl }
            }) + '\n'
          )
        }
        return renderFallback()
      },
      blockquote(token: Tokens.Blockquote) {
        const mapping = components.blockquote
        const rawInner = this.parser.parse(token.tokens)
        if (!mapping) return `<blockquote>\n${rawInner}</blockquote>\n`
        return (
          registerPlaceholder(async () => {
            const inner = await finalizeChunk(rawInner)
            const bqCtx: MarkdownBlockquoteComponentContext = {
              html: inner.fallbackHtml,
              text: stripTagsToPlainText(inner.fallbackHtml),
            }
            const resolved = resolveMapping(mapping, bqCtx, () => ({}))
            return {
              sfc: sfcBuilder.renderTag(resolved.component, resolved.props, inner.sfc),
              fallbackHtml: `<blockquote>\n${inner.fallbackHtml}</blockquote>\n`,
            }
          }) + '\n'
        )
      },
      table(token: Tokens.Table) {
        const mapping = components.table
        const renderCells = (cells: Tokens.TableCell[], tag: 'th' | 'td') =>
          cells
            .map((cell, i) => {
              const align = token.align[i]
              const attr = align ? ` align="${align}"` : ''
              return `<${tag}${attr}>${this.parser.parseInline(cell.tokens)}</${tag}>\n`
            })
            .join('')
        const headerCells = renderCells(token.header, 'th')
        const bodyRows = token.rows.map((row) => `<tr>\n${renderCells(row, 'td')}</tr>\n`).join('')
        const rawTable = `<table>\n<thead>\n<tr>\n${headerCells}</tr>\n</thead>\n${bodyRows ? `<tbody>\n${bodyRows}</tbody>\n` : ''}</table>\n`
        if (!mapping) return rawTable
        return (
          registerPlaceholder(async () => {
            const inner = await finalizeChunk(rawTable)
            const tableCtx: MarkdownTableComponentContext = { html: inner.fallbackHtml }
            const resolved = resolveMapping(mapping, tableCtx, () => ({}))
            return {
              sfc: sfcBuilder.renderTag(resolved.component, resolved.props, inner.sfc),
              fallbackHtml: inner.fallbackHtml,
            }
          }) + '\n'
        )
      },
      image(token: Tokens.Image) {
        const mapping = components.img
        const rawSrc = token.href ?? ''
        const safeRaw = isDangerousUrlValue(rawSrc) ? '' : rawSrc
        const alt = token.text ?? ''
        const title = token.title ?? undefined
        if (!mapping) {
          const titleAttr = title !== undefined ? ` title="${escapeHtmlAttr(title)}"` : ''
          const srcAttr = safeRaw ? ` src="${escapeHtmlAttr(safeRaw)}"` : ''
          return `<img${srcAttr} alt="${escapeHtmlAttr(alt)}"${titleAttr}>`
        }
        const rewrittenSrc = (safeRaw && resolvers.resolveMediaUrl(safeRaw)) || safeRaw
        return registerPlaceholder(async () => {
          const imgCtx: MarkdownImgComponentContext = {
            src: rewrittenSrc,
            alt,
            ...(title !== undefined ? { title } : {}),
          }
          const resolved = resolveMapping(mapping, imgCtx, () => ({
            src: rewrittenSrc,
            alt,
            ...(title !== undefined ? { title } : {}),
          }))
          const titleAttr = title !== undefined ? ` title="${escapeHtmlAttr(title)}"` : ''
          const srcAttr = rewrittenSrc ? ` src="${escapeHtmlAttr(rewrittenSrc)}"` : ''
          return {
            sfc: sfcBuilder.renderTag(resolved.component, resolved.props),
            fallbackHtml: `<img${srcAttr} alt="${escapeHtmlAttr(alt)}"${titleAttr}>`,
          }
        }, '')
      },
      link(token: Tokens.Link) {
        const mapping = components.a
        const rawHref = token.href ?? ''
        const safeRaw = isDangerousUrlValue(rawHref) ? '' : rawHref
        const title = token.title ?? undefined
        const rawInner = this.parser.parseInline(token.tokens)
        if (!mapping) {
          const titleAttr = title !== undefined ? ` title="${escapeHtmlAttr(title)}"` : ''
          const hrefAttr = safeRaw ? ` href="${escapeHtmlAttr(safeRaw)}"` : ''
          return `<a${hrefAttr}${titleAttr}>${rawInner}</a>`
        }
        const rewrittenHref = (safeRaw && resolvers.resolveInternalDocHref(safeRaw)) || safeRaw
        const isExternal = EXTERNAL_URL_RE.test(rewrittenHref.trim())
        const plainLabel = stripTagsToPlainText(expandPlainPlaceholders(rawInner))
        return registerPlaceholder(async () => {
          const inner = await finalizeChunk(rawInner)
          const linkCtx: MarkdownLinkComponentContext = {
            href: rewrittenHref,
            ...(title !== undefined ? { title } : {}),
            text: stripTagsToPlainText(inner.fallbackHtml),
            isExternal,
          }
          const resolved = resolveMapping(mapping, linkCtx, () => ({
            href: rewrittenHref,
            ...(title !== undefined ? { title } : {}),
          }))
          const titleAttr = title !== undefined ? ` title="${escapeHtmlAttr(title)}"` : ''
          const hrefAttr = rewrittenHref ? ` href="${escapeHtmlAttr(rewrittenHref)}"` : ''
          return {
            sfc: sfcBuilder.renderTag(resolved.component, resolved.props, inner.sfc),
            fallbackHtml: `<a${hrefAttr}${titleAttr}>${inner.fallbackHtml}</a>`,
          }
        }, plainLabel)
      },
      html(token: Tokens.HTML | Tokens.Tag) {
        return htmlPolicy === 'escape' ? escapeHtmlText(token.text) : token.text
      },
    }
    marked.use({ renderer })
    return marked
  }

  const renderMarkdownSource = async (
    source: string,
  ): Promise<{ sfc: string; fallbackHtml: string }> => {
    const segments = parseContainerBlocks(source, containerNames)
    const sfcParts: string[] = []
    const htmlParts: string[] = []
    for (const seg of segments) {
      if (seg.kind === 'markdown') {
        const raw = await buildMarked().parse(seg.text)
        const finalized = await finalizeChunk(raw)
        if (finalized.sfc.trim()) sfcParts.push(finalized.sfc)
        if (finalized.fallbackHtml.trim()) htmlParts.push(finalized.fallbackHtml)
      } else {
        matchedAny = true
        const inner = await renderMarkdownSource(seg.body)
        const cCtx: MarkdownContainerContext = {
          name: seg.name,
          ...(seg.header.title !== undefined ? { title: seg.header.title } : {}),
          params: seg.header.params,
          attrs: seg.header.attrs,
          body: seg.body,
        }
        const resolved = resolveMapping(containers[seg.name]!, cCtx, () => ({
          name: seg.name,
          ...(seg.header.title !== undefined ? { title: seg.header.title } : {}),
          params: seg.header.params,
          attrs: seg.header.attrs,
        }))
        sfcParts.push(sfcBuilder.renderTag(resolved.component, resolved.props, inner.sfc))
        htmlParts.push(
          `<div class="container-${escapeHtmlAttr(seg.name)}">\n${inner.fallbackHtml}\n</div>`,
        )
      }
    }
    return { sfc: sfcParts.join('\n'), fallbackHtml: htmlParts.join('\n') }
  }

  const result = await renderMarkdownSource(body)
  return {
    html: result.fallbackHtml,
    ...(matchedAny && sfcBuilder.componentCount > 0 ? { sfc: sfcBuilder.toSfc(result.sfc) } : {}),
    headings,
    ...(firstH1Title ? { firstH1Title } : {}),
    excerpt: extractExcerptFromHtml(result.fallbackHtml, frontmatter),
    usedFiles: [...new Set(resolvers.usedFiles)],
  }
}
