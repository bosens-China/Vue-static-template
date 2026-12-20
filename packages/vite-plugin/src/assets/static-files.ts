import fs from 'node:fs'
import path from 'node:path'
import type { Alias } from 'vite'
import { decodeDevPathname } from '../path-utils.js'
import { withEsmModule, type ModuleLoader } from '../resolver.js'
import type { PageRoute, StaticFileEntry, StaticFileValue, StaticFilesMap } from '../types.js'

const ROUTE_GROUP_RE = /^\([^/\\]+\)$/
const PATHS_COMPANION_RE = /\.paths\.(?:ts|js|json)$/i
const ENDPOINT_EXT_RE = /\.(?:ts|mts)$/i

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStaticFileObject(
  value: unknown,
): value is { content: string | Uint8Array; contentType?: string } {
  return (
    isRecord(value) &&
    (typeof value.content === 'string' || value.content instanceof Uint8Array) &&
    (value.contentType === undefined || typeof value.contentType === 'string')
  )
}

function isStaticFileValue(value: unknown): value is StaticFileValue {
  return typeof value === 'string' || value instanceof Uint8Array || isStaticFileObject(value)
}

function toStaticFileEntry(rawFileName: string, value: StaticFileValue): StaticFileEntry {
  const fileName = normalizeStaticFileName(rawFileName)
  if (typeof value === 'string' || value instanceof Uint8Array) {
    return { fileName, content: value }
  }
  return {
    fileName,
    content: value.content,
    ...(value.contentType !== undefined ? { contentType: value.contentType } : {}),
  }
}

export function normalizeStaticFileName(rawFileName: string): string {
  const posix = rawFileName.replace(/\\/g, '/').replace(/^\/+/, '')
  const normalized = path.posix.normalize(posix)
  if (
    normalized === '' ||
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.includes('\0')
  ) {
    throw new Error(
      `Invalid static file path "${rawFileName}" (empty paths, ".." traversal, and null bytes are not allowed).`,
    )
  }
  return normalized
}

export function inferStaticFileContentType(fileName: string, explicitType?: string): string {
  if (explicitType && explicitType.trim().length > 0) {
    return explicitType
  }
  const ext = path.posix.extname(fileName).toLowerCase()
  return CONTENT_TYPE_BY_EXT[ext] ?? 'application/octet-stream'
}

export interface DevStaticResponse {
  statusCode: number
  setHeader(name: string, value: string): unknown
  end(chunk?: string | Uint8Array): unknown
}

function walkPageEndpoints(
  dir: string,
  segments: string[],
  out: Array<{ filePath: string; relOutput: string }>,
): void {
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const nextSegments = ROUTE_GROUP_RE.test(entry.name) ? segments : [...segments, entry.name]
      walkPageEndpoints(path.join(dir, entry.name), nextSegments, out)
      continue
    }
    if (
      !entry.isFile() ||
      !ENDPOINT_EXT_RE.test(entry.name) ||
      PATHS_COMPANION_RE.test(entry.name)
    ) {
      continue
    }
    const stripped = entry.name.replace(ENDPOINT_EXT_RE, '')
    out.push({
      filePath: path.join(dir, entry.name),
      relOutput: [...segments, stripped].join('/'),
    })
  }
}

export async function loadStaticFileEntries(params: {
  root: string
  pagesDirOption: string
  aliases?: readonly Alias[]
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  loadModule?: ModuleLoader
}): Promise<Map<string, StaticFileEntry>> {
  const map = new Map<string, StaticFileEntry>()
  const pagesRoot = path.isAbsolute(params.pagesDirOption)
    ? params.pagesDirOption
    : path.resolve(params.root, params.pagesDirOption)

  if (fs.existsSync(pagesRoot) && fs.statSync(pagesRoot).isDirectory()) {
    const endpoints: Array<{ filePath: string; relOutput: string }> = []
    walkPageEndpoints(pagesRoot, [], endpoints)
    for (const ep of endpoints) {
      const evaluateEndpoint = async (mod: Record<string, unknown>): Promise<unknown> => {
        const exported = mod.default
        if (exported === undefined) {
          return undefined
        }
        return typeof exported === 'function' ? await (exported as () => unknown)() : exported
      }
      const produced = params.loadModule
        ? await evaluateEndpoint(await params.loadModule(ep.filePath))
        : await withEsmModule(ep.filePath, params.root, params.aliases, evaluateEndpoint)
      if (produced === undefined) {
        if (path.posix.extname(ep.relOutput) === '') {
          // Co-located helper .ts module (e.g. helper.ts imported by .paths.ts) without a default export.
          continue
        }
        throw new Error(
          `Static endpoint "${ep.filePath}" must default-export a string, Uint8Array, { content, contentType? }, file map object, or a function returning one.`,
        )
      }
      if (isStaticFileValue(produced)) {
        const entry = toStaticFileEntry(ep.relOutput, produced)
        map.set(entry.fileName, entry)
      } else if (isRecord(produced)) {
        const entries = Object.entries(produced)
        const invalidEntry = entries.find(([, val]) => !isStaticFileValue(val))
        if (entries.length === 0 || invalidEntry) {
          const detail = invalidEntry
            ? `returned a non-file value for key "${invalidEntry[0]}"`
            : 'returned an empty object'
          throw new Error(
            `Static endpoint "${ep.filePath}" ${detail}. A multi-file map must have non-empty string, Uint8Array, or { content, contentType? } values. For JSON endpoints (such as *.json.ts), return JSON.stringify(data) instead of a raw object.`,
          )
        }
        for (const [key, val] of entries) {
          if (isStaticFileValue(val)) {
            const entry = toStaticFileEntry(key, val)
            map.set(entry.fileName, entry)
          }
        }
      } else {
        throw new Error(
          `Static endpoint "${ep.filePath}" must default-export a string, Uint8Array, { content, contentType? }, file map object, or a function returning one. For JSON endpoints (such as *.json.ts), return JSON.stringify(data) instead of a raw object.`,
        )
      }
    }
  }

  if (params.files) {
    const resolved = typeof params.files === 'function' ? await params.files() : params.files
    for (const [key, val] of Object.entries(resolved)) {
      const entry = toStaticFileEntry(key, val)
      map.set(entry.fileName, entry)
    }
  }

  return map
}

export function assertNoRouteStaticCollisions(
  routes: readonly PageRoute[],
  staticFiles: ReadonlyMap<string, StaticFileEntry>,
): void {
  if (staticFiles.size === 0) return
  const routeByHtml = new Map(routes.map((r) => [r.htmlFileName, r.entryFile]))
  for (const entry of staticFiles.values()) {
    const collidingVue = routeByHtml.get(entry.fileName)
    if (collidingVue) {
      throw new Error(
        `Route output conflict: static file "${entry.fileName}" collides with page route "${collidingVue}" (both emit "${entry.fileName}").`,
      )
    }
  }
}

export function tryServeStaticFile(
  url: string,
  method: string | undefined,
  entries: Map<string, StaticFileEntry>,
  res: DevStaticResponse,
): boolean {
  if (!url) return false
  const decoded = decodeDevPathname(url)
  if (!decoded) return false
  const entry = entries.get(decoded.replace(/^\/+/, ''))
  if (!entry) {
    return false
  }
  res.statusCode = 200
  res.setHeader('Content-Type', inferStaticFileContentType(entry.fileName, entry.contentType))
  res.end(method === 'HEAD' ? undefined : entry.content)
  return true
}
