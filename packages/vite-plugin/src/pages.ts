import fs from 'node:fs'
import path from 'node:path'
import type { Alias } from 'vite'
import {
  assertValidRouteSegmentBrackets,
  findCompanionPathsFile,
  hasDynamicParam,
  loadPathsEntries,
  substituteRouteParams,
} from './assets/paths-loader.js'
import { decodeDevPathname, normalizeFsPath } from './path-utils.js'
import type { ModuleLoader } from './resolver.js'
import type { PageRoute } from './types.js'

const ROUTE_GROUP_RE = /^\(.+\)$/
const LAYOUT_FILE = 'layout.vue'

function deriveBatchSlug(rawSegments: string[]): string {
  const slug = rawSegments
    .map((segment) => segment.replace(/\[([^\]]+)\]/g, '$1').replace(/[^a-zA-Z0-9]+/g, '-'))
    .map((segment) => segment.replace(/^-+|-+$/g, '').toLowerCase())
    .filter((segment) => segment.length > 0)
    .join('-')
  return slug || 'page'
}

function buildRoute(
  entryFile: string,
  outputSegments: string[],
  layouts: string[],
  cleanUrls: boolean,
  extra?: Pick<PageRoute, 'props' | 'meta' | 'pathsFile' | 'styleFileName' | 'batchSlug'>,
): PageRoute {
  for (const seg of outputSegments) {
    if (seg.includes('[') || seg.includes(']')) {
      throw new Error(
        `Unreplaced "[" or "]" bracket in route segment "${seg}" for page "${entryFile}".`,
      )
    }
  }
  const stem = outputSegments[outputSegments.length - 1] ?? 'index'
  const dirSegments = outputSegments.slice(0, -1)
  const pagePrefix = outputSegments.join('/')
  const useCleanDir = cleanUrls && stem !== 'index' && stem !== '404'
  const htmlFileName = useCleanDir ? `${pagePrefix}/index.html` : `${pagePrefix}.html`
  const routePath =
    stem === 'index'
      ? dirSegments.length === 0
        ? '/'
        : `/${dirSegments.join('/')}/`
      : useCleanDir
        ? `/${pagePrefix}/`
        : `/${pagePrefix}`

  return {
    entryFile,
    htmlFileName,
    pagePrefix,
    routePath,
    layouts,
    ...(extra?.props ? { props: extra.props } : {}),
    ...(extra?.meta ? { meta: extra.meta } : {}),
    ...(extra?.pathsFile ? { pathsFile: extra.pathsFile } : {}),
    ...(extra?.styleFileName ? { styleFileName: extra.styleFileName } : {}),
    ...(extra?.batchSlug ? { batchSlug: extra.batchSlug } : {}),
  }
}

async function walkPagesDir(
  dir: string,
  root: string,
  ancestorLayouts: string[],
  urlSegments: string[],
  routes: PageRoute[],
  cleanUrls: boolean,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
): Promise<void> {
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))

  const layoutPath = path.join(dir, LAYOUT_FILE)
  const hasLayout = entries.some((entry) => entry.isFile() && entry.name === LAYOUT_FILE)
  const nextLayouts = hasLayout ? [...ancestorLayouts, layoutPath] : ancestorLayouts

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.vue') || entry.name === LAYOUT_FILE) {
      continue
    }

    const entryFile = path.join(dir, entry.name)
    const stem = entry.name.slice(0, -4)
    const rawSegments = [...urlSegments, stem]
    for (const seg of rawSegments) {
      assertValidRouteSegmentBrackets(seg, entryFile)
    }
    const isDynamic = rawSegments.some((segment) => hasDynamicParam(segment))

    if (!isDynamic) {
      routes.push(buildRoute(entryFile, rawSegments, nextLayouts, cleanUrls))
      continue
    }

    const pathsFile = findCompanionPathsFile(entryFile)
    if (!pathsFile) {
      const relVue = normalizeFsPath(path.relative(root, entryFile))
      throw new Error(
        `Dynamic page "${relVue}" is missing a companion paths file. Create "${stem}.paths.ts", "${stem}.paths.js", or "${stem}.paths.json" exporting an array (or function returning an array) of { params, props?, meta? } entries.`,
      )
    }

    const batchSlug = deriveBatchSlug(rawSegments)
    const sharedStyleFileName = `assets/css/components/${batchSlug}.css`
    const pathEntries = await loadPathsEntries(pathsFile, root, aliases, loadModule)
    for (const item of pathEntries) {
      const resolvedSegments = substituteRouteParams(rawSegments, item.params, entryFile)
      routes.push(
        buildRoute(entryFile, resolvedSegments, nextLayouts, cleanUrls, {
          props: item.props,
          meta: item.meta,
          pathsFile,
          styleFileName: sharedStyleFileName,
          batchSlug,
        }),
      )
    }
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue
    }

    const nextDir = path.join(dir, entry.name)
    const nextSegments = ROUTE_GROUP_RE.test(entry.name)
      ? urlSegments
      : [...urlSegments, entry.name]
    await walkPagesDir(
      nextDir,
      root,
      nextLayouts,
      nextSegments,
      routes,
      cleanUrls,
      aliases,
      loadModule,
    )
  }
}

export async function scanPages(
  root: string,
  pagesDirOption = 'src/pages',
  cleanUrls = false,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
): Promise<PageRoute[]> {
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(root, pagesDirOption)

  if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) {
    throw new Error(
      `Pages directory "${pagesDirOption}" not found (resolved: ${pagesRoot}). Create src/pages/index.vue as your entry page.`,
    )
  }

  const routes: PageRoute[] = []
  await walkPagesDir(pagesRoot, root, [], [], routes, cleanUrls, aliases, loadModule)

  if (routes.length === 0) {
    throw new Error(
      `No page .vue files found in "${pagesDirOption}" (layout.vue files only wrap pages). Add at least one page such as src/pages/index.vue.`,
    )
  }

  const seenHtml = new Map<string, string>()
  for (const route of routes) {
    const existing = seenHtml.get(route.htmlFileName)
    if (existing) {
      throw new Error(
        `Route output conflict: "${existing}" and "${route.entryFile}" both map to "${route.htmlFileName}". Check (group) directories, filenames, or .paths params.`,
      )
    }
    seenHtml.set(route.htmlFileName, route.entryFile)
  }

  return routes
}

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

export function isPageStructureFile(absFile: string, pagesRoot: string): boolean {
  const normFile = normalizeFsPath(path.resolve(absFile))
  const normRoot = normalizeFsPath(path.resolve(pagesRoot)).replace(/\/+$/, '')
  return (
    normFile.startsWith(`${normRoot}/`) &&
    (normFile.endsWith('.vue') ||
      /\.paths\.(?:ts|js|json)$/.test(normFile) ||
      /\.mts$|\.ts$/.test(normFile))
  )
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
