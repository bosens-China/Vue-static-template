import fs from 'node:fs'
import path from 'node:path'
import { encodeDataUri, type StaticAssetResolveOptions } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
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

const LOCAL_SCRIPT_EXT_RE = /\.[cm]?[jt]s$/i
const VITE_ASSET_QUERY_RE = /[?&](?:raw|url|inline)\b/
const VITE_RAW_QUERY_RE = /[?&]raw\b/
const NODE_MODULES_PKG_RE =
  /node_modules[/\\](?:\.pnpm[/\\][^/\\]+[/\\]node_modules[/\\])?((?:@[^/\\]+[/\\])?[^/\\]+)/

export function resolveVendorChunkName(
  moduleId: string,
  virtualPrefix: string,
  knownVendorByPath: ReadonlyMap<string, string>,
  isReactivity: (id: string, known: ReadonlyMap<string, string>) => boolean,
  reactivityPkg: string,
): string | null {
  if (moduleId.startsWith(virtualPrefix)) return null
  if (moduleId.includes('__vite-browser-external')) return 'browser-external'
  if (moduleId.startsWith('\0')) return null
  const isAssetQuery = VITE_ASSET_QUERY_RE.test(moduleId)
  if (isAssetQuery && !VITE_RAW_QUERY_RE.test(moduleId)) return null
  const suffix = isAssetQuery ? '-raw' : ''
  const cleanId = normalizeFsPath(moduleId.split('?')[0] ?? moduleId)
  if (cleanId.endsWith('.html') || cleanId.endsWith('.css')) return null
  if (isReactivity(cleanId, knownVendorByPath)) return `reactivity${suffix}`
  const known = knownVendorByPath.get(cleanId)
  if (known) return `${known}${suffix}`
  const nmMatch = NODE_MODULES_PKG_RE.exec(cleanId)
  if (nmMatch?.[1]) return `${nmMatch[1].replace(/\\/g, '/')}${suffix}`
  for (const [entryPath, groupName] of knownVendorByPath.entries()) {
    if (groupName === 'reactivity' || groupName === reactivityPkg) continue
    const dir = entryPath.slice(0, entryPath.lastIndexOf('/') + 1)
    if (dir && cleanId.startsWith(dir)) return `${groupName}${suffix}`
  }
  return null
}

export function resolveTransitiveLocalUtilChunk(
  moduleId: string,
  virtualPrefix: string,
  localModuleNameByPath: Map<string, string>,
): string | null {
  if (
    moduleId.startsWith(virtualPrefix) ||
    moduleId.startsWith('\0') ||
    VITE_ASSET_QUERY_RE.test(moduleId)
  ) {
    return null
  }
  const cleanId = normalizeFsPath(moduleId.split('?')[0] ?? moduleId)
  if (cleanId.includes('/node_modules/') || !LOCAL_SCRIPT_EXT_RE.test(cleanId)) return null
  const resolved = normalizeFsPath(path.resolve(cleanId))
  const existing = localModuleNameByPath.get(cleanId) ?? localModuleNameByPath.get(resolved)
  if (existing) return existing
  const usedNames = new Set(localModuleNameByPath.values())
  const rawBase = path.basename(cleanId, path.extname(cleanId))
  const kebab = rawBase
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .toLowerCase()
  let candidate = `assets/js/utils/${kebab || 'module'}`
  let suffix = 2
  while (usedNames.has(candidate)) {
    candidate = `assets/js/utils/${kebab || 'module'}-${suffix++}`
  }
  localModuleNameByPath.set(resolved, candidate)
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

    const key = normalizeFsPath(absPath)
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
