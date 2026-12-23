import type { PageMeta } from '@vue-static-template/core'
import type { ContentHeading } from 'vite-plugin-vue-static'
import { parseMarkdownFrontmatter } from '../frontmatter.js'
import { normalizeHtmlPolicy, renderMarkdownBody } from '../render.js'
import type {
  MarkdownExtensionOptions,
  MarkdownHighlightFn,
  MarkdownHtmlPolicy,
  ParsedFrontmatterResult,
} from '../types.js'

const MAX_CACHE_ENTRIES = 512
const MAX_CACHEABLE_TEXT_LENGTH = 262_144
const CACHE_STORE_KEY = Symbol.for('@vue-static-template/markdown:contentCache')

function normalizeCachePath(filePath: string): string {
  return filePath.replace(/\\/g, '/')
}

export interface RenderedMarkdownBody {
  html: string
  headings: ContentHeading[]
  firstH1Title?: string
}

interface FrontmatterCacheEntry {
  source: string
  result: ParsedFrontmatterResult
}

interface RenderCacheEntry {
  body: string
  result: RenderedMarkdownBody
}

export interface MarkdownCacheStats {
  frontmatterHits: number
  frontmatterMisses: number
  renderHits: number
  renderMisses: number
  frontmatterSize: number
  renderSize: number
}

interface MarkdownCacheStore {
  frontmatter: Map<string, FrontmatterCacheEntry>
  render: Map<string, RenderCacheEntry>
  fnIds: WeakMap<object, number>
  nextFnId: number
  frontmatterHits: number
  frontmatterMisses: number
  renderHits: number
  renderMisses: number
}

function getCacheStore(): MarkdownCacheStore {
  const g = globalThis as unknown as Record<symbol, MarkdownCacheStore | undefined>
  let store = g[CACHE_STORE_KEY]
  if (!store) {
    store = {
      frontmatter: new Map(),
      render: new Map(),
      fnIds: new WeakMap(),
      nextFnId: 1,
      frontmatterHits: 0,
      frontmatterMisses: 0,
      renderHits: 0,
      renderMisses: 0,
    }
    g[CACHE_STORE_KEY] = store
  }
  return store
}

function fingerprintText(text: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= code + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return `${text.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`
}

function getFunctionId(store: MarkdownCacheStore, fn: object | null | undefined): number {
  if (!fn) return 0
  let id = store.fnIds.get(fn)
  if (id === undefined) {
    id = store.nextFnId++
    store.fnIds.set(fn, id)
  }
  return id
}

function lruGet<V>(map: Map<string, V>, key: string): V | undefined {
  const entry = map.get(key)
  if (entry === undefined) return undefined
  map.delete(key)
  map.set(key, entry)
  return entry
}

function lruSet<V>(map: Map<string, V>, key: string, value: V): void {
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined) map.delete(oldestKey)
  }
  map.set(key, value)
}

function cloneValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (value instanceof Date) return new Date(value.getTime())
  if (Array.isArray(value)) return value.map((item) => cloneValue(item))
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = cloneValue(v)
  }
  return out
}

function clonePageMeta(meta: PageMeta | undefined): PageMeta | undefined {
  if (!meta) return undefined
  return {
    ...(meta.title !== undefined ? { title: meta.title } : {}),
    ...(meta.description !== undefined ? { description: meta.description } : {}),
    ...(meta.lang !== undefined ? { lang: meta.lang } : {}),
    ...(meta.canonical !== undefined ? { canonical: meta.canonical } : {}),
    ...(meta.meta ? { meta: { ...meta.meta } } : {}),
    ...(meta.links ? { links: meta.links.map((link) => ({ ...link })) } : {}),
  }
}

function cloneParsedFrontmatter(result: ParsedFrontmatterResult): ParsedFrontmatterResult {
  const meta = clonePageMeta(result.meta)
  return {
    body: result.body,
    bodyLineOffset: result.bodyLineOffset,
    frontmatter: cloneValue(result.frontmatter) as Record<string, unknown>,
    ...(meta ? { meta } : {}),
    ...(result.layout === false ? { layout: false } : {}),
  }
}

