import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type { StaticDataResolver } from '@vue-static-template/core'
import { createServer, createServerModuleRunner, runnerImport } from 'vite'
import type { Alias, RunnableDevEnvironment, ViteDevServer } from 'vite'
import { resolveWorkspacePackageImport } from './assets/helpers/workspace-pkg.js'

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.mts', '.js', '.mjs', '.cjs', '.json']
const INDEX_FILES = ['index.ts', 'index.mts', 'index.js', 'index.mjs', 'index.json']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}

function resolveCandidate(
  basePath: string,
  extensions: readonly string[] = RESOLVE_EXTENSIONS,
): string | null {
  if (isFile(basePath)) {
    return basePath
  }

  if (basePath.endsWith('.js') && isFile(`${basePath.slice(0, -3)}.ts`)) {
    return `${basePath.slice(0, -3)}.ts`
  }

  if (basePath.endsWith('.mjs') && isFile(`${basePath.slice(0, -4)}.mts`)) {
    return `${basePath.slice(0, -4)}.mts`
  }

  for (const ext of extensions) {
    const withExt = `${basePath}${ext}`
    if (isFile(withExt)) {
      return withExt
    }
  }

  for (const indexFile of INDEX_FILES) {
    const indexPath = path.join(basePath, indexFile)
    if (isFile(indexPath)) {
      return indexPath
    }
  }

  return null
}

function normalizeExports(rawExports: unknown): Record<string, unknown> {
  if (isRecord(rawExports)) {
    return { ...rawExports }
  }
  return { default: rawExports }
}

function resolveViteAlias(
  specifier: string,
  aliases: readonly Alias[] | undefined,
  root?: string,
): string | null {
  if (!aliases || aliases.length === 0) {
    return null
  }
  for (const entry of aliases) {
    const { find, replacement } = entry
    let matched: string | null = null
    if (typeof find === 'string') {
      if (find.length === 0) continue
      const baseReplacement =
        path.isAbsolute(replacement) || !root ? replacement : path.resolve(root, replacement)
      if (specifier === find) {
        matched = baseReplacement
      } else if (find.endsWith('/') && specifier.startsWith(find)) {
        matched = path.resolve(baseReplacement, specifier.slice(find.length))
      } else if (!find.endsWith('/') && specifier.startsWith(`${find}/`)) {
        matched = path.resolve(baseReplacement, specifier.slice(find.length + 1))
      }
    } else if (find instanceof RegExp && find.test(specifier)) {
      const replaced = specifier.replace(find, replacement)
      matched = path.isAbsolute(replaced) || !root ? replaced : path.resolve(root, replaced)
    }

    if (matched !== null) {
      const resolved = resolveCandidate(matched)
      if (resolved) {
        return resolved
      }
    }
  }
  return null
}

function resolveBareVuePackage(specifier: string, importer: string, root: string): string | null {
  if (!specifier.endsWith('.vue')) {
    return null
  }
  const bases = [importer, path.join(root, 'package.json')]
  for (const base of bases) {
    try {
      const req = createRequire(base)
      const resolved = req.resolve(specifier)
      if (isFile(resolved)) {
        return resolved
      }
    } catch {
      // Try next resolution base
    }
  }
  return null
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
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  const pkgJsonCache = new Map<string, Record<string, unknown> | null>()

  return {
    resolveImport(specifier: string, importer: string): string | null {
      const aliased = resolveViteAlias(specifier, options.aliases, options.root)
      if (aliased !== null) {
        return aliased
      }

      let targetPath: string | null = null

      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        targetPath = path.resolve(path.dirname(importer), specifier)
      } else if (path.isAbsolute(specifier)) {
        targetPath = isFile(specifier) ? specifier : path.resolve(options.root, specifier.slice(1))
      } else if (specifier.startsWith('@/')) {
        targetPath = path.resolve(options.root, 'src', specifier.slice(2))
      } else {
        const workspaceResolved = resolveWorkspacePackageImport(
          specifier,
          importer,
          options.root,
          resolveCandidate,
          pkgJsonCache,
        )
        if (workspaceResolved) {
          return workspaceResolved
        }
        // Resolve source .vue component packages from node_modules; leave JS npm packages as vendor imports
        return resolveBareVuePackage(specifier, importer, options.root)
      }

      return resolveCandidate(targetPath)
    },

    readFile(filePath: string): string {
      return fs.readFileSync(filePath, 'utf-8')
    },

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

      const server = options.getServer?.()
      if (server) {
        const loaded: unknown = await server.ssrLoadModule(filePath)
        return normalizeExports(loaded)
      }

      return importEsmModule(filePath, options.root, options.aliases, options.moduleCache)
    },
  }
}
