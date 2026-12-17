import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { StaticDataResolver } from '@vue-static-template/core'
import { build as esbuildBuild, transform as esbuildTransform } from 'esbuild'
import type { Loader as EsbuildLoader, Plugin as EsbuildPlugin } from 'esbuild'
import type { Alias, ViteDevServer } from 'vite'

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.js', '.mjs', '.cjs', '.json']
const MODULE_EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx', '.js', '.mjs', '.cjs', '.jsx', '.json']
const INDEX_FILES = ['index.ts', 'index.js', 'index.mjs', 'index.json']

let tempModuleSeq = 0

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

function resolveEsbuildLoader(filePath: string): EsbuildLoader {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.tsx') return 'tsx'
  if (ext === '.jsx') return 'jsx'
  if (ext === '.ts' || ext === '.mts' || ext === '.cts') return 'ts'
  return 'js'
}

function matchViteAlias(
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
      return matched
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

function createStaticModulePlugin(root?: string, aliases?: readonly Alias[]): EsbuildPlugin {
  return {
    name: 'vue-static-esm-loader',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === 'entry-point') {
          return null
        }
        const aliased = matchViteAlias(args.path, aliases, root)
        if (aliased !== null) {
          const candidate = resolveCandidate(aliased, MODULE_EXTENSIONS)
          if (candidate) return { path: candidate }
        }
        if (root && args.path.startsWith('@/')) {
          const candidate = resolveCandidate(
            path.resolve(root, 'src', args.path.slice(2)),
            MODULE_EXTENSIONS,
          )
          return candidate ? { path: candidate } : null
        }
        if (path.isAbsolute(args.path)) {
          const relToRoot = root ? path.relative(root, args.path) : null
          const isOutsideRoot =
            relToRoot !== null && (relToRoot.startsWith('..') || path.isAbsolute(relToRoot))
          if (isOutsideRoot || args.path.includes(`${path.sep}node_modules${path.sep}`)) {
            return { path: args.path, external: true }
          }
        }
        return null
      })

      build.onLoad({ filter: /\.(?:[cm]?[jt]s|tsx|jsx)$/ }, async (args) => {
        const raw = fs.readFileSync(args.path, 'utf-8')
        const loader = resolveEsbuildLoader(args.path)
        const fileDir = path.dirname(args.path)

        if (!raw.includes('import.meta')) {
          return { contents: raw, loader, resolveDir: fileDir }
        }

        const transformed = await esbuildTransform(raw, {
          loader,
          sourcefile: args.path,
          define: {
            'import.meta.url': JSON.stringify(pathToFileURL(args.path).href),
            'import.meta.dirname': JSON.stringify(fileDir),
            'import.meta.filename': JSON.stringify(args.path),
          },
        })

        return { contents: transformed.code, loader: 'js', resolveDir: fileDir }
      })
    },
  }
}

export async function importEsmModule(
  filePath: string,
  root?: string,
  aliases?: readonly Alias[],
): Promise<Record<string, unknown>> {
  const absPath = path.resolve(filePath)
  const dir = path.dirname(absPath)

  const bundled = await esbuildBuild({
    entryPoints: [absPath],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2023',
    write: false,
    packages: 'external',
    plugins: [createStaticModulePlugin(root, aliases)],
  })

  const output = bundled.outputFiles?.[0]
  if (!output) {
    throw new Error(`静态模块 "${absPath}" 编译输出为空。`)
  }

  tempModuleSeq += 1
  const tempFile = path.join(dir, `.vue-static-mod-${process.pid}-${tempModuleSeq}.mjs`)
  fs.writeFileSync(tempFile, output.text, 'utf-8')

  try {
    const loaderRequire = createRequire(absPath)
    const mod: unknown = loaderRequire(tempFile)
    return normalizeExports(mod)
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    if (code === 'ERR_REQUIRE_ASYNC_MODULE' || code === 'ERR_REQUIRE_ESM') {
      const mod: unknown = await import(/* @vite-ignore */ pathToFileURL(tempFile).href)
      return normalizeExports(mod)
    }
    throw err
  } finally {
    fs.rmSync(tempFile, { force: true })
  }
}

export interface ResolverOptions {
  root: string
  aliases?: readonly Alias[]
  getServer?: () => ViteDevServer | undefined
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  return {
    resolveImport(specifier: string, importer: string): string | null {
      const aliased = matchViteAlias(specifier, options.aliases, options.root)
      if (aliased !== null) {
        const resolved = resolveCandidate(aliased)
        if (resolved) {
          return resolved
        }
      }

      let targetPath: string | null = null

      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        targetPath = path.resolve(path.dirname(importer), specifier)
      } else if (path.isAbsolute(specifier)) {
        targetPath = isFile(specifier) ? specifier : path.resolve(options.root, specifier.slice(1))
      } else if (specifier.startsWith('@/')) {
        targetPath = path.resolve(options.root, 'src', specifier.slice(2))
      } else {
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

      return importEsmModule(filePath, options.root, options.aliases)
    },
  }
}
