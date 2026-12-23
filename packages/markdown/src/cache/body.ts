import {
  escapeHtmlAttr,
  escapeHtmlText,
  normalizeHtmlPolicy,
  renderMarkdownBody,
} from '../render.js'
import type { MarkdownHighlightFn, MarkdownHtmlPolicy } from '../types.js'
import { memoizeHighlight } from './components.js'
import { readDiskEntry, writeDiskEntry, type DiskKeyInput } from './disk.js'
import {
  MAX_CACHEABLE_TEXT_LENGTH,
  cloneHeadings,
  fingerprintText,
  getCacheStore,
  lruGet,
  lruSet,
  type CodeBlockRef,
  type RenderedMarkdownBody,
  type StructuredBody,
} from './store.js'

const SENTINEL_ATTR = 'data-vst-hl'

export interface CachedRenderBodyOptions {
  /** Kept for call-site clarity; rendering is path-independent so it is not part of the cache key. */
  filePath?: string
  gfm?: boolean
  headingIds?: boolean
  html?: MarkdownHtmlPolicy
  highlight?: false | MarkdownHighlightFn
  containerNames?: readonly string[]
  /** Absolute directory of the persistent disk cache; omitted disables it. */
  diskCacheDir?: string
}

function sentinel(marker: string, index: number): string {
  return `<pre ${SENTINEL_ATTR}="${marker}${index}"></pre>`
}

function chooseMarker(body: string): string {
  let marker = ''
  while (body.includes(`${SENTINEL_ATTR}="${marker}`)) marker += 'x'
  return marker
}

function plainCodeBlock(block: CodeBlockRef): string {
  const cls = block.lang ? ` class="language-${escapeHtmlAttr(block.lang)}"` : ''
  return `<pre><code${cls}>${escapeHtmlText(block.code)}\n</code></pre>`
}

async function renderStructured(
  body: string,
  gfm: boolean,
  headingIds: boolean,
  html: MarkdownHtmlPolicy,
): Promise<StructuredBody> {
  const marker = chooseMarker(body)
  const blocks: CodeBlockRef[] = []
  const rendered = await renderMarkdownBody(body, {
    gfm,
    headingIds,
    html,
    highlight: (code, lang) => {
      blocks.push({ code, lang })
      return sentinel(marker, blocks.length - 1)
    },
  })
  return {
    marker,
    html: rendered.html,
    blocks,
    headings: rendered.headings,
    ...(rendered.firstH1Title !== undefined ? { firstH1Title: rendered.firstH1Title } : {}),
  }
}

async function assemble(
  entry: StructuredBody,
  highlight: MarkdownHighlightFn | null,
): Promise<RenderedMarkdownBody> {
  let html = entry.html
  if (entry.blocks.length > 0) {
    const pieces = await Promise.all(
      entry.blocks.map((block) =>
        highlight ? highlight(block.code, block.lang) : plainCodeBlock(block),
      ),
    )
    pieces.forEach((piece, index) => {
      html = html.replace(sentinel(entry.marker, index), () => piece)
    })
  }
  return {
    html,
    headings: cloneHeadings(entry.headings),
    ...(entry.firstH1Title !== undefined ? { firstH1Title: entry.firstH1Title } : {}),
  }
}

/**
 * Render a Markdown body with bounded memory caching (and optional persistent disk caching). The cached
 * entry is highlight-agnostic, so `getPages()` and `transformPage()` share it regardless of `highlight`;
 * the highlighter itself is memoized per `(callback, lang, code)`.
 */
export async function getCachedRenderedBody(
  body: string,
  options: CachedRenderBodyOptions,
): Promise<RenderedMarkdownBody> {
  const store = getCacheStore()
  const gfm = options.gfm ?? true
  const headingIds = options.headingIds ?? true
  const htmlPolicy = normalizeHtmlPolicy(options.html)
  const highlight =
    options.highlight && typeof options.highlight === 'function'
      ? memoizeHighlight(options.highlight)
      : null

  if (body.length > MAX_CACHEABLE_TEXT_LENGTH) {
    store.counters.renderMisses++
    return assemble(await renderStructured(body, gfm, headingIds, htmlPolicy), highlight)
  }

  const containersSig =
    options.containerNames && options.containerNames.length > 0
      ? [...options.containerNames].sort().join(',')
      : ''
  const key = [
    gfm ? '1' : '0',
    headingIds ? '1' : '0',
    htmlPolicy,
    containersSig,
    fingerprintText(body),
  ].join('\0')

  const cached = lruGet(store.render, key)
  if (cached && cached.body === body) {
    store.counters.renderHits++
    return assemble(cached.result, highlight)
  }

  const diskInput: DiskKeyInput = { gfm, headingIds, html: htmlPolicy, body }
  let structured: StructuredBody | null = null
  if (options.diskCacheDir) {
    structured = readDiskEntry(options.diskCacheDir, diskInput)
    if (structured) {
      store.counters.renderHits++
      store.counters.diskHits++
    } else {
      store.counters.diskMisses++
    }
  }
  if (!structured) {
    store.counters.renderMisses++
    structured = await renderStructured(body, gfm, headingIds, htmlPolicy)
    if (options.diskCacheDir && structured.html.length <= MAX_CACHEABLE_TEXT_LENGTH) {
      if (writeDiskEntry(options.diskCacheDir, diskInput, structured)) store.counters.diskWrites++
    }
  }
  if (structured.html.length <= MAX_CACHEABLE_TEXT_LENGTH) {
    lruSet(store.render, key, { body, result: structured })
  }
  return assemble(structured, highlight)
}
