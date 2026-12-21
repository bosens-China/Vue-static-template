import path from 'node:path'
import { buildExtensionMap, findContentExtension } from '../extensions/index.js'
import { normalizeFsPath } from '../path-utils.js'
import type { ContentExtension, PageRoute } from '../types.js'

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
