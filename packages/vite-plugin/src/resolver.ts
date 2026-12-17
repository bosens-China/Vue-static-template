import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { StaticDataResolver } from '@vue-static-template/core'
import { transformWithEsbuild } from 'vite'
import type { ViteDevServer } from 'vite'

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.js', '.mjs', '.cjs', '.json']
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

function resolveCandidate(basePath: string): string | null {
  if (isFile(basePath)) {
    return basePath
  }

  for (const ext of RESOLVE_EXTENSIONS) {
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

export async function importEsmModule(filePath: string): Promise<Record<string, unknown>> {
  const source = fs.readFileSync(filePath, 'utf-8')
  const ext = path.extname(filePath).toLowerCase()
  const loader = ext === '.ts' ? 'ts' : 'js'
  const dir = path.dirname(filePath)
  const fileUrl = pathToFileURL(filePath).href

  const transformed = await transformWithEsbuild(source, filePath, {
    loader,
    format: 'esm',
    target: 'es2023',
    define: {
      'import.meta.url': JSON.stringify(fileUrl),
      'import.meta.dirname': JSON.stringify(dir),
      'import.meta.filename': JSON.stringify(filePath),
    },
  })

  tempModuleSeq += 1
  const tempFile = path.join(dir, `.vue-static-mod-${process.pid}-${tempModuleSeq}.mjs`)
  fs.writeFileSync(tempFile, transformed.code, 'utf-8')

  try {
    const loaderRequire = createRequire(filePath)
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
  getServer?: () => ViteDevServer | undefined
}

export function createStaticDataResolver(options: ResolverOptions): StaticDataResolver {
  return {
    resolveImport(specifier: string, importer: string): string | null {
      let targetPath: string | null = null

      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        targetPath = path.resolve(path.dirname(importer), specifier)
      } else if (path.isAbsolute(specifier)) {
        targetPath = isFile(specifier) ? specifier : path.resolve(options.root, specifier.slice(1))
      } else if (specifier.startsWith('@/')) {
        targetPath = path.resolve(options.root, 'src', specifier.slice(2))
      } else {
        // Bare npm package specifier (e.g. 'lodash-es') — let core track as npm import
        return null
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

      return importEsmModule(filePath)
    },
  }
}
