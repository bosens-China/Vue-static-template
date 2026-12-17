import path from 'node:path'
import type { StaticFileEntry } from '../types.js'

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
      `staticFiles 文件路径 "${rawFileName}" 不合法（禁止为空、包含 ".." 越权路径或空字符）。`,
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

export async function loadStaticFileEntries(
  provider: (() => Promise<StaticFileEntry[]> | StaticFileEntry[]) | undefined,
): Promise<Map<string, StaticFileEntry>> {
  const map = new Map<string, StaticFileEntry>()
  if (!provider) {
    return map
  }

  const entries = await provider()
  for (const entry of entries) {
    const fileName = normalizeStaticFileName(entry.fileName)
    map.set(fileName, {
      fileName,
      content: entry.content,
      ...(entry.contentType !== undefined ? { contentType: entry.contentType } : {}),
    })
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
