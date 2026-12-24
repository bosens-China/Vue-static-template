import fs from 'node:fs'
import path from 'node:path'

const WINDOWS_DRIVE_RE = /^[A-Z]:\//

function tryRealpath(target: string): string | null {
  try {
    return fs.realpathSync.native(target)
  } catch {
    try {
      return fs.realpathSync(target)
    } catch {
      return null
    }
  }
}

/**
 * Canonicalize a filesystem path by resolving symlinks.
 * When the target path does not exist on disk yet (e.g. an unsaved editor buffer
 * under a symlinked workspace root), walks up to the nearest existing ancestor,
 * canonicalizes it, and re-joins the remaining tail segments.
 */
export function canonicalizeFsPath(filePath: string): string {
  const direct = tryRealpath(filePath)
  if (direct !== null) return direct

  const resolved = path.resolve(filePath)
  if (resolved !== filePath) {
    const directResolved = tryRealpath(resolved)
    if (directResolved !== null) return directResolved
  }

  let current = resolved
  const tail: string[] = []
  while (true) {
    const parent = path.dirname(current)
    if (parent === current) return resolved
    tail.push(path.basename(current))
    current = parent
    const resolvedAncestor = tryRealpath(current)
    if (resolvedAncestor !== null) {
      return path.join(resolvedAncestor, ...tail.reverse())
    }
  }
}

/**
 * Normalize a filesystem or module path to POSIX forward slashes with a lowercased
 * Windows drive letter (`C:\Foo` / `C:/Foo` -> `c:/Foo`).
 */
export function normalizeFsPath(filePath: string): string {
  const posix = filePath.replace(/\\/g, '/')
  return WINDOWS_DRIVE_RE.test(posix) ? `${posix[0]!.toLowerCase()}${posix.slice(1)}` : posix
}

/**
 * Extract and percent-decode the URL pathname (stripping `?query` and `#hash`),
 * returning `null` if percent-encoding is malformed or contains a null byte (`\0`).
 */
export function decodeDevPathname(rawUrl: string): string | null {
  const pathname = (rawUrl.split('?')[0] ?? '/').split('#')[0] ?? '/'
  if (pathname.includes('\0')) return null
  try {
    const decoded = decodeURIComponent(pathname)
    return decoded.includes('\0') ? null : decoded
  } catch {
    return null
  }
}

/**
 * Check whether a decoded request pathname falls under Vite's configured `base`
 * (when `base` is a path prefix like `/sub/`; root `/` and absolute URL bases match all paths).
 */
export function isWithinDevBase(decodedPath: string, base: string): boolean {
  if (!base.startsWith('/') || base === '/') return true
  const decodedBase = decodeDevPathname(base) ?? base
  const trimmed = decodedBase.endsWith('/') ? decodedBase.slice(0, -1) : decodedBase
  return decodedPath === trimmed || decodedPath.startsWith(`${trimmed}/`)
}
