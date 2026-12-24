import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../../diagnostics/index.js'
import { normalizeFsPath } from '../../../path-utils.js'
import type { VueStaticPluginOptions } from '../../../types.js'

export const DEFAULT_LARGE_IMAGE_BYTES = 500 * 1024

const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|bmp|webp|avif|svg|ico)$/i
const SKIP_DIRS = new Set(['node_modules', '.git', '.vite', '.vue-static', 'coverage', 'dist'])
const RASTER_EXT_RE = /\.(?:png|jpe?g|gif|bmp)$/i

export interface LargeImageHit {
  /** Output-relative file name (bundle/public) or project-relative path (src). */
  fileName: string
  /** Absolute source path when known (used as the diagnostic `file`). */
  absPath?: string
  bytes: number
}

export function isImageFileName(fileName: string): boolean {
  return IMAGE_EXT_RE.test(fileName)
}

export function formatImageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function resolveLargeImageThreshold(options?: VueStaticPluginOptions): number {
  const value = options?.largeImageThreshold
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_LARGE_IMAGE_BYTES
}

function buildHint(fileName: string): string {
  const format = RASTER_EXT_RE.test(fileName)
    ? 'Compress it or convert it to WebP/AVIF'
    : 'Optimize it (e.g. with svgo) or replace it with a smaller asset'
  return `${format}, set explicit width/height on the <img> to avoid layout shift, and add loading="lazy" for below-the-fold images. Raise \`largeImageThreshold\` or set diagnostics.rules.LARGE_IMAGE_ASSET to 'off' to silence this.`
}

export function createLargeImageDiagnostic(
  hit: LargeImageHit,
  thresholdBytes: number,
  severity: 'error' | 'warn',
): CompileDiagnostic {
  return enrichCompileDiagnostic({
    code: 'LARGE_IMAGE_ASSET',
    severity,
    file: hit.absPath ?? hit.fileName,
    message: `Image "${hit.fileName}" is ${formatImageBytes(hit.bytes)}, exceeding the ${formatImageBytes(thresholdBytes)} threshold.`,
    hint: buildHint(hit.fileName),
  })
}

export function collectBundleImageHits(
  bundle: Record<string, { type: string; source?: string | Uint8Array }>,
  extraAssets: Iterable<{ fileName: string; source: string | Uint8Array }>,
  thresholdBytes: number,
): LargeImageHit[] {
  const hits = new Map<string, LargeImageHit>()
  const consider = (fileName: string, source: string | Uint8Array | undefined): void => {
    if (source === undefined || !isImageFileName(fileName)) return
    const bytes = typeof source === 'string' ? Buffer.byteLength(source) : source.byteLength
    if (bytes > thresholdBytes) hits.set(fileName, { fileName, bytes })
  }
  for (const [key, item] of Object.entries(bundle)) {
    if (item.type === 'asset') consider(key, item.source)
  }
  for (const asset of extraAssets) consider(asset.fileName, asset.source)
  return [...hits.values()]
}

export function scanImageDir(
  dir: string | false | undefined,
  labelRoot: string,
  thresholdBytes: number,
): LargeImageHit[] {
  const hits: LargeImageHit[] = []
  if (!dir || !fs.existsSync(dir)) return hits
  const walk = (current: string): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(full)
      } else if (entry.isFile() && isImageFileName(entry.name)) {
        let bytes: number
        try {
          bytes = fs.statSync(full).size
        } catch {
          continue
        }
        if (bytes > thresholdBytes) {
          hits.push({
            fileName: normalizeFsPath(path.relative(labelRoot, full)),
            absPath: full,
            bytes,
          })
        }
      }
    }
  }
  walk(dir)
  return hits.sort((a, b) => a.fileName.localeCompare(b.fileName))
}

function isInsideDir(dir: string, targetPath: string): boolean {
  const normDir = normalizeFsPath(path.resolve(dir))
  const normTarget = normalizeFsPath(path.resolve(targetPath))
  return normTarget.startsWith(`${normDir}/`)
}

function collectReferencedSrcImageHits(
  srcDir: string,
  publicDir: string | false | undefined,
  labelRoot: string,
  thresholdBytes: number,
  referencedSrcImages: ReadonlySet<string>,
): LargeImageHit[] {
  const hits: LargeImageHit[] = []
  const seen = new Set<string>()
  for (const rawPath of referencedSrcImages) {
    const abs = path.resolve(rawPath)
    const norm = normalizeFsPath(abs)
    if (seen.has(norm) || !isImageFileName(norm)) continue
    seen.add(norm)
    if (!isInsideDir(srcDir, abs)) continue
    if (publicDir && isInsideDir(publicDir, abs)) continue
    try {
      const stat = fs.statSync(abs)
      if (!stat.isFile() || stat.size <= thresholdBytes) continue
      hits.push({
        fileName: normalizeFsPath(path.relative(labelRoot, abs)),
        absPath: abs,
        bytes: stat.size,
      })
    } catch {
      // ignore missing/unreadable file
    }
  }
  return hits.sort((a, b) => a.fileName.localeCompare(b.fileName))
}

/**
 * Scans `publicDir` (copied verbatim to `dist/`) and referenced `<root>/src` images
 * for oversized assets (used by `checkSite({ full: true })`).
 */
export function scanProjectLargeImages(params: {
  root: string
  publicDir: string | false | undefined
  thresholdBytes: number
  referencedSrcImages?: ReadonlySet<string>
}): CompileDiagnostic[] {
  const { root, publicDir, thresholdBytes, referencedSrcImages } = params
  const srcDir = path.join(root, 'src')
  const publicHits = scanImageDir(publicDir, root, thresholdBytes)
  const srcHits =
    referencedSrcImages !== undefined
      ? collectReferencedSrcImageHits(srcDir, publicDir, root, thresholdBytes, referencedSrcImages)
      : scanImageDir(srcDir, root, thresholdBytes)
  const hits = [...publicHits, ...srcHits]
  return hits.map((hit) => createLargeImageDiagnostic(hit, thresholdBytes, 'warn'))
}

/** Reports oversized emitted bundle images and `public/` images after `vite build`. */
export function reportLargeImageAssets(params: {
  bundle: Record<string, { type: string; source?: string | Uint8Array }>
  extraAssets: Iterable<{ fileName: string; source: string | Uint8Array }>
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
}): void {
  const { bundle, extraAssets, resolvedConfig, pluginOptions } = params
  const severity = resolveDiagnosticSeverity('LARGE_IMAGE_ASSET', 'warn', pluginOptions)
  if (severity === 'off') return
  const thresholdBytes = resolveLargeImageThreshold(pluginOptions)
  const hits = collectBundleImageHits(bundle, extraAssets, thresholdBytes)
  const seen = new Set(hits.map((h) => h.fileName))
  for (const hit of scanImageDir(
    resolvedConfig.publicDir,
    resolvedConfig.publicDir || '',
    thresholdBytes,
  )) {
    if (!seen.has(hit.fileName)) hits.push(hit)
  }
  if (hits.length === 0) return
  const diagnostics = hits.map((hit) => createLargeImageDiagnostic(hit, thresholdBytes, severity))
  for (const diag of diagnostics) pluginOptions?.onDiagnostic?.(diag)
  if (severity === 'error') throw new VueStaticCompileError(diagnostics[0]!)
  for (const diag of diagnostics) {
    resolvedConfig.logger.warn(
      `[vite-plugin-vue-static] [LARGE_IMAGE_ASSET] ${diag.message}\n  Hint: ${diag.hint}`,
    )
  }
}
