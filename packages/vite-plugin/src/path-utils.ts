const WINDOWS_DRIVE_RE = /^[A-Z]:\//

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
