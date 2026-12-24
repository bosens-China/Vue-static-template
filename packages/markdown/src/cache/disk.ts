import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StructuredBody } from './store.js'

const DISK_SCHEMA = 1
const DEFAULT_CACHE_SUBDIR = path.join('node_modules', '.cache', 'vue-static', 'markdown')
const CUSTOM_CACHE_SUBDIR = '.vue-static-markdown'
const CACHE_FILE_PREFIX = `vst-md-v${DISK_SCHEMA}-`
const CACHE_FILE_RE = /^vst-md-v1-[a-f0-9]{64}\.json$/
const MAX_ENTRY_BYTES = 2_097_152
const MAX_DISK_ENTRIES = 2000
const TRIM_TARGET_ENTRIES = 1500
const TRIM_EVERY_WRITES = 64
const DEP_NAMES = ['marked', 'htmlparser2', 'magic-string'] as const

let fingerprintMemo: string | undefined
let writesSinceTrim = TRIM_EVERY_WRITES

export interface DiskKeyInput {
  gfm: boolean
  headingIds: boolean
  html: string
  body: string
}

/**
 * `true` -> `<root>/node_modules/.cache/vue-static/markdown`;
 * a custom string -> `<resolvedDir>/.vue-static-markdown` (avoiding double-appending).
 */
export function resolveDiskCacheDir(
  option: boolean | string | undefined,
  root: string,
): string | undefined {
  if (option === undefined || option === false) return undefined
  if (option === true) return path.resolve(root, DEFAULT_CACHE_SUBDIR)
  const trimmed = option.trim()
  if (!trimmed) return undefined
  const baseDir = path.resolve(root, trimmed)
  return path.basename(baseDir) === CUSTOM_CACHE_SUBDIR
    ? baseDir
    : path.join(baseDir, CUSTOM_CACHE_SUBDIR)
}

function cacheFileName(key: string): string {
  return `${CACHE_FILE_PREFIX}${key}.json`
}

function isOwnedCachePayload(
  payload: Record<string, unknown> | null,
  expectedName: string,
): boolean {
  if (!payload) return false
  return (
    payload.schema === DISK_SCHEMA &&
    typeof payload.key === 'string' &&
    cacheFileName(payload.key) === expectedName
  )
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf-8'))
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function findPackageVersion(startDir: string, name: string | null): string {
  let dir = startDir
  for (let depth = 0; depth < 8; depth++) {
    const pkgFile = name
      ? path.join(dir, 'node_modules', name, 'package.json')
      : path.join(dir, 'package.json')
    const pkg = readJson(pkgFile)
    if (
      pkg &&
      typeof pkg.version === 'string' &&
      (name || pkg.name === '@vue-static-template/markdown')
    ) {
      return pkg.version
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return 'unknown'
}

/** Package + parser dependency versions: any upgrade of the renderer invalidates persisted entries. */
function getRenderFingerprint(): string {
  if (fingerprintMemo !== undefined) return fingerprintMemo
  const here = path.dirname(fileURLToPath(import.meta.url))
  const parts = [`schema@${DISK_SCHEMA}`, `self@${findPackageVersion(here, null)}`]
  for (const dep of DEP_NAMES) parts.push(`${dep}@${findPackageVersion(here, dep)}`)
  fingerprintMemo = parts.join('|')
  return fingerprintMemo
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

function computeKey(input: DiskKeyInput): { key: string; bodyHash: string } {
  const bodyHash = sha256(input.body)
  const key = sha256(
    [
      getRenderFingerprint(),
      input.gfm ? 1 : 0,
      input.headingIds ? 1 : 0,
      input.html,
      bodyHash,
    ].join('\0'),
  )
  return { key, bodyHash }
}

function isStructuredBody(value: unknown): value is StructuredBody {
  if (value === null || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (typeof v.marker !== 'string' || typeof v.html !== 'string') return false
  if (v.firstH1Title !== undefined && typeof v.firstH1Title !== 'string') return false
  if (!Array.isArray(v.blocks) || !Array.isArray(v.headings)) return false
  const blocksOk = v.blocks.every((b: unknown) => {
    const block = b as Record<string, unknown> | null
    return !!block && typeof block.code === 'string' && typeof block.lang === 'string'
  })
  const headingsOk = v.headings.every((h: unknown) => {
    const heading = h as Record<string, unknown> | null
    return (
      !!heading &&
      typeof heading.depth === 'number' &&
      typeof heading.text === 'string' &&
      typeof heading.id === 'string'
    )
  })
  return blocksOk && headingsOk
}

/** Returns a validated entry or `null` (missing, stale, corrupted, or unreadable files are misses). */
export function readDiskEntry(dir: string, input: DiskKeyInput): StructuredBody | null {
  try {
    const { key, bodyHash } = computeKey(input)
    const payload = readJson(path.join(dir, cacheFileName(key)))
    if (!payload) return null
    if (payload.schema !== DISK_SCHEMA || payload.key !== key || payload.bodyHash !== bodyHash) {
      return null
    }
    return isStructuredBody(payload.entry) ? payload.entry : null
  } catch {
    return null
  }
}

export function trimDiskCache(
  dir: string,
  maxEntries = MAX_DISK_ENTRIES,
  targetEntries = TRIM_TARGET_ENTRIES,
): void {
  const files: Array<{ name: string; mtime: number }> = []
  for (const name of fs.readdirSync(dir)) {
    if (!CACHE_FILE_RE.test(name)) continue
    try {
      const stat = fs.statSync(path.join(dir, name))
      if (stat.isFile()) files.push({ name, mtime: stat.mtimeMs })
    } catch {
      // File may have been removed concurrently; skip
    }
  }
  if (files.length <= maxEntries) return
  files.sort((a, b) => a.mtime - b.mtime)
  const removeCount = Math.max(0, files.length - targetEntries)
  for (const file of files.slice(0, removeCount)) {
    const fullPath = path.join(dir, file.name)
    if (!isOwnedCachePayload(readJson(fullPath), file.name)) continue
    fs.rmSync(fullPath, { force: true })
  }
}

/** Atomically persists an entry; every failure (read-only dir, full disk, ...) is silently ignored. */
export function writeDiskEntry(dir: string, input: DiskKeyInput, entry: StructuredBody): boolean {
  let tmp: string | undefined
  try {
    const { key, bodyHash } = computeKey(input)
    const text = JSON.stringify({ schema: DISK_SCHEMA, key, bodyHash, entry })
    if (Buffer.byteLength(text, 'utf8') > MAX_ENTRY_BYTES) return false
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, cacheFileName(key))
    tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
    fs.writeFileSync(tmp, text, 'utf-8')
    fs.renameSync(tmp, file)
    tmp = undefined
    if (++writesSinceTrim >= TRIM_EVERY_WRITES) {
      writesSinceTrim = 0
      try {
        trimDiskCache(dir)
      } catch {
        // pruning is best-effort; the entry itself is already persisted
      }
    }
    return true
  } catch {
    if (tmp) {
      try {
        fs.rmSync(tmp, { force: true })
      } catch {
        // best-effort cleanup only
      }
    }
    return false
  }
}
