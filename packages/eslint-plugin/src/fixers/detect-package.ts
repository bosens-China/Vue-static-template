import fs from 'node:fs'
import path from 'node:path'

const PREFERRED_PACKAGES = [
  'vite-plugin-vue-static',
  '@vue-static-template/node',
  '@vue-static-template/core',
] as const

const FALLBACK_PACKAGE = 'vite-plugin-vue-static'

interface PackageJsonShape {
  name?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

interface CacheEntry {
  mtimeMs: number
  pkg: string | null
}

const packageCache = new Map<string, CacheEntry>()

function readFrameworkPackageFromJson(pkgPath: string): string | null {
  try {
    const stat = fs.statSync(pkgPath)
    const cached = packageCache.get(pkgPath)
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.pkg
    }

    const raw = fs.readFileSync(pkgPath, 'utf8')
    const parsed = JSON.parse(raw) as PackageJsonShape
    let found: string | null = null

    for (const candidate of PREFERRED_PACKAGES) {
      if (
        (parsed.dependencies && Object.hasOwn(parsed.dependencies, candidate)) ||
        (parsed.devDependencies && Object.hasOwn(parsed.devDependencies, candidate)) ||
        (parsed.peerDependencies && Object.hasOwn(parsed.peerDependencies, candidate))
      ) {
        found = candidate
        break
      }
    }

    packageCache.set(pkgPath, { mtimeMs: stat.mtimeMs, pkg: found })
    return found
  } catch {
    return null
  }
}

export function detectFrameworkPackage(filename: string): string {
  if (!filename) return FALLBACK_PACKAGE

  let currentDir = path.dirname(path.resolve(filename))
  while (true) {
    const pkgPath = path.join(currentDir, 'package.json')
    if (fs.existsSync(pkgPath)) {
      const found = readFrameworkPackageFromJson(pkgPath)
      if (found) return found
    }
    const parent = path.dirname(currentDir)
    if (parent === currentDir) break
    currentDir = parent
  }

  return FALLBACK_PACKAGE
}
