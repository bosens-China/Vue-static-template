import type { PageMeta } from '@vue-static-template/core'
import type { ContentHeading } from 'vite-plugin-vue-static'
import type { RenderWithComponentsResult } from '../components/render-sfc.js'
import type { ParsedFrontmatterResult } from '../types.js'

export const MAX_CACHE_ENTRIES = 512
export const MAX_CACHEABLE_TEXT_LENGTH = 262_144
const CACHE_STORE_KEY = Symbol.for('@vue-static-template/markdown:contentCache:v2')

export interface RenderedMarkdownBody {
  html: string
  headings: ContentHeading[]
  firstH1Title?: string
}

export interface CodeBlockRef {
  code: string
  lang: string
}

/**
 * Highlight-agnostic render result: fenced code blocks are replaced by `<pre data-vst-hl>` sentinels
 * so `getPages()` and `transformPage()` (with or without `highlight`) share one cached entry.
 */
export interface StructuredBody {
  marker: string
  html: string
  blocks: CodeBlockRef[]
  headings: ContentHeading[]
  firstH1Title?: string
}

export interface FrontmatterCacheEntry {
  source: string
  result: ParsedFrontmatterResult
}

export interface RenderCacheEntry {
  body: string
  result: StructuredBody
}

export interface ValidationCacheEntry {
  source: string
  result?: ParsedFrontmatterResult
  pending?: Promise<ParsedFrontmatterResult>
}

export interface AssetProbe {
  abs?: string
  exists?: boolean
  publicRaw?: string
  publicResolved?: string | null
}

export interface UsedAsset {
  abs: string
  sig: string
  url: string
  skipUrlCheck?: boolean
}

export interface ComponentsCacheEntry {
  body: string
  result: RenderWithComponentsResult
  probes: AssetProbe[]
  assets: UsedAsset[]
}

export interface MarkdownCacheCounters {
  frontmatterHits: number
  frontmatterMisses: number
  renderHits: number
  renderMisses: number
  validationHits: number
  validationMisses: number
  highlightHits: number
  highlightMisses: number
  componentsHits: number
  componentsMisses: number
  diskHits: number
  diskMisses: number
  diskWrites: number
}

export interface MarkdownCacheStats extends MarkdownCacheCounters {
  frontmatterSize: number
  renderSize: number
  validationSize: number
  highlightSize: number
  componentsSize: number
}

interface MarkdownCacheStore {
  frontmatter: Map<string, FrontmatterCacheEntry>
  render: Map<string, RenderCacheEntry>
  validation: Map<string, ValidationCacheEntry>
  highlight: Map<string, Promise<string>>
  components: Map<string, ComponentsCacheEntry>
  fnIds: WeakMap<object, number>
  nextFnId: number
  counters: MarkdownCacheCounters
}

function createCounters(): MarkdownCacheCounters {
  return {
    frontmatterHits: 0,
    frontmatterMisses: 0,
    renderHits: 0,
    renderMisses: 0,
    validationHits: 0,
    validationMisses: 0,
    highlightHits: 0,
    highlightMisses: 0,
    componentsHits: 0,
    componentsMisses: 0,
    diskHits: 0,
    diskMisses: 0,
    diskWrites: 0,
  }
}

export function getCacheStore(): MarkdownCacheStore {
  const g = globalThis as unknown as Record<symbol, MarkdownCacheStore | undefined>
  let store = g[CACHE_STORE_KEY]
  if (!store) {
    store = {
      frontmatter: new Map(),
      render: new Map(),
      validation: new Map(),
      highlight: new Map(),
      components: new Map(),
      fnIds: new WeakMap(),
      nextFnId: 1,
      counters: createCounters(),
    }
    g[CACHE_STORE_KEY] = store
  }
  return store
}

export function normalizeCachePath(filePath: string): string {
  return filePath.replace(/\\/g, '/')
}

export function fingerprintText(text: string): string {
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

/** Stable per-process identity for callbacks (highlighters, validators, mapping `props`). */
export function getFunctionId(fn: object | null | undefined): number {
  if (!fn) return 0
  const store = getCacheStore()
  let id = store.fnIds.get(fn)
  if (id === undefined) {
    id = store.nextFnId++
    store.fnIds.set(fn, id)
  }
  return id
}

export function lruGet<V>(map: Map<string, V>, key: string): V | undefined {
  const entry = map.get(key)
  if (entry === undefined) return undefined
  map.delete(key)
  map.set(key, entry)
  return entry
}

export function lruSet<V>(
  map: Map<string, V>,
  key: string,
  value: V,
  max = MAX_CACHE_ENTRIES,
): void {
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= max) {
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

export function cloneParsedFrontmatter(result: ParsedFrontmatterResult): ParsedFrontmatterResult {
  const meta = clonePageMeta(result.meta)
  return {
    body: result.body,
    bodyLineOffset: result.bodyLineOffset,
    frontmatter: cloneValue(result.frontmatter) as Record<string, unknown>,
    ...(meta ? { meta } : {}),
    ...(result.layout === false ? { layout: false } : {}),
  }
}

export function cloneHeadings(headings: readonly ContentHeading[]): ContentHeading[] {
  return headings.map((h) => ({ ...h }))
}

export function cloneComponentsResult(
  result: RenderWithComponentsResult,
): RenderWithComponentsResult {
  return {
    html: result.html,
    ...(result.sfc !== undefined ? { sfc: result.sfc } : {}),
    headings: cloneHeadings(result.headings),
    ...(result.firstH1Title !== undefined ? { firstH1Title: result.firstH1Title } : {}),
    excerpt: result.excerpt,
    usedFiles: [...result.usedFiles],
  }
}

export function getMarkdownCacheStats(): MarkdownCacheStats {
  const store = getCacheStore()
  return {
    ...store.counters,
    frontmatterSize: store.frontmatter.size,
    renderSize: store.render.size,
    validationSize: store.validation.size,
    highlightSize: store.highlight.size,
    componentsSize: store.components.size,
  }
}

/** Clears all in-memory caches and counters (the optional persistent disk cache is untouched). */
export function clearMarkdownCache(): void {
  const store = getCacheStore()
  store.frontmatter.clear()
  store.render.clear()
  store.validation.clear()
  store.highlight.clear()
  store.components.clear()
  store.counters = createCounters()
}
