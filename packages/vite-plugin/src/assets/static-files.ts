import fs from 'node:fs'
import path from 'node:path'
import type { Alias } from 'vite'
import { withEsmModule } from '../resolver.js'
import type { StaticFileEntry, StaticFileValue, StaticFilesMap } from '../types.js'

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
}): Promise<Map<string, StaticFileEntry>> {
  const map = new Map<string, StaticFileEntry>()
  const pagesRoot = path.isAbsolute(params.pagesDirOption)
    ? params.pagesDirOption
    : path.resolve(params.root, params.pagesDirOption)

  if (fs.existsSync(pagesRoot) && fs.statSync(pagesRoot).isDirectory()) {
    const endpoints: Array<{ filePath: string; relOutput: string }> = []
    walkPageEndpoints(pagesRoot, [], endpoints)
    for (const ep of endpoints) {
      const produced = await withEsmModule(
        ep.filePath,
        params.root,
        params.aliases,
        async (mod) => {
          const exported = mod.default
          if (exported === undefined) {
            return undefined
          }
          return typeof exported === 'function' ? await (exported as () => unknown)() : exported
        },
      )
      if (produced === undefined) {
        if (path.posix.extname(ep.relOutput) === '') {
          // Co-located helper .ts module (e.g. helper.ts imported by .paths.ts) without a default export.
          continue
        }
        throw new Error(
          `Static endpoint "${ep.filePath}" must default-export a string, Uint8Array, { content, contentType? }, file map object, or a function returning one.`,
        )
      }
      if (
        typeof produced === 'string' ||
        produced instanceof Uint8Array ||
        isStaticFileObject(produced)
      ) {
        const entry = toStaticFileEntry(ep.relOutput, produced)
        map.set(entry.fileName, entry)
      } else if (isRecord(produced)) {
        for (const [key, val] of Object.entries(produced)) {
          if (typeof val === 'string' || val instanceof Uint8Array || isStaticFileObject(val)) {
            const entry = toStaticFileEntry(key, val)
            map.set(entry.fileName, entry)
          }
        }
      } else {
        throw new Error(
          `Static endpoint "${ep.filePath}" must default-export a string, Uint8Array, { content, contentType? }, file map object, or a function returning one.`,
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

export function tryServeStaticFile(
  url: string,
  method: string | undefined,
  entries: Map<string, StaticFileEntry>,
  res: DevStaticResponse,
): boolean {
  const entry = entries.get(url.replace(/^\/+/, ''))
  if (!entry) {
    return false
  }
  res.statusCode = 200
  res.setHeader('Content-Type', inferStaticFileContentType(entry.fileName, entry.contentType))
  res.end(method === 'HEAD' ? undefined : entry.content)
  return true
}
