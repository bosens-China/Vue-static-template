import { parseMarkdownFrontmatter } from '../frontmatter.js'
import type { ParsedFrontmatterResult } from '../types.js'
import {
  MAX_CACHEABLE_TEXT_LENGTH,
  cloneParsedFrontmatter,
  fingerprintText,
  getCacheStore,
  lruGet,
  lruSet,
  normalizeCachePath,
} from './store.js'

export { getCachedRenderedBody, type CachedRenderBodyOptions } from './body.js'
export { getCachedComponentsRender, memoizeHighlight } from './components.js'
export { resolveDiskCacheDir } from './disk.js'
export {
  clearMarkdownCache,
  getMarkdownCacheStats,
  type MarkdownCacheStats,
  type RenderedMarkdownBody,
} from './store.js'
export { getValidatedFrontmatter } from './validation.js'

export function getCachedFrontmatter(
  source: string,
  filePath: string,
  enabled: boolean,
): ParsedFrontmatterResult {
  const store = getCacheStore()
  if (source.length > MAX_CACHEABLE_TEXT_LENGTH) {
    store.counters.frontmatterMisses++
    return parseMarkdownFrontmatter(source, filePath, enabled)
  }
  const key = `${normalizeCachePath(filePath)}\0${enabled ? '1' : '0'}\0${fingerprintText(source)}`
  const cached = lruGet(store.frontmatter, key)
  if (cached && cached.source === source) {
    store.counters.frontmatterHits++
    return cloneParsedFrontmatter(cached.result)
  }
  store.counters.frontmatterMisses++
  const parsed = parseMarkdownFrontmatter(source, filePath, enabled)
  lruSet(store.frontmatter, key, {
    source,
    result: cloneParsedFrontmatter(parsed),
  })
  return parsed
}
