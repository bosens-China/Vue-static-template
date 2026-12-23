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
): string | null {
  const visited: string[] = []
  let dir = startDir
  while (true) {
    if (cache.has(dir)) {
      const hit = cache.get(dir) ?? null
      for (const v of visited) cache.set(v, hit)
      return hit
    }
    visited.push(dir)
    const pkgJson = path.join(dir, 'package.json')
    if (fs.existsSync(pkgJson) && hasPackageName(pkgJson)) {
      for (const v of visited) cache.set(v, dir)
      return dir
    }
    const parent = path.dirname(dir)
    if (parent === dir) {
      for (const v of visited) cache.set(v, null)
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
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  const rootDir = path.resolve(options.root)
  const { stringAliases, regexAliases } = partitionViteAliases(rootDir, options.aliases)
  const resolveImportCache = new Map<string, string | null>()
  const resolveTypeImportCache = new Map<string, string | null>()
  const pkgRootCache = new Map<string, string | null>()
  const pendingStaticData = new Map<string, Promise<Record<string, unknown>>>()
  const isSamePackageAsImporter = (importerDir: string, realResolved: string): boolean => {
    const importerPkg = findEnclosingPackageRoot(tryRealpath(importerDir), pkgRootCache)
    if (!importerPkg) return false
    return importerPkg === findEnclosingPackageRoot(path.dirname(realResolved), pkgRootCache)
  }

  const oxcResolver = new ResolverFactory({
    symlinks: false,
    extensions: RESOLVE_EXTENSIONS,
    extensionAlias: EXTENSION_ALIAS,
    conditionNames: WORKSPACE_CONDITIONS,
    mainFields: ['module', 'main'],
    roots: [rootDir],
    preferAbsolute: true,
    builtinModules: true,
    alias: stringAliases,
  })
  const oxcTypeResolver = new ResolverFactory({
    symlinks: false,
    extensions: TYPE_RESOLVE_EXTENSIONS,
    extensionAlias: TYPE_EXTENSION_ALIAS,
    conditionNames: TYPE_RESOLVE_CONDITIONS,
    mainFields: ['types', 'typings', 'module', 'main'],
    roots: [rootDir],
    preferAbsolute: true,
    builtinModules: true,
    alias: stringAliases,
  })

  const resolveImportUncached = (specifier: string, importerDir: string): string | null => {
    for (const { find, replacement } of regexAliases) {
      find.lastIndex = 0
      if (!find.test(specifier)) continue
      find.lastIndex = 0
      const replaced = specifier.replace(find, replacement)
      const candidate = path.isAbsolute(replaced)
        ? path.resolve(replaced)
        : path.resolve(rootDir, replaced)
      const matched = oxcResolver.sync(importerDir, candidate).path ?? null
      if (matched && !DECL_EXT_RE.test(matched)) {
        if (!NODE_MODULES_RE.test(matched)) return matched
        const ext = path.extname(matched).toLowerCase()
        const realMatched = tryRealpath(matched)
        if (
          ext === '.vue' ||
          ext === '.css' ||
          isStaticAssetPath(matched) ||
          isSamePackageAsImporter(importerDir, realMatched)
        ) {
          return realMatched
        }
      }
    }

    if (isRelativeSpecifier(specifier)) {
      const resolved = oxcResolver.sync(importerDir, specifier).path ?? null
      return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
    }

    const first = oxcResolver.sync(importerDir, specifier)
    const resolved =
      first.path ??
      (importerDir !== rootDir ? oxcResolver.sync(rootDir, specifier).path : undefined)
    if (!resolved || DECL_EXT_RE.test(resolved)) return null
    if (NODE_MODULES_RE.test(resolved)) {
      const ext = path.extname(resolved).toLowerCase()
      const realResolved = tryRealpath(resolved)
      return ext === '.vue' ||
        ext === '.css' ||
        isStaticAssetPath(resolved) ||
        isSamePackageAsImporter(importerDir, realResolved)
        ? realResolved
        : null
    }
    return resolved
  }

  return {
    resolveImport(specifier: string, importer: string): string | null {
      if (!specifier) return null
      const importerDir = path.dirname(path.resolve(importer))
      const cacheKey = `${importerDir}\0${specifier}`
      if (resolveImportCache.has(cacheKey)) {
        return resolveImportCache.get(cacheKey) ?? null
      }
      const resolved = resolveImportUncached(specifier, importerDir)
      resolveImportCache.set(cacheKey, resolved)
      return resolved
    },

    resolveTypeImport(specifier: string, importer: string): string | null {
      if (!specifier) return null
      const importerDir = path.dirname(path.resolve(importer))
      const cacheKey = `${importerDir}\0${specifier}`
      if (resolveTypeImportCache.has(cacheKey)) {
        return resolveTypeImportCache.get(cacheKey) ?? null
      }
      let resolved: string | null = null
      for (const { find, replacement } of regexAliases) {
        find.lastIndex = 0
        if (!find.test(specifier)) continue
        find.lastIndex = 0
        const replaced = specifier.replace(find, replacement)
        const candidate = path.isAbsolute(replaced)
          ? path.resolve(replaced)
          : path.resolve(rootDir, replaced)
        const hit = oxcTypeResolver.sync(importerDir, candidate).path ?? null
        if (hit) {
          resolved = NODE_MODULES_RE.test(hit) ? tryRealpath(hit) : hit
          break
        }
      }
      if (!resolved) {
        const hit = isRelativeSpecifier(specifier)
          ? (oxcTypeResolver.sync(importerDir, specifier).path ?? null)
          : (oxcTypeResolver.sync(importerDir, specifier).path ??
            (importerDir !== rootDir
              ? (oxcTypeResolver.sync(rootDir, specifier).path ?? null)
              : null))
        if (hit) resolved = NODE_MODULES_RE.test(hit) ? tryRealpath(hit) : hit
      }
      resolveTypeImportCache.set(cacheKey, resolved)
      return resolved
    },

    resolvePackageEntry(specifier: string, importer: string): string | null {
      const importerDir = path.dirname(path.resolve(importer))
      const entry =
        oxcResolver.sync(importerDir, specifier).path ?? oxcResolver.sync(rootDir, specifier).path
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
