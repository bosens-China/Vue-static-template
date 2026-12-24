import fs from 'node:fs'
import path from 'node:path'
import { normalizeFsPath } from '../../path-utils.js'

const IGNORED_SEGMENTS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.vite',
  '.vite-temp',
  '.vue-static',
  '.cache',
  'coverage',
])
const WATCHED_EXT_RE = /\.(?:vue|[cm]?[jt]s|json|css|html|mdx?)$/i
const WATCHED_IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i
const VITE_TEMP_CONFIG_RE = /\.timestamp-\d+-[a-f0-9]+\.[cm]?js$/i

export interface WatchRelevanceOptions {
  includeImages?: boolean
}

export function isWatchRelevantPath(
  relPath: string,
  extraIgnoredDirs?: ReadonlySet<string>,
  options?: WatchRelevanceOptions,
): boolean {
  const normalized = normalizeFsPath(relPath).replace(/^\.\//, '')
  if (!normalized) return false
  const segments = normalized.split('/')
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!
    if (!seg) return false
    if (IGNORED_SEGMENTS.has(seg)) return false
    if (i < segments.length - 1 && extraIgnoredDirs?.has(segments.slice(0, i + 1).join('/'))) {
      return false
    }
  }
  if (VITE_TEMP_CONFIG_RE.test(normalized)) return false
  if (WATCHED_EXT_RE.test(normalized)) return true
  return Boolean(options?.includeImages) && WATCHED_IMAGE_EXT_RE.test(normalized)
}

export interface ProjectWatcherHandle {
  close: () => void
}

export type ProjectWatcherFactory = (
  root: string,
  onRelevantChange: (relPath: string) => void,
  extraIgnoredDirs?: ReadonlySet<string>,
  options?: WatchRelevanceOptions,
) => ProjectWatcherHandle

/**
 * Watches `root` using Node's native `fs.watch` (zero extra deps).
 * Uses recursive watching when supported, falling back to per-directory watchers on platforms
 * where `{ recursive: true }` is unavailable.
 */
export function createProjectWatcher(
  root: string,
  onRelevantChange: (relPath: string) => void,
  extraIgnoredDirs?: ReadonlySet<string>,
  options?: WatchRelevanceOptions,
): ProjectWatcherHandle {
  const resolvedRoot = path.resolve(root)
  const watchers: fs.FSWatcher[] = []
  let closed = false

  const emit = (rawPath: string | Buffer | null | undefined): void => {
    if (closed || !rawPath) return
    const rel = normalizeFsPath(typeof rawPath === 'string' ? rawPath : rawPath.toString('utf-8'))
    if (isWatchRelevantPath(rel, extraIgnoredDirs, options)) {
      onRelevantChange(rel)
    }
  }

  try {
    const watcher = fs.watch(resolvedRoot, { recursive: true }, (_event, filename) => {
      emit(filename)
    })
    watcher.on('error', () => {
      // Ignore transient watcher errors (e.g. deleted directory during save)
    })
    watchers.push(watcher)
  } catch {
    const watchedDirs = new Set<string>()
    const attachDir = (dir: string): void => {
      if (closed || watchedDirs.has(dir)) return
      const relDir = normalizeFsPath(path.relative(resolvedRoot, dir))
      if (relDir && relDir !== '.') {
        const parts = relDir.split('/')
        if (parts.some((seg) => IGNORED_SEGMENTS.has(seg))) return
        if (extraIgnoredDirs?.has(relDir)) return
      }
      watchedDirs.add(dir)
      try {
        const w = fs.watch(dir, (_event, filename) => {
          if (closed || !filename) return
          const abs = path.join(dir, filename)
          const rel = normalizeFsPath(path.relative(resolvedRoot, abs))
          emit(rel)
          try {
            if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) attachDir(abs)
          } catch {
            // File may have been deleted before stat
          }
        })
        w.on('error', () => {})
        watchers.push(w)
      } catch {
        return
      }
      let entries: fs.Dirent[]
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        if (entry.isDirectory()) attachDir(path.join(dir, entry.name))
      }
    }
    attachDir(resolvedRoot)
  }

  return {
    close() {
      if (closed) return
      closed = true
      for (const w of watchers) {
        try {
          w.close()
        } catch {
          // Ignore close errors
        }
      }
      watchers.length = 0
    },
  }
}
