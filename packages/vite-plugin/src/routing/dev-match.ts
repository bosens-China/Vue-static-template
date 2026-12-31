import path from 'node:path'
import { buildExtensionMap, findContentExtension } from '../extensions/index.js'
import { decodeDevPathname, normalizeFsPath } from '../path-utils.js'
import type { ContentExtension, PageRoute } from '../types.js'

export function normalizeExplicitBase(userBase: string | undefined): string | null {
  if (userBase === undefined || userBase === '' || userBase === '.' || userBase === './') {
    return null
  }
  return userBase.endsWith('/') ? userBase : `${userBase}/`
}

export function computeRootPrefix(htmlFileName: string, explicitBase: string | null): string {
  if (explicitBase !== null) {
    return explicitBase
  }
  const fromDir = path.posix.dirname(htmlFileName)
  if (fromDir === '.' || fromDir === '') {
    return './'
  }
  const depth = fromDir.split('/').filter((segment) => segment.length > 0).length
  return '../'.repeat(depth)
}

export function resolveAssetHref(
  assetFileName: string,
  htmlFileName: string,
  explicitBase: string | null,
): string {
  const cleanAsset = assetFileName.replace(/^\/+/, '')
  if (explicitBase !== null) {
    return `${explicitBase}${cleanAsset}`
  }

  const fromDir = path.posix.dirname(htmlFileName)
  const rel = path.posix.relative(fromDir, cleanAsset)
  return rel.startsWith('.') ? rel : `./${rel}`
}

export function stripDevBase(rawUrl: string, devBase: string): string {
  const pathname = decodeDevPathname(rawUrl)
  if (!pathname) return ''
  if (devBase === '/' || !devBase.startsWith('/')) {
    return pathname
  }
  const decodedBase = decodeDevPathname(devBase) ?? devBase
  const trimmedBase = decodedBase.endsWith('/') ? decodedBase.slice(0, -1) : decodedBase
  if (pathname === trimmedBase) {
    return '/'
  }
  if (pathname.startsWith(`${trimmedBase}/`)) {
    return pathname.slice(trimmedBase.length)
  }
  return pathname
}

export function matchDevRoute(rawUrl: string, routes: PageRoute[]): PageRoute | null {
  if (!rawUrl) return null
  const pathname = decodeDevPathname(rawUrl)
  if (!pathname) return null
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`

  for (const route of routes) {
    if (normalized === `/${route.htmlFileName}` || normalized === route.routePath) {
      return route
    }
  }

  if (normalized.endsWith('/') && normalized.length > 1) {
    const withoutSlash = normalized.slice(0, -1)
    const matched = routes.find((r) => r.routePath === withoutSlash)
    if (matched) {
      return matched
    }
  } else if (!normalized.endsWith('/')) {
    const withSlash = `${normalized}/`
    const matched = routes.find((r) => r.routePath === withSlash)
    if (matched) {
      return matched
    }
  }

  return null
}

export function isPageStructureFile(
  absFile: string,
  pagesRoot: string,
  extensions?: readonly ContentExtension[],
): boolean {
  const normFile = normalizeFsPath(path.resolve(absFile))
  const normRoot = normalizeFsPath(path.resolve(pagesRoot)).replace(/\/+$/, '')
  if (!normFile.startsWith(`${normRoot}/`)) return false
  if (
    normFile.endsWith('.vue') ||
    /\.paths\.(?:ts|js|json)$/.test(normFile) ||
    /\.mts$|\.ts$/.test(normFile)
  ) {
    return true
  }
  return Boolean(findContentExtension(normFile, buildExtensionMap(extensions)))
}

export function resolveRelativeVirtualId(
  id: string,
  importer: string,
  virtualPrefix: string,
): string | null {
  const importerRel = importer.slice(virtualPrefix.length)
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(importerRel), id))
  return !resolved.startsWith('..') && resolved.endsWith('.js')
    ? `${virtualPrefix}${resolved}`
    : null
}

export function isTrackedDevFile(
  normalizedFile: string,
  root: string,
  pagesRoot: string,
  cachedPages: Iterable<{ route: PageRoute; result: { usedFiles: string[] } }>,
  extraTrackedFiles?: ReadonlySet<string>,
): boolean {
  const normFile = normalizeFsPath(path.resolve(normalizedFile))
  const normPagesRoot = normalizeFsPath(path.resolve(pagesRoot)).replace(/\/+$/, '')
  if (
    normFile.startsWith(`${normPagesRoot}/`) ||
    normFile === normalizeFsPath(path.resolve(root, 'index.html'))
  ) {
    return true
  }
  if (extraTrackedFiles) {
    for (const f of extraTrackedFiles) {
      if (normalizeFsPath(path.resolve(f)) === normFile) return true
    }
  }
  for (const entry of cachedPages) {
    if (
      (entry.route.pathsFile !== undefined &&
        normalizeFsPath(path.resolve(entry.route.pathsFile)) === normFile) ||
      entry.result.usedFiles.some((f) => normalizeFsPath(path.resolve(f)) === normFile)
    ) {
      return true
    }
  }
  return false
}
