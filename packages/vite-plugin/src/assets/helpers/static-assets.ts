import fs from 'node:fs'
import path from 'node:path'
import { encodeDataUri, type StaticAssetResolveOptions } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import type { AssetHashStrategy } from '../../types.js'
import { applyContentHash, resolveLayoutAssetFileName } from '../post-process.js'

export interface EmittedStaticAsset {
  fileName: string
  source: Uint8Array
}

export interface ViteAssetResolverOptions {
  resolvedConfig: ResolvedConfig
  hashStrategy: AssetHashStrategy
  emittedStaticAssets: Map<string, EmittedStaticAsset>
}

function normalizeAssetKey(filePath: string): string {
  const posix = path.resolve(filePath).replace(/\\/g, '/')
  return /^[A-Z]:\//.test(posix) ? `${posix[0]!.toLowerCase()}${posix.slice(1)}` : posix
}

function resolveInlineLimit(config: ResolvedConfig, filePath: string, bytes: Uint8Array): boolean {
  const limit = config.build.assetsInlineLimit
  if (typeof limit === 'function') {
    const custom = limit(filePath, Buffer.from(bytes))
    if (typeof custom === 'boolean') return custom
    return bytes.byteLength < 4096
  }
  const threshold = typeof limit === 'number' ? limit : 4096
  return threshold > 0 && bytes.byteLength < threshold
}

function allocateBuildAssetFileName(
  absPath: string,
  bytes: Uint8Array,
  hashStrategy: AssetHashStrategy,
  emittedStaticAssets: Map<string, EmittedStaticAsset>,
): string {
  const baseName = path.basename(absPath)
  const rawExt = path.extname(baseName)
  const rawStem = rawExt ? baseName.slice(0, -rawExt.length) : baseName
  const layoutLogical = resolveLayoutAssetFileName({ name: baseName }, 'none')
    .replace('[name]', rawStem)
    .replace('[extname]', rawExt)
  const hashed = hashStrategy === 'none' ? layoutLogical : applyContentHash(layoutLogical, bytes)

  const usedByFile = new Map<string, Uint8Array>()
  for (const entry of emittedStaticAssets.values()) {
    usedByFile.set(entry.fileName, entry.source)
  }
  const existingBytes = usedByFile.get(hashed)
  if (!existingBytes) {
    return hashed
  }
  if (hashStrategy !== 'none' && Buffer.compare(existingBytes, bytes) === 0) {
    return hashed
  }

  const ext = path.posix.extname(hashed)
  const stem = ext ? hashed.slice(0, -ext.length) : hashed
  let suffix = 2
  let candidate = `${stem}-${suffix}${ext}`
  while (usedByFile.has(candidate)) {
    const candidateBytes = usedByFile.get(candidate)
    if (hashStrategy !== 'none' && candidateBytes && Buffer.compare(candidateBytes, bytes) === 0) {
      return candidate
    }
    suffix++
    candidate = `${stem}-${suffix}${ext}`
  }
  return candidate
}

export function resolveCssPreprocessFile(
  root: string,
  fileName: string,
  sourceFile?: string,
): string {
  if (!sourceFile) return path.resolve(root, fileName)
  const resolved = path.resolve(sourceFile)
  return resolved.toLowerCase().endsWith('.css') ? resolved : `${resolved}.css`
}

export function createViteAssetUrlResolver(
  options: ViteAssetResolverOptions,
): (filePath: string, resolveOpts: StaticAssetResolveOptions) => string {
  const { resolvedConfig, hashStrategy, emittedStaticAssets } = options
  const rootDir = path.resolve(resolvedConfig.root)
  const isDev = resolvedConfig.command === 'serve'
  const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'

  return (filePath: string, resolveOpts: StaticAssetResolveOptions): string => {
    const absPath = path.resolve(filePath)
    const bytes = fs.readFileSync(absPath)

    if (resolveOpts.mode === 'inline') {
      return encodeDataUri(bytes, absPath)
    }

    if (isDev) {
      const rel = path.relative(rootDir, absPath).split(path.sep).join('/')
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
        return `${devBase}${rel}`
      }
      const fsPath = absPath.replace(/\\/g, '/').replace(/^\/+/, '')
      return `${devBase}@fs/${fsPath}`
    }

    if (resolveOpts.mode === 'asset' && resolveInlineLimit(resolvedConfig, absPath, bytes)) {
      return encodeDataUri(bytes, absPath)
    }

    const key = normalizeAssetKey(absPath)
    let entry = emittedStaticAssets.get(key)
    if (!entry) {
      const fileName = allocateBuildAssetFileName(absPath, bytes, hashStrategy, emittedStaticAssets)
      entry = { fileName, source: bytes }
      emittedStaticAssets.set(key, entry)
    }

    const prefix = resolveOpts.rootPrefix.endsWith('/')
      ? resolveOpts.rootPrefix
      : `${resolveOpts.rootPrefix}/`
    return `${prefix}${entry.fileName}`
  }
}
