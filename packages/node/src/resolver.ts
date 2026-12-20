import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
import path from 'node:path'
import {
  isStaticAssetPath,
  type CompilePageCache,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { ResolverFactory } from 'oxc-resolver'
import type { LocalModuleCompileCache } from './rewrite-imports.js'
import type { NodeResolverOptions } from './types.js'
import {
  allocateCacheEpoch,
  clearCjsRequireCache,
  compileTsToDataUrl,
  isRecord,
  loadCjsModuleWithTracking,
  toEsmImportHref,
  type CompiledTsUrlEntry,
} from './utils/ts-data.js'

export { allocateCacheEpoch, clearCjsRequireCache }

const LOCAL_EXTENSIONS = ['.vue', '.ts', '.mts', '.mjs', '.js', '.cjs', '.json']
const NODE_PKG_EXTENSIONS = ['.mjs', '.js', '.cjs', '.json', '.node']
const EXTENSION_ALIAS: Record<string, string[]> = {
  '.js': ['.js', '.ts', '.mts'],
  '.mjs': ['.mjs', '.mts'],
}
const WORKSPACE_CONDITIONS = [
  'source',
  'browser',
  'development',
  'import',
  'module',
  'node',
  'style',
  'default',
]
const NODE_PKG_CONDITIONS = ['import', 'node', 'default']
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const DECL_EXT_RE = /\.d\.[cm]?ts$/i
const RELATIVE_SPEC_RE = /^\.\.?(?:\/|$)/

export interface ActiveCompileContext {
  rootPrefix: string
  epoch: number
  usedFiles: Set<string>
  cjsFiles?: Set<string>
}

export const compileContextStorage = new AsyncLocalStorage<ActiveCompileContext>()

export interface NodeResolverCaches {
  files: Map<string, string>
  compileCaches?: WeakMap<StaticDataResolver, CompilePageCache>
  resolvers?: Map<string, StaticDataResolver>
  localModules?: LocalModuleCompileCache
  cjsFiles?: Set<string>
  epoch?: number
}

interface CachedStaticDataEntry {
  exports: Record<string, unknown>
  deps: Set<string>
}

type ResolveAssetUrlFn = NonNullable<NodeResolverOptions['resolveAssetUrl']>
const resolveAssetUrlIds = new WeakMap<ResolveAssetUrlFn, number>()
let nextResolveAssetUrlId = 0

function getResolveAssetUrlId(fn?: ResolveAssetUrlFn): number {
  if (!fn) return 0
  let id = resolveAssetUrlIds.get(fn)
  if (id === undefined) {
    id = ++nextResolveAssetUrlId
    resolveAssetUrlIds.set(fn, id)
  }
  return id
}

function buildResolverCacheKey(
  rootDir: string,
  alias?: Record<string, string>,
  resolveAssetUrl?: ResolveAssetUrlFn,
): string {
  const hookId = getResolveAssetUrlId(resolveAssetUrl)
  const sorted = alias
    ? JSON.stringify(Object.entries(alias).sort(([a], [b]) => a.localeCompare(b)))
    : ''
  return `${rootDir}\0${sorted}\0${hookId}`
}

function getFileMtimeToken(filePath: string): string {
  try {
    return String(Math.trunc(fs.statSync(filePath).mtimeMs))
  } catch {
    return '0'
  }
}

function isBareOrSubpathSpecifier(specifier: string): boolean {
  return (
    specifier.length > 0 &&
    !RELATIVE_SPEC_RE.test(specifier) &&
    !specifier.startsWith('/') &&
    !path.isAbsolute(specifier) &&
    !specifier.includes(':')
  )
}

function tryRealpath(filePath: string): string {
  try {
    return fs.realpathSync(filePath)
  } catch {
    return filePath
  }
}

function toModuleExports(loaded: unknown): Record<string, unknown> {
  return isRecord(loaded) ? { ...loaded } : { default: loaded }
}

function buildNodeAliases(
  rootDir: string,
  rawAlias?: Record<string, string>,
): Record<string, string[]> {
  const entries = Object.entries(rawAlias ?? {})
    .filter(([find]) => find.length > 0)
    .sort((a, b) => b[0].length - a[0].length)

  const aliasMap: Record<string, string[]> = {}
  let hasAtAlias = false

  for (const [find, replacement] of entries) {
    if (find === '@' || find === '@/') hasAtAlias = true
    const absTarget = path.resolve(rootDir, replacement)
    const isTrailingSlash = find.endsWith('/')
    const key = isTrailingSlash ? `${find}*` : find
    const target = isTrailingSlash ? path.join(absTarget, '*') : absTarget
    const existing = aliasMap[key]
    if (existing) existing.push(target)
    else aliasMap[key] = [target]
  }

  if (!hasAtAlias) {
    aliasMap['@/*'] = [path.join(rootDir, 'src', '*')]
  }

  return aliasMap
}

function resolveFromDirs(
  resolver: ResolverFactory,
  importerDir: string,
  rootDir: string,
  specifier: string,
): string | null {
  const first = resolver.sync(importerDir, specifier)
  if (first.path) return first.path
  if (importerDir !== rootDir) {
    const fallback = resolver.sync(rootDir, specifier)
    if (fallback.path) return fallback.path
  }
  return null
}

export function createNodeResolverWithCaches(
  options: NodeResolverOptions = {},
  caches?: NodeResolverCaches,
): StaticDataResolver {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const defaultRootPrefix = options.rootPrefix ?? './'
  const defaultEpoch = allocateCacheEpoch()
  const resolverKey = caches?.resolvers
    ? buildResolverCacheKey(rootDir, options.alias, options.resolveAssetUrl)
    : null
  if (resolverKey) {
    const cached = caches!.resolvers!.get(resolverKey)
    if (cached) return cached
  }

  const localResolver = new ResolverFactory({
    symlinks: false,
    extensions: LOCAL_EXTENSIONS,
    extensionAlias: EXTENSION_ALIAS,
    conditionNames: WORKSPACE_CONDITIONS,
    mainFields: ['module', 'main'],
    roots: [rootDir],
    preferAbsolute: true,
    builtinModules: true,
    alias: buildNodeAliases(rootDir, options.alias),
  })
  const barePkgResolver = new ResolverFactory({
    extensions: NODE_PKG_EXTENSIONS,
    conditionNames: NODE_PKG_CONDITIONS,
    mainFields: ['module', 'main'],
    builtinModules: true,
  })
  const resolveImportCache = new Map<string, string | null>()
  const dataCache = new Map<string, Promise<CachedStaticDataEntry>>()
  const compiledUrls = new Map<string, CompiledTsUrlEntry>()

  const readFile = (filePath: string): string => {
    const absPath = path.resolve(filePath)
    let content: string
    if (caches?.files.has(absPath)) {
      content = caches.files.get(absPath)!
    } else {
      content = fs.readFileSync(absPath, 'utf-8')
      caches?.files.set(absPath, content)
    }
    compileContextStorage.getStore()?.usedFiles.add(absPath)
    return content
  }

  const readBinaryFile = (filePath: string): Uint8Array => {
    const absPath = path.resolve(filePath)
    const buf = fs.readFileSync(absPath)
    compileContextStorage.getStore()?.usedFiles.add(absPath)
    return buf
  }

  const resolveImportUncached = (specifier: string, importerDir: string): string | null => {
    if (RELATIVE_SPEC_RE.test(specifier)) {
      const resolved = localResolver.sync(importerDir, specifier).path ?? null
      return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
    }
    const resolved = resolveFromDirs(localResolver, importerDir, rootDir, specifier)
    if (!resolved || DECL_EXT_RE.test(resolved)) return null
    if (NODE_MODULES_RE.test(resolved)) {
      const ext = path.extname(resolved).toLowerCase()
      return ext === '.vue' || ext === '.css' || isStaticAssetPath(resolved)
        ? tryRealpath(resolved)
        : null
    }
    return resolved
  }

  const resolveImport = (specifier: string, importer: string): string | null => {
    if (!specifier) return null
    const importerDir = path.dirname(path.resolve(importer))
    const key = `${importerDir}\0${specifier}`
    if (resolveImportCache.has(key)) return resolveImportCache.get(key)!
    const result = resolveImportUncached(specifier, importerDir)
    resolveImportCache.set(key, result)
    return result
  }

  const resolveBarePackage = (specifier: string, importer: string): string | null => {
    if (!isBareOrSubpathSpecifier(specifier)) return null
    const resolved = resolveFromDirs(
      barePkgResolver,
      path.dirname(path.resolve(importer)),
      rootDir,
      specifier,
    )
    return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
  }

  const loadCjs = (absPath: string, deps: Set<string>): unknown =>
    loadCjsModuleWithTracking(
      absPath,
      tryRealpath,
      caches?.cjsFiles ?? compileContextStorage.getStore()?.cjsFiles,
      deps,
    )

  const loadModuleUncached = async (
    absPath: string,
    rootPrefix: string,
    epoch: number,
  ): Promise<CachedStaticDataEntry> => {
    const ext = path.extname(absPath).toLowerCase()
    if (ext === '.vue') {
      throw new Error(
        `Refusing to execute .vue file "${absPath}" as static data. Browser scripts are never executed at build or render time.`,
      )
    }
    if (ext === '.json') {
      const parsed: unknown = JSON.parse(readFile(absPath))
      const exports = isRecord(parsed) ? { ...parsed, default: parsed } : { default: parsed }
      return { exports, deps: new Set([absPath]) }
    }
    if (ext === '.cjs') {
      const deps = new Set<string>()
      const loaded = loadCjs(absPath, deps)
      const exports = isRecord(loaded) ? { ...loaded, default: loaded } : { default: loaded }
      return { exports, deps }
    }
    if (ext === '.ts' || ext === '.mts') {
      const { dataUrl, usedLocalRewrite, deps } = compileTsToDataUrl(absPath, {
        resolveImport,
        resolveBarePackage,
        readFile,
        readBinaryFile,
        loadCjs,
        resolveAssetUrl: options.resolveAssetUrl,
        rootPrefix,
        epoch,
        mtimeToken: getFileMtimeToken,
        compiledUrls: caches ? compiledUrls : new Map(),
        inProgress: new Set(),
      })
      try {
        return { exports: toModuleExports(await import(dataUrl)), deps }
      } catch (err) {
        if (!usedLocalRewrite) {
          const href = toEsmImportHref(absPath, getFileMtimeToken(absPath), epoch)
          return { exports: toModuleExports(await import(href)), deps }
        }
        throw err
      }
    }
    if (ext === '.js' || ext === '.mjs') {
      const href = toEsmImportHref(absPath, getFileMtimeToken(absPath), epoch)
      return { exports: toModuleExports(await import(href)), deps: new Set([absPath]) }
    }
    throw new Error(
      `The Node.js resolver cannot load "${absPath}" directly (supported static data formats: .json, .ts, .mts, .js, .mjs, .cjs).`,
    )
  }

  const loadStaticData = async (filePath: string): Promise<Record<string, unknown>> => {
    const absPath = path.resolve(filePath)
    const store = compileContextStorage.getStore()
    const rootPrefix = store?.rootPrefix ?? defaultRootPrefix
    const epoch = caches?.epoch ?? store?.epoch ?? defaultEpoch
    const cacheKey = options.resolveAssetUrl ? `${absPath}\0${rootPrefix}` : absPath

    let promise = caches ? dataCache.get(cacheKey) : undefined
    if (!promise) {
      promise = loadModuleUncached(absPath, rootPrefix, epoch)
      if (caches) {
        dataCache.set(cacheKey, promise)
        promise.catch(() => {
          if (dataCache.get(cacheKey) === promise) dataCache.delete(cacheKey)
        })
      }
    }
    const entry = await promise
    if (store) {
      for (const dep of entry.deps) store.usedFiles.add(dep)
    }
    return { ...entry.exports }
  }

  const resolver: StaticDataResolver = {
    resolveImport,
    readFile,
    readBinaryFile,
    loadStaticData,
    ...(options.resolveAssetUrl ? { resolveAssetUrl: options.resolveAssetUrl } : {}),
  }
  if (resolverKey) caches!.resolvers!.set(resolverKey, resolver)
  return resolver
}

export function createNodeResolver(options: NodeResolverOptions = {}): StaticDataResolver {
  return createNodeResolverWithCaches(options)
}
