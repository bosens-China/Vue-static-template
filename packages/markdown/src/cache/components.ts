import fs from 'node:fs'
import path from 'node:path'
import type { RenderWithComponentsResult } from '../components/render-sfc.js'
import { normalizeHtmlPolicy } from '../render.js'
import type { MarkdownRewriteContext } from '../rewrite.js'
import type { MarkdownExtensionOptions, MarkdownHighlightFn, MarkdownI18nConfig } from '../types.js'
import {
  MAX_CACHEABLE_TEXT_LENGTH,
  cloneComponentsResult,
  fingerprintText,
  getCacheStore,
  getFunctionId,
  lruGet,
  lruSet,
  normalizeCachePath,
  type AssetProbe,
  type UsedAsset,
} from './store.js'

const MAX_HIGHLIGHT_ENTRIES = 256
const MAX_HIGHLIGHT_CODE_LENGTH = 16_384
const MAX_COMPONENTS_ENTRIES = 256
const MAX_ASSET_PROBES = 256
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const MEDIA_REF_RES: readonly RegExp[] = [
  /!?\[[^\]]*\]\(\s*<?([^)\s>]+)/g,
  /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gm,
  /\b(?:src|poster)\s*=\s*["']([^"']+)["']/gi,
]

type AnyMapping = string | { component: string; props?: (...args: never[]) => unknown }
type ComponentsCtx = MarkdownRewriteContext

/**
 * Memoize a pure highlighter per `(callback identity, lang, code)` so unchanged fenced blocks are never
 * re-highlighted across pages, `getPages()` / `transformPage()` calls, and dev rebuilds.
 */
export function memoizeHighlight(fn: MarkdownHighlightFn): MarkdownHighlightFn {
  return (code, lang) => {
    if (code.length > MAX_HIGHLIGHT_CODE_LENGTH) return fn(code, lang)
    const store = getCacheStore()
    const key = `${getFunctionId(fn)}\0${lang}\0${code}`
    const cached = lruGet(store.highlight, key)
    if (cached) {
      store.counters.highlightHits++
      return cached
    }
    store.counters.highlightMisses++
    const pending = Promise.resolve(fn(code, lang))
    lruSet(store.highlight, key, pending, MAX_HIGHLIGHT_ENTRIES)
    pending.catch(() => {
      if (store.highlight.get(key) === pending) store.highlight.delete(key)
    })
    return pending
  }
}

function mappingSignature(mapping: AnyMapping): string {
  if (typeof mapping === 'string') return `s:${mapping}`
  return `o:${mapping.component}:${getFunctionId(mapping.props)}`
}

