import path from 'node:path'
import {
  createServer,
  createServerModuleRunner,
  isRunnableDevEnvironment,
  runnerImport,
} from 'vite'
import type { Alias, RunnableDevEnvironment, ViteDevServer } from 'vite'
import { normalizeFsPath } from '../path-utils.js'

export type ModuleLoader = (filePath: string) => Promise<Record<string, unknown>>

export interface SharedModuleRunner {
  loadModule: ModuleLoader
  close: () => Promise<void>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function normalizeModuleExports(rawExports: unknown): Record<string, unknown> {
  if (isRecord(rawExports)) {
    return { ...rawExports }
  }
  return { default: rawExports }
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

export async function loadViaDevServer(
  server: ViteDevServer,
  absPath: string,
): Promise<Record<string, unknown>> {
  const ssrEnv = server.environments?.ssr
  const raw: unknown =
    ssrEnv && isRunnableDevEnvironment(ssrEnv)
      ? await ssrEnv.runner.import(absPath)
      : await server.ssrLoadModule(absPath)
  return normalizeModuleExports(raw)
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
  const pendingImports = new Map<string, Promise<Record<string, unknown>>>()

  const getHeadlessRunner = (): Promise<RunnerHandle> => {
    if (!headlessPromise) {
      headlessPromise = (async () => {
        const effectiveRoot = path.resolve(options.root)
        const runnerAliases = buildRunnerAliases(effectiveRoot, options.aliases)
        const server = await createServer({
          root: effectiveRoot,
          configFile: false,
          logLevel: 'silent',
          server: { middlewareMode: true, ws: false, hmr: false, watch: null },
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
    loadModule(filePath: string): Promise<Record<string, unknown>> {
      const absPath = path.resolve(filePath)
      const cacheKey = normalizeFsPath(absPath)
      const inFlight = pendingImports.get(cacheKey)
      if (inFlight) return inFlight

      const activeServer = options.getServer?.()
      const load = activeServer
        ? loadViaDevServer(activeServer, absPath)
        : getHeadlessRunner().then(async (handle) =>
            normalizeModuleExports(await handle.importModule(absPath)),
          )

      const pending = load.finally(() => {
        if (pendingImports.get(cacheKey) === pending) {
          pendingImports.delete(cacheKey)
        }
      })
      pendingImports.set(cacheKey, pending)
      return pending
    },

    async close(): Promise<void> {
      pendingImports.clear()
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
  const mod = await importEsmModule(filePath, root, aliases)
  return await run(mod)
}

export async function importEsmModule(
  filePath: string,
  root?: string,
  aliases?: readonly Alias[],
  cache?: Map<string, Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  const absPath = path.resolve(filePath)
  const cacheKey = normalizeFsPath(absPath)
  const cached = cache?.get(cacheKey) ?? cache?.get(absPath)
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
  const normalized = normalizeModuleExports(result.module)
  cache?.set(cacheKey, normalized)
  return normalized
}
