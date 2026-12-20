import fs from 'node:fs'
import path from 'node:path'
import { isStaticAssetPath, type StaticDataResolver } from '@vue-static-template/core'
import { ResolverFactory } from 'oxc-resolver'
import {
  createServer,
  createServerModuleRunner,
  isRunnableDevEnvironment,
  runnerImport,
} from 'vite'
import type { Alias, RunnableDevEnvironment, ViteDevServer } from 'vite'

export type ModuleLoader = (filePath: string) => Promise<Record<string, unknown>>

export interface SharedModuleRunner {
  loadModule: ModuleLoader
  close: () => Promise<void>
}

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.mts', '.js', '.mjs', '.cjs', '.json']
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

function normalizeExports(rawExports: unknown): Record<string, unknown> {
  if (isRecord(rawExports)) {
    return { ...rawExports }
  }
  return { default: rawExports }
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

function buildRunnerAliases(root: string, aliases?: readonly Alias[]): Alias[] {
  const out: Alias[] = []
  let hasDefaultAtAlias = false

  if (aliases) {
    for (const entry of aliases) {
      if (entry.find === '@' || entry.find === '@/') {
        hasDefaultAtAlias = true
      }
      const replacement =
        typeof entry.find === 'string' && !path.isAbsolute(entry.replacement)
          ? path.resolve(root, entry.replacement)
          : entry.replacement
      out.push({ ...entry, replacement })
    }
  }

  if (!hasDefaultAtAlias) {
    out.push({ find: '@', replacement: path.resolve(root, 'src') })
  }

  return out
}

async function loadViaDevServer(
  server: ViteDevServer,
  absPath: string,
): Promise<Record<string, unknown>> {
  const ssrEnv = server.environments?.ssr
  const raw: unknown =
    ssrEnv && isRunnableDevEnvironment(ssrEnv)
      ? await ssrEnv.runner.import(absPath)
      : await server.ssrLoadModule(absPath)
  return normalizeExports(raw)
}

export function createSharedModuleRunner(options: {
  root: string
  aliases?: readonly Alias[]
  getServer?: () => ViteDevServer | undefined
}): SharedModuleRunner {
  type RunnerHandle = {
    server: ViteDevServer
    importModule: (absPath: string) => Promise<unknown>
  }
  let headlessPromise: Promise<RunnerHandle> | null = null

  const getHeadlessRunner = (): Promise<RunnerHandle> => {
    if (!headlessPromise) {
      headlessPromise = (async () => {
        const effectiveRoot = path.resolve(options.root)
        const runnerAliases = buildRunnerAliases(effectiveRoot, options.aliases)
        const server = await createServer({
          root: effectiveRoot,
          configFile: false,
          logLevel: 'silent',
          server: { middlewareMode: true, ws: false, hmr: false },
          optimizeDeps: { noDiscovery: true },
          resolve: { alias: runnerAliases },
        })
        const ssrEnv = server.environments.ssr
        if (ssrEnv && isRunnableDevEnvironment(ssrEnv)) {
          return { server, importModule: (id: string) => ssrEnv.runner.import(id) }
        }
        const runner = createServerModuleRunner(ssrEnv as RunnableDevEnvironment)
        return { server, importModule: (id: string) => runner.import(id) }
      })().catch((err) => {
        headlessPromise = null
        throw err
      })
    }
    return headlessPromise
  }

  return {
    async loadModule(filePath: string): Promise<Record<string, unknown>> {
      const absPath = path.resolve(filePath)
      const activeServer = options.getServer?.()
      if (activeServer) {
        return loadViaDevServer(activeServer, absPath)
      }
      const handle = await getHeadlessRunner()
      return normalizeExports(await handle.importModule(absPath))
    },

    async close(): Promise<void> {
      const pending = headlessPromise
      headlessPromise = null
      if (!pending) return
      const handle = await pending.catch(() => null)
      if (handle) {
        await handle.server.close()
      }
    },
  }
}

export async function withEsmModule<T>(
  filePath: string,
  root: string | undefined,
  aliases: readonly Alias[] | undefined,
  run: (mod: Record<string, unknown>) => Promise<T> | T,
): Promise<T> {
  const absPath = path.resolve(filePath)
  const effectiveRoot = root ? path.resolve(root) : path.dirname(absPath)
  const runnerAliases = buildRunnerAliases(effectiveRoot, aliases)

  const server = await createServer({
    root: effectiveRoot,
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, ws: false, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: runnerAliases },
  })

  try {
    const ssrEnv = server.environments.ssr as RunnableDevEnvironment
    const runner = createServerModuleRunner(ssrEnv)
    const mod: unknown = await runner.import(absPath)
    return await run(normalizeExports(mod))
  } finally {
    await server.close()
  }
}

export async function importEsmModule(
  filePath: string,
  root?: string,
  aliases?: readonly Alias[],
  cache?: Map<string, Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  const absPath = path.resolve(filePath)
  const cached = cache?.get(absPath)
  if (cached) {
    return cached
  }

  const effectiveRoot = root ? path.resolve(root) : path.dirname(absPath)
  const runnerAliases = buildRunnerAliases(effectiveRoot, aliases)
  const result = await runnerImport<unknown>(absPath, {
    root: effectiveRoot,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: runnerAliases },
  })
  const normalized = normalizeExports(result.module)
  cache?.set(absPath, normalized)
  return normalized
}

export interface ResolverOptions {
  root: string
  aliases?: readonly Alias[]
  getServer?: () => ViteDevServer | undefined
  moduleCache?: Map<string, Record<string, unknown>>
  loadModule?: ModuleLoader
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  const rootDir = path.resolve(options.root)
  const { stringAliases, regexAliases } = partitionViteAliases(rootDir, options.aliases)
  const resolveImportCache = new Map<string, string | null>()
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
        if (ext === '.vue' || ext === '.css' || isStaticAssetPath(matched)) {
          return tryRealpath(matched)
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
      return ext === '.vue' || ext === '.css' || isStaticAssetPath(resolved)
        ? tryRealpath(resolved)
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

    readFile(filePath: string): string {
      return fs.readFileSync(filePath, 'utf-8')
    },

    readBinaryFile(filePath: string): Uint8Array {
      return fs.readFileSync(filePath)
    },

    ...(options.resolveAssetUrl ? { resolveAssetUrl: options.resolveAssetUrl } : {}),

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

      if (options.loadModule) {
        const absPath = path.resolve(filePath)
        const cached = options.moduleCache?.get(absPath)
        if (cached) return cached
        const loaded = await options.loadModule(absPath)
        options.moduleCache?.set(absPath, loaded)
        return loaded
      }

      const server = options.getServer?.()
      if (server) {
        return loadViaDevServer(server, path.resolve(filePath))
      }

      return importEsmModule(filePath, options.root, options.aliases, options.moduleCache)
    },
  }
}