function recordSignature(record: Record<string, AnyMapping | undefined> | undefined): string {
  if (!record) return ''
  return Object.entries(record)
    .filter((entry): entry is [string, AnyMapping] => entry[1] !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, mapping]) => `${name}=${mappingSignature(mapping)}`)
    .join(',')
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Conservative superset of local media references that `rewriteMarkdownHtmlAndExcerpt` may probe on disk. */
function collectMediaProbes(
  body: string,
  filePath: string,
  resolvePublicAsset?: MarkdownRewriteContext['resolvePublicAsset'],
): AssetProbe[] | null {
  const dir = path.dirname(filePath)
  const seenLocal = new Set<string>()
  const seenPublic = new Set<string>()
  for (const re of MEDIA_REF_RES) {
    for (const match of body.matchAll(re)) {
      const raw = (match[1] ?? '').trim()
      if (!raw || raw.startsWith('#') || raw.startsWith('//') || SCHEME_RE.test(raw)) continue
      if (raw.startsWith('/')) {
        if (resolvePublicAsset) seenPublic.add(raw)
      } else {
        const cut = raw.search(/[?#]/)
        const pathPart = cut === -1 ? raw : raw.slice(0, cut)
        if (pathPart) seenLocal.add(path.resolve(dir, safeDecode(pathPart)))
      }
      if (seenLocal.size + seenPublic.size > MAX_ASSET_PROBES) return null
    }
  }
  const probes: AssetProbe[] = [...seenLocal].map((abs) => ({ abs, exists: fs.existsSync(abs) }))
  for (const publicRaw of seenPublic) {
    probes.push({ publicRaw, publicResolved: resolvePublicAsset?.(publicRaw) ?? null })
  }
  return probes
}

function statSignature(abs: string): string | null {
  try {
    const stat = fs.statSync(abs)
    return `${stat.mtimeMs}:${stat.size}`
  } catch {
    return null
  }
}

function snapshotAssets(
  result: RenderWithComponentsResult,
  probes: readonly AssetProbe[],
  ctx: ComponentsCtx,
): UsedAsset[] | null {
  const publicResolvedFiles = new Set<string>()
  for (const probe of probes) {
    if (probe.publicResolved) publicResolvedFiles.add(probe.publicResolved)
  }
  const assets: UsedAsset[] = []
  for (const abs of result.usedFiles) {
    const sig = statSignature(abs)
    if (sig === null) return null
    const skipUrlCheck = publicResolvedFiles.has(abs)
    const url =
      !skipUrlCheck && ctx.resolveAssetUrl
        ? ctx.resolveAssetUrl(abs, { rootPrefix: ctx.rootPrefix, mode: 'asset' })
        : ''
    assets.push(skipUrlCheck ? { abs, sig, url, skipUrlCheck: true } : { abs, sig, url })
  }
  return assets
}

function isFresh(probes: AssetProbe[], assets: UsedAsset[], ctx: ComponentsCtx): boolean {
  for (const probe of probes) {
    if (probe.publicRaw !== undefined) {
      if ((ctx.resolvePublicAsset?.(probe.publicRaw) ?? null) !== probe.publicResolved) return false
    } else if (probe.abs !== undefined && fs.existsSync(probe.abs) !== probe.exists) {
      return false
    }
  }
  for (const asset of assets) {
    if (statSignature(asset.abs) !== asset.sig) return false
    if (!asset.skipUrlCheck && ctx.resolveAssetUrl) {
      const url = ctx.resolveAssetUrl(asset.abs, { rootPrefix: ctx.rootPrefix, mode: 'asset' })
      if (url !== asset.url) return false
    }
  }
  return true
}

function frontmatterString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export interface ComponentsCacheParams {
  body: string
  options: MarkdownExtensionOptions
  frontmatter: Record<string, unknown>
  ctx: ComponentsCtx
  handledExts: readonly string[]
  i18n?: MarkdownI18nConfig
}

/**
 * Cache the full `components` / `containers` pipeline result. The key covers content, render options,
 * mapping + highlight identities and every URL-context input (root, file, pagesRoot, rootPrefix,
 * cleanUrls); a hit is additionally revalidated against disk (probed media existence, used-asset
 * stat, resolved asset URLs) so a rewritten URL from another route/build can never leak.
 */
export async function getCachedComponentsRender(
  params: ComponentsCacheParams,
  compute: () => Promise<RenderWithComponentsResult>,
): Promise<RenderWithComponentsResult> {
  const { body, options, frontmatter, ctx, handledExts, i18n } = params
  const store = getCacheStore()
  if (body.length > MAX_CACHEABLE_TEXT_LENGTH) {
    store.counters.componentsMisses++
    return compute()
  }
  const highlight =
    options.highlight && typeof options.highlight === 'function' ? options.highlight : null
  const i18nSig = i18n
    ? `${i18n.defaultLocale}:${i18n.prefixDefaultLocale ? 1 : 0}:${i18n.locales.join(',')}`
    : ''
  const key = [
    'c1',
    (options.gfm ?? true) ? 1 : 0,
    (options.headingIds ?? true) ? 1 : 0,
    normalizeHtmlPolicy(options.html),
    getFunctionId(highlight),
    recordSignature(options.components),
    recordSignature(options.containers),
    handledExts.join(','),
    i18nSig,
    normalizeCachePath(ctx.root),
    normalizeCachePath(ctx.filePath),
    normalizeCachePath(ctx.pagesRoot),
    ctx.rootPrefix,
    ctx.cleanUrls ? 1 : 0,
    ctx.resolveAssetUrl ? 1 : 0,
    getFunctionId(ctx.resolvePublicAsset ?? null),
    getFunctionId(ctx.resolveImageDimensions ?? null),
    JSON.stringify([
      frontmatterString(frontmatter.description),
      frontmatterString(frontmatter.excerpt),
    ]),
    fingerprintText(body),
  ].join('\0')

  const cached = lruGet(store.components, key)
  if (cached && cached.body === body && isFresh(cached.probes, cached.assets, ctx)) {
    store.counters.componentsHits++
    return cloneComponentsResult(cached.result)
  }

  store.counters.componentsMisses++
  const probes = collectMediaProbes(body, ctx.filePath, ctx.resolvePublicAsset)
  const result = await compute()
  const assets = probes ? snapshotAssets(result, probes, ctx) : null
  const size = result.html.length + (result.sfc?.length ?? 0)
  if (probes && assets && size <= MAX_CACHEABLE_TEXT_LENGTH * 2) {
    lruSet(
      store.components,
      key,
      { body, result: cloneComponentsResult(result), probes, assets },
      MAX_COMPONENTS_ENTRIES,
    )
  } else {
    store.components.delete(key)
  }
  return result
}
