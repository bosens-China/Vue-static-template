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
import { parseImageDimensions } from './image-dimensions.js'
import { reportLargeImageAssets } from './large-image.js'

export const DEFAULT_MAX_IMAGE_DIMENSION = 4096

const EXTERNAL_SRC_RE = /^(?:https?:|\/\/|blob:)/i
const DATA_IMAGE_RE = /^data:image\/[^;,]+(?:;[^,]*)?;base64,(.+)$/i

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

function readDimensionsForSrc(params: {
  rawSrc: string
  htmlFileName: string
  explicitBase: string | null
  bundle: Record<string, { type: string; source?: string | Uint8Array }>
  publicDir: string | false | undefined
}): ImageDimensions | null {
  const { rawSrc, htmlFileName, explicitBase, bundle, publicDir } = params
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
  if (publicDir) {
    const candidate = path.resolve(publicDir, key)
    const normPublic = normalizeFsPath(path.resolve(publicDir))
    const normCand = normalizeFsPath(candidate)
    if (normCand.startsWith(`${normPublic}/`)) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return parseImageDimensions(fs.readFileSync(candidate), path.extname(candidate))
        }
      } catch {
        return null
      }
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
  const { renderedHtmlPages, compiledList, bundle, explicitBase, resolvedConfig, pluginOptions } =
    params
  const missingSeverity = resolveOptionalSeverity('MISSING_IMAGE_DIMENSIONS', pluginOptions)
  const oversizedSeverity = resolveOptionalSeverity('OVERSIZED_IMAGE_DIMENSIONS', pluginOptions)
  if (missingSeverity === 'off' && oversizedSeverity === 'off') return

  const entryByHtml = new Map<string, string>()
  for (const c of compiledList) entryByHtml.set(c.route.htmlFileName, c.route.entryFile)

  const diagnostics: CompileDiagnostic[] = []
  const seenOversized = new Set<string>()

  for (const page of renderedHtmlPages) {
    const file = entryByHtml.get(page.htmlFileName) ?? page.htmlFileName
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
                bundle,
                publicDir: resolvedConfig.publicDir,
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
    parser.end(page.finalHtml)
  }

  if (diagnostics.length === 0) return
  for (const diag of diagnostics) pluginOptions?.onDiagnostic?.(diag)
  const firstError = diagnostics.find((d) => d.severity === 'error')
  if (firstError) throw new VueStaticCompileError(firstError)
  for (const diag of diagnostics) {
    resolvedConfig.logger.warn(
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
