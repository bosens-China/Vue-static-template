import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
  type ImageDimensions,
} from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import type { ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../../diagnostics/index.js'
import { normalizeFsPath } from '../../../path-utils.js'
import { isPathOnlyBase } from '../../../routing/seo.js'
import type { CachedPageCompilation, VueStaticPluginOptions } from '../../../types.js'
import { createImageDimensionsResolver, parseImageDimensions } from './image-dimensions.js'
import { reportLargeImageAssets } from './large-image.js'

export const DEFAULT_MAX_IMAGE_DIMENSION = 4096

const EXTERNAL_SRC_RE = /^(?:https?:|\/\/|blob:)/i
const DATA_IMAGE_RE = /^data:image\/[^;,]+(?:;[^,]*)?;base64,(.+)$/i

/**
 * Resolves a root-relative URL (e.g. `'/hero.png'` or `'/base/hero.png'`) to an existing file inside
 * `publicDir`, verifying containment via `fs.realpathSync` to block path traversal and symlink escapes.
 */
export function createPublicAssetResolver(
  publicDir: string | false | undefined,
  explicitBase: string | null,
): ((urlPath: string) => string | null) | undefined {
  if (!publicDir) return undefined
  const resolvedPublic = path.resolve(publicDir)
  return (rawUrl: string): string | null => {
    const trimmed = rawUrl.trim()
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
    let clean = stripQueryAndHash(trimmed)
    try {
      clean = decodeURIComponent(clean)
    } catch {
      // keep raw path when percent-encoding is malformed
    }
    if (!clean.startsWith('/') || clean.startsWith('//')) return null
    let rel = clean
    if (isPathOnlyBase(explicitBase) && explicitBase !== '/' && rel.startsWith(explicitBase)) {
      rel = rel.slice(explicitBase.length)
    }
    const relPath = rel.replace(/^\/+/, '')
    if (!relPath) return null
    const candidate = path.resolve(resolvedPublic, relPath)
    let realPublic: string
    let realCandidate: string
    try {
      realPublic = fs.realpathSync(resolvedPublic)
      realCandidate = fs.realpathSync(candidate)
    } catch {
      return null
    }
    const relFromPublic = path.relative(realPublic, realCandidate)
    if (!relFromPublic || relFromPublic.startsWith('..') || path.isAbsolute(relFromPublic)) {
      return null
    }
    try {
      if (!fs.statSync(realCandidate).isFile()) return null
    } catch {
      return null
    }
    const relLogical = path.relative(resolvedPublic, candidate)
    return !relLogical || relLogical.startsWith('..') || path.isAbsolute(relLogical)
      ? realCandidate
      : candidate
  }
}

function resolveOptionalSeverity(
  code: string,
  pluginOptions?: VueStaticPluginOptions,
): 'error' | 'warn' | 'off' {
  const configured = pluginOptions?.diagnostics?.rules?.[code]
  if (configured !== 'warn' && configured !== 'error') return 'off'
  return resolveDiagnosticSeverity(code, 'warn', pluginOptions)
}

function stripQueryAndHash(url: string): string {
  const qIdx = url.indexOf('?')
  const hIdx = url.indexOf('#')
  if (qIdx === -1 && hIdx === -1) return url
  const cut = qIdx === -1 ? hIdx : hIdx === -1 ? qIdx : Math.min(qIdx, hIdx)
  return url.slice(0, cut)
}

function resolveBundleAssetKey(
  rawSrc: string,
  htmlFileName: string,
  explicitBase: string | null,
): string {
  let clean = stripQueryAndHash(rawSrc.trim())
  try {
    clean = decodeURIComponent(clean)
  } catch {
    // keep raw path
  }
  if (clean.startsWith('/')) {
    let rel = clean
    if (isPathOnlyBase(explicitBase) && explicitBase !== '/' && rel.startsWith(explicitBase)) {
      rel = rel.slice(explicitBase.length)
    }
    return rel.replace(/^\/+/, '')
  }
  const htmlDir = path.posix.dirname(normalizeFsPath(htmlFileName))
  const base = htmlDir === '.' ? '' : htmlDir
  return path.posix.normalize(base ? `${base}/${clean}` : clean).replace(/^\.?\//, '')
}

export function createImageDimensionResolverOptions(params: {
  enabled?: boolean
  publicDir: string | false | undefined
  explicitBase: string | null
}): {
  resolvePublicAsset?: (urlPath: string) => string | null
  resolveImageDimensions?: (filePath: string) => ImageDimensions | null
} {
  if (!params.enabled) return {}
  const resolvePublicAsset = createPublicAssetResolver(params.publicDir, params.explicitBase)
  return {
    ...(resolvePublicAsset ? { resolvePublicAsset } : {}),
    resolveImageDimensions: createImageDimensionsResolver(),
  }
}

function readDimensionsForSrc(params: {
  rawSrc: string
  htmlFileName: string
  explicitBase: string | null
  bundle: Record<string, { type: string; source?: string | Uint8Array }>
  resolvePublicAsset?: (urlPath: string) => string | null
}): ImageDimensions | null {
  const { rawSrc, htmlFileName, explicitBase, bundle, resolvePublicAsset } = params
  const dataMatch = DATA_IMAGE_RE.exec(rawSrc.trim())
  if (dataMatch?.[1]) {
    try {
      const bytes = Buffer.from(dataMatch[1], 'base64')
      const extHint = rawSrc.toLowerCase().includes('image/svg+xml') ? '.svg' : undefined
      return parseImageDimensions(bytes, extHint)
    } catch {
      return null
    }
  }
  const key = resolveBundleAssetKey(rawSrc, htmlFileName, explicitBase)
  const item = bundle[key]
  if (item?.type === 'asset' && item.source !== undefined) {
    const bytes = typeof item.source === 'string' ? Buffer.from(item.source, 'utf-8') : item.source
    return parseImageDimensions(bytes, path.posix.extname(key))
  }
  const publicCandidate = resolvePublicAsset?.(rawSrc.trim().startsWith('/') ? rawSrc : `/${key}`)
  if (publicCandidate) {
    try {
      return parseImageDimensions(fs.readFileSync(publicCandidate), path.extname(publicCandidate))
    } catch {
      return null
    }
  }
  return null
}

function isLocalImageSrc(rawSrc: string): boolean {
  const trimmed = rawSrc.trim()
  if (!trimmed || EXTERNAL_SRC_RE.test(trimmed)) return false
  if (trimmed.startsWith('data:')) return /^data:image\//i.test(trimmed)
  return true
}

/**
 * Collects opt-in `MISSING_IMAGE_DIMENSIONS` and `OVERSIZED_IMAGE_DIMENSIONS` diagnostics without
 * throwing or logging (shared by `vite build` and `vue-static check --full`).
 */
export function collectImageDimensionDiagnostics(params: {
  renderedHtmlPages: ReadonlyArray<{
    htmlFileName: string
    finalHtml?: string
    html?: string
    entryFile?: string
  }>
  compiledList?: readonly CachedPageCompilation[]
  bundle?: Record<string, { type: string; source?: string | Uint8Array }>
  extraAssets?: Iterable<{ fileName: string; source: string | Uint8Array }>
  explicitBase: string | null
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
}): CompileDiagnostic[] {
  const { renderedHtmlPages, compiledList, explicitBase, resolvedConfig, pluginOptions } = params
  const missingSeverity = resolveOptionalSeverity('MISSING_IMAGE_DIMENSIONS', pluginOptions)
  const oversizedSeverity = resolveOptionalSeverity('OVERSIZED_IMAGE_DIMENSIONS', pluginOptions)
  if (missingSeverity === 'off' && oversizedSeverity === 'off') return []

  const assetBundle: Record<string, { type: string; source?: string | Uint8Array }> = params.bundle
    ? { ...params.bundle }
    : {}
  for (const extra of params.extraAssets ?? []) {
    if (!assetBundle[extra.fileName]) {
      assetBundle[extra.fileName] = { type: 'asset', source: extra.source }
    }
  }
  const resolvePublicAsset = createPublicAssetResolver(resolvedConfig.publicDir, explicitBase)

  const entryByHtml = new Map<string, string>()
  for (const c of compiledList ?? []) entryByHtml.set(c.route.htmlFileName, c.route.entryFile)

  const diagnostics: CompileDiagnostic[] = []
  const seenOversized = new Set<string>()

  for (const page of renderedHtmlPages) {
    const file = page.entryFile ?? entryByHtml.get(page.htmlFileName) ?? page.htmlFileName
    const parser = new Parser(
      {
        onopentag(name, attribs) {
          if (name !== 'img') return
          const rawSrc = attribs.src ?? ''
          if (!isLocalImageSrc(rawSrc)) return

          const hasWidth = attribs.width !== undefined && attribs.width !== ''
          const hasHeight = attribs.height !== undefined && attribs.height !== ''
          if (missingSeverity !== 'off' && (!hasWidth || !hasHeight)) {
            const label = rawSrc.startsWith('data:') ? 'data:image/...' : rawSrc
            diagnostics.push(
              enrichCompileDiagnostic({
                code: 'MISSING_IMAGE_DIMENSIONS',
                severity: missingSeverity,
                file,
                message: `Local <img> "${label}" in "${page.htmlFileName}" is missing explicit ${!hasWidth && !hasHeight ? 'width and height' : !hasWidth ? 'width' : 'height'} attributes.`,
              }),
            )
          }

          if (oversizedSeverity !== 'off') {
            const dedupeKey = rawSrc.startsWith('data:')
              ? `${page.htmlFileName}\0${rawSrc.slice(0, 64)}\0${rawSrc.length}`
              : resolveBundleAssetKey(rawSrc, page.htmlFileName, explicitBase)
            if (!seenOversized.has(dedupeKey)) {
              const dims = readDimensionsForSrc({
                rawSrc,
                htmlFileName: page.htmlFileName,
                explicitBase,
                bundle: assetBundle,
                resolvePublicAsset,
              })
              if (
                dims &&
                (dims.width > DEFAULT_MAX_IMAGE_DIMENSION ||
                  dims.height > DEFAULT_MAX_IMAGE_DIMENSION)
              ) {
                seenOversized.add(dedupeKey)
                const label = rawSrc.startsWith('data:') ? 'data:image/...' : rawSrc
                diagnostics.push(
                  enrichCompileDiagnostic({
                    code: 'OVERSIZED_IMAGE_DIMENSIONS',
                    severity: oversizedSeverity,
                    file,
                    message: `Image "${label}" has pixel dimensions ${dims.width}x${dims.height}, exceeding the ${DEFAULT_MAX_IMAGE_DIMENSION}px limit.`,
                  }),
                )
              }
            }
          }
        },
      },
      { lowerCaseTags: true, recognizeSelfClosing: true },
    )
    parser.end(page.finalHtml ?? page.html ?? '')
  }

  return diagnostics
}

/**
 * Emits opt-in `MISSING_IMAGE_DIMENSIONS` and `OVERSIZED_IMAGE_DIMENSIONS` diagnostics.
 * Both default to `'off'` and incur zero work unless enabled via `diagnostics.rules`.
 */
export function reportImageDimensionDiagnostics(params: {
  renderedHtmlPages: ReadonlyArray<{ htmlFileName: string; finalHtml: string }>
  compiledList: readonly CachedPageCompilation[]
  bundle: Record<string, { type: string; source?: string | Uint8Array }>
  explicitBase: string | null
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
}): void {
  const diagnostics = collectImageDimensionDiagnostics(params)
  if (diagnostics.length === 0) return
  for (const diag of diagnostics) params.pluginOptions?.onDiagnostic?.(diag)
  const firstError = diagnostics.find((d) => d.severity === 'error')
  if (firstError) throw new VueStaticCompileError(firstError)
  for (const diag of diagnostics) {
    params.resolvedConfig.logger.warn(
      `[vite-plugin-vue-static] [${diag.code}] ${diag.message}\n  Hint: ${diag.hint}`,
    )
  }
}

/** Runs both `LARGE_IMAGE_ASSET` and opt-in image dimension diagnostics for a Vite build. */
export function reportBuildImageAudits(params: {
  renderedHtmlPages: ReadonlyArray<{ htmlFileName: string; finalHtml: string }>
  compiledList: readonly CachedPageCompilation[]
  bundle: Record<string, { type: string; source?: string | Uint8Array }>
  extraAssets: Iterable<{ fileName: string; source: string | Uint8Array }>
  explicitBase: string | null
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
}): void {
  reportLargeImageAssets(params)
  reportImageDimensionDiagnostics(params)
}