function cloneRenderedBody(result: RenderedMarkdownBody): RenderedMarkdownBody {
  return {
    html: result.html,
    headings: result.headings.map((h) => ({ ...h })),
    ...(result.firstH1Title !== undefined ? { firstH1Title: result.firstH1Title } : {}),
  }
}

export function getCachedFrontmatter(
  source: string,
  filePath: string,
  enabled: boolean,
): ParsedFrontmatterResult {
  const store = getCacheStore()
  if (source.length > MAX_CACHEABLE_TEXT_LENGTH) {
    store.frontmatterMisses++
    return parseMarkdownFrontmatter(source, filePath, enabled)
  }
  const key = `${normalizeCachePath(filePath)}\0${enabled ? '1' : '0'}\0${fingerprintText(source)}`
  const cached = lruGet(store.frontmatter, key)
  if (cached && cached.source === source) {
    store.frontmatterHits++
    return cloneParsedFrontmatter(cached.result)
  }
  store.frontmatterMisses++
  const parsed = parseMarkdownFrontmatter(source, filePath, enabled)
  lruSet(store.frontmatter, key, {
    source,
    result: cloneParsedFrontmatter(parsed),
  })
  return parsed
}

export interface CachedRenderBodyOptions {
  filePath: string
  gfm?: boolean
  headingIds?: boolean
  html?: MarkdownHtmlPolicy
  highlight?: false | MarkdownHighlightFn
  containerNames?: readonly string[]
}

export async function getCachedRenderedBody(
  body: string,
  options: CachedRenderBodyOptions,
): Promise<RenderedMarkdownBody> {
  const store = getCacheStore()
  const gfm = options.gfm ?? true
  const headingIds = options.headingIds ?? true
  const htmlPolicy = normalizeHtmlPolicy(options.html)
  const highlightFn =
    options.highlight && typeof options.highlight === 'function' ? options.highlight : null
  const renderOpts: MarkdownExtensionOptions = {
    gfm,
    headingIds,
    html: htmlPolicy,
    ...(highlightFn ? { highlight: highlightFn } : {}),
  }
  if (body.length > MAX_CACHEABLE_TEXT_LENGTH) {
    store.renderMisses++
    return renderMarkdownBody(body, renderOpts)
  }
  const highlightId = getFunctionId(store, highlightFn)
  const containersSig =
    options.containerNames && options.containerNames.length > 0
      ? [...options.containerNames].sort().join(',')
      : ''
  const key = [
    normalizeCachePath(options.filePath),
    gfm ? '1' : '0',
    headingIds ? '1' : '0',
    htmlPolicy,
    containersSig,
    `hl:${highlightId}`,
    fingerprintText(body),
  ].join('\0')

  const cached = lruGet(store.render, key)
  if (cached && cached.body === body) {
    store.renderHits++
    return cloneRenderedBody(cached.result)
  }

  store.renderMisses++
  const rendered = await renderMarkdownBody(body, renderOpts)
  if (rendered.html.length <= MAX_CACHEABLE_TEXT_LENGTH) {
    lruSet(store.render, key, {
      body,
      result: cloneRenderedBody(rendered),
    })
  }
  return rendered
}

export function getMarkdownCacheStats(): MarkdownCacheStats {
  const store = getCacheStore()
  return {
    frontmatterHits: store.frontmatterHits,
    frontmatterMisses: store.frontmatterMisses,
    renderHits: store.renderHits,
    renderMisses: store.renderMisses,
    frontmatterSize: store.frontmatter.size,
    renderSize: store.render.size,
  }
}

export function clearMarkdownCache(): void {
  const store = getCacheStore()
  store.frontmatter.clear()
  store.render.clear()
  store.frontmatterHits = 0
  store.frontmatterMisses = 0
  store.renderHits = 0
  store.renderMisses = 0
}
