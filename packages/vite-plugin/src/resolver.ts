import fs from 'node:fs'
import path from 'node:path'
import { isStaticAssetPath, type StaticDataResolver } from '@vue-static-template/core'
import { ResolverFactory } from 'oxc-resolver'
import type { Alias, ViteDevServer } from 'vite'
import {
  createSharedModuleRunner,
  importEsmModule,
  loadViaDevServer,
  withEsmModule,
  type ModuleLoader,
  type SharedModuleRunner,
} from './dev/module-runner.js'
import { normalizeFsPath } from './path-utils.js'

export {
  createSharedModuleRunner,
  importEsmModule,
  withEsmModule,
  type ModuleLoader,
  type SharedModuleRunner,
}

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.mts', '.js', '.mjs', '.cjs', '.json']
const TYPE_RESOLVE_EXTENSIONS = [
  '.d.ts',
  '.d.mts',
  '.d.cts',
  '.ts',
  '.mts',
  '.cts',
  '.vue',
  '.js',
  '.mjs',
  '.cjs',
]
const EXTENSION_ALIAS: Record<string, string[]> = {
  '.js': ['.js', '.ts', '.mts'],
  '.mjs': ['.mjs', '.mts'],
}
const TYPE_EXTENSION_ALIAS: Record<string, string[]> = {
  '.js': ['.d.ts', '.ts', '.mts', '.js'],
  '.mjs': ['.d.mts', '.mts', '.mjs'],
  '.cjs': ['.d.cts', '.cts', '.cjs'],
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
const TYPE_RESOLVE_CONDITIONS = ['types', 'source', 'import', 'module', 'node', 'default']
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const DECL_EXT_RE = /\.d\.[cm]?ts$/i

interface RegexAliasEntry {
  find: RegExp
  replacement: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRelativeSpecifier(specifier: string): boolean {
  return (
    specifier === '.' ||
    specifier === '..' ||
    specifier.startsWith('./') ||
    specifier.startsWith('../')
  )
}

function tryRealpath(filePath: string): string {
  try {
    return fs.realpathSync(filePath)
  } catch {
    return filePath
  }
}

function hasPackageName(pkgJsonPath: string): boolean {
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8')) as { name?: unknown }
    return typeof parsed.name === 'string' && parsed.name.trim().length > 0
  } catch {
    return false
  }
}

function findEnclosingPackageRoot(
  startDir: string,
  cache: Map<string, string | null>,
  cacheMissing = true,
  validateCachedPaths = false,
): string | null {
  const visited: string[] = []
  let dir = startDir
  while (true) {
    if (cache.has(dir)) {
      const hit = cache.get(dir) ?? null
      if (hit === null || !validateCachedPaths || fs.existsSync(path.join(hit, 'package.json'))) {
        if (hit !== null || cacheMissing) {
          for (const v of visited) cache.set(v, hit)
        }
        return hit
      }
      cache.delete(dir)
    }
    visited.push(dir)
    const pkgJson = path.join(dir, 'package.json')
    if (fs.existsSync(pkgJson) && hasPackageName(pkgJson)) {
      for (const v of visited) cache.set(v, dir)
      return dir
    }
    const parent = path.dirname(dir)
    if (parent === dir) {
      if (cacheMissing) {
        for (const v of visited) cache.set(v, null)
      }
      return null
    }
    dir = parent
  }
}

function partitionViteAliases(
  rootDir: string,
  aliases?: readonly Alias[],
): { stringAliases: Record<string, string[]>; regexAliases: RegexAliasEntry[] } {
  const stringEntries: Array<{ find: string; replacement: string }> = []
  const regexAliases: RegexAliasEntry[] = []
  let hasAtAlias = false

  for (const entry of aliases ?? []) {
    if (typeof entry.find === 'string') {
      if (!entry.find) continue
      if (entry.find === '@' || entry.find === '@/') hasAtAlias = true
      stringEntries.push({ find: entry.find, replacement: entry.replacement })
    } else if (entry.find instanceof RegExp) {
      regexAliases.push({ find: entry.find, replacement: entry.replacement })
    }
  }

  stringEntries.sort((a, b) => b.find.length - a.find.length)

  const stringAliases: Record<string, string[]> = {}
  for (const { find, replacement } of stringEntries) {
    const absReplacement = path.isAbsolute(replacement)
      ? replacement
      : path.resolve(rootDir, replacement)
    const isTrailingSlash = find.endsWith('/')
    const key = isTrailingSlash ? `${find}*` : find
    const target = isTrailingSlash ? path.join(absReplacement, '*') : absReplacement
    const existing = stringAliases[key]
    if (existing) existing.push(target)
    else stringAliases[key] = [target]
  }

  if (!hasAtAlias) {
    stringAliases['@/*'] = [path.join(rootDir, 'src', '*')]
  }

  return { stringAliases, regexAliases }
}

export interface ResolverOptions {
  root: string
  aliases?: readonly Alias[]
  getServer?: () => ViteDevServer | undefined
  moduleCache?: Map<string, Record<string, unknown>>
  loadModule?: ModuleLoader
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolvePublicAsset?: StaticDataResolver['resolvePublicAsset']
  resolveImageDimensions?: StaticDataResolver['resolveImageDimensions']
  cacheMissing?: boolean
  validateCachedPaths?: boolean
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  const rootDir = path.resolve(options.root)
  const cacheMissing = options.cacheMissing !== false
  const validateCachedPaths = options.validateCachedPaths === true
  const { stringAliases, regexAliases } = partitionViteAliases(rootDir, options.aliases)
  const pkgRootCache = new Map<string, string | null>()
  const pendingStaticData = new Map<string, Promise<Record<string, unknown>>>()
  const findPkg = (dir: string) =>
    findEnclosingPackageRoot(dir, pkgRootCache, cacheMissing, validateCachedPaths)
  const isSamePackageAsImporter = (importerDir: string, realResolved: string): boolean => {
    const importerPkg = findPkg(tryRealpath(importerDir))
    return importerPkg !== null && importerPkg === findPkg(path.dirname(realResolved))
  }

  const sharedOxc = {
    symlinks: false,
    roots: [rootDir],
    preferAbsolute: true,
    builtinModules: true,
    alias: stringAliases,
  }
  const importSlot = {
    cache: new Map<string, string | null>(),
    factory: new ResolverFactory({
      ...sharedOxc,
      extensions: RESOLVE_EXTENSIONS,
      extensionAlias: EXTENSION_ALIAS,
      conditionNames: WORKSPACE_CONDITIONS,
      mainFields: ['module', 'main'],
    }),
    dirty: false,
  }
  const typeSlot = {
    cache: new Map<string, string | null>(),
    factory: new ResolverFactory({
      ...sharedOxc,
      extensions: TYPE_RESOLVE_EXTENSIONS,
      extensionAlias: TYPE_EXTENSION_ALIAS,
      conditionNames: TYPE_RESOLVE_CONDITIONS,
      mainFields: ['types', 'typings', 'module', 'main'],
    }),
    dirty: false,
  }

  const acceptImportCandidate = (matched: string, importerDir: string): string | null => {
    if (DECL_EXT_RE.test(matched)) return null
    if (!NODE_MODULES_RE.test(matched)) return matched
    const ext = path.extname(matched).toLowerCase()
    const real = tryRealpath(matched)
    return ext === '.vue' ||
      ext === '.css' ||
      isStaticAssetPath(matched) ||
      isSamePackageAsImporter(importerDir, real)
      ? real
      : null
  }

  const resolveUncached = (
    specifier: string,
    importerDir: string,
    factory: ResolverFactory,
    accept: (matched: string, isRelative: boolean) => string | null,
  ): string | null => {
    for (const { find, replacement } of regexAliases) {
      find.lastIndex = 0
      if (!find.test(specifier)) continue
      find.lastIndex = 0
      const replaced = specifier.replace(find, replacement)
      const candidate = path.isAbsolute(replaced)
        ? path.resolve(replaced)
        : path.resolve(rootDir, replaced)
      const hit = factory.sync(importerDir, candidate).path ?? null
      const accepted = hit ? accept(hit, false) : null
      if (accepted) return accepted
    }
    const relative = isRelativeSpecifier(specifier)
    const hit = relative
      ? (factory.sync(importerDir, specifier).path ?? null)
      : (factory.sync(importerDir, specifier).path ??
        (importerDir !== rootDir ? (factory.sync(rootDir, specifier).path ?? null) : null))
    return hit ? accept(hit, relative) : null
  }

  const resolveCached = (
    slot: typeof importSlot,
    specifier: string,
    importer: string,
    accept: (matched: string, importerDir: string, isRelative: boolean) => string | null,
  ): string | null => {
    if (!specifier) return null
    const importerDir = path.dirname(path.resolve(importer))
    const key = `${importerDir}\0${specifier}`
    if (slot.cache.has(key)) {
      const hit = slot.cache.get(key) ?? null
      if (hit === null || !validateCachedPaths || fs.existsSync(hit)) return hit
      slot.cache.delete(key)
      slot.factory.clearCache()
      slot.dirty = false
    }
    const wasDirty = slot.dirty
    const run = () =>
      resolveUncached(specifier, importerDir, slot.factory, (m, rel) => accept(m, importerDir, rel))
    let resolved = run()
    if (resolved === null && !cacheMissing) {
      slot.factory.clearCache()
      slot.dirty = false
      if (wasDirty) {
        resolved = run()
        if (resolved === null) slot.factory.clearCache()
        else slot.dirty = true
      }
    } else {
      slot.dirty = true
    }
    if (resolved !== null || cacheMissing) slot.cache.set(key, resolved)
    return resolved
  }

  return {
    resolveImport(specifier: string, importer: string): string | null {
      return resolveCached(importSlot, specifier, importer, (hit, dir, rel) =>
        rel ? (DECL_EXT_RE.test(hit) ? null : hit) : acceptImportCandidate(hit, dir),
      )
    },

    resolveTypeImport(specifier: string, importer: string): string | null {
      return resolveCached(typeSlot, specifier, importer, (hit) =>
        NODE_MODULES_RE.test(hit) ? tryRealpath(hit) : hit,
      )
    },

    resolvePackageEntry(specifier: string, importer: string): string | null {
      const importerDir = path.dirname(path.resolve(importer))
      const entry =
        importSlot.factory.sync(importerDir, specifier).path ??
        importSlot.factory.sync(rootDir, specifier).path
      importSlot.dirty = true
      return entry && !DECL_EXT_RE.test(entry) ? tryRealpath(entry) : null
    },

    readFile(filePath: string): string {
      return fs.readFileSync(filePath, 'utf-8')
    },

    readBinaryFile(filePath: string): Uint8Array {
      return fs.readFileSync(filePath)
    },

    ...(options.resolveAssetUrl ? { resolveAssetUrl: options.resolveAssetUrl } : {}),
    ...(options.resolvePublicAsset ? { resolvePublicAsset: options.resolvePublicAsset } : {}),
    ...(options.resolveImageDimensions
      ? { resolveImageDimensions: options.resolveImageDimensions }
      : {}),

    async loadStaticData(filePath: string): Promise<Record<string, unknown>> {
      const ext = path.extname(filePath).toLowerCase()
      if (ext === '.vue') {
        throw new Error(
          `Refusing to execute .vue file "${filePath}" as static data. Browser scripts are never executed at build time.`,
        )
      }

      if (ext === '.json') {
        const raw = fs.readFileSync(filePath, 'utf-8')
        const parsed: unknown = JSON.parse(raw)
        if (isRecord(parsed)) {
          return { ...parsed, default: parsed }
        }
        return { default: parsed }
      }

      const absPath = path.resolve(filePath)
      const cacheKey = normalizeFsPath(absPath)
      const cached = options.moduleCache?.get(cacheKey) ?? options.moduleCache?.get(absPath)
      if (cached) return cached

      const inFlight = pendingStaticData.get(cacheKey)
      if (inFlight) return inFlight

      const load = async (): Promise<Record<string, unknown>> => {
        if (options.loadModule) {
          const loaded = await options.loadModule(absPath)
          options.moduleCache?.set(cacheKey, loaded)
          return loaded
        }
        const server = options.getServer?.()
        if (server) {
          const loaded = await loadViaDevServer(server, absPath)
          options.moduleCache?.set(cacheKey, loaded)
          return loaded
        }
        return importEsmModule(absPath, options.root, options.aliases, options.moduleCache)
      }

      const pending = load().finally(() => {
        if (pendingStaticData.get(cacheKey) === pending) {
          pendingStaticData.delete(cacheKey)
        }
      })
      pendingStaticData.set(cacheKey, pending)
      return pending
    },
  }
}
