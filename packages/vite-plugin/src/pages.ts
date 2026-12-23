import fs from 'node:fs'
import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import type { Alias } from 'vite'
import {
  assertValidRouteSegmentBrackets,
  findCompanionPathsFile,
  hasDynamicParam,
  loadPathsEntries,
  substituteRouteParams,
} from './assets/paths-loader.js'
import { buildExtensionMap, findContentExtension } from './extensions/index.js'
import { decodeDevPathname, normalizeFsPath } from './path-utils.js'
import type { ModuleLoader } from './resolver.js'
import type { ContentExtension, PageRoute } from './types.js'

const ROUTE_GROUP_RE = /^\(.+\)$/
const LAYOUT_FILE = 'layout.vue'

export interface ScanPagesOptions {
  /** Per-page error hook so `check --full` can keep checking unrelated routes. */
  onRouteError?: (err: unknown, entryFile: string, fallbackCode: string) => void
}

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
  extra?: Pick<
    PageRoute,
    | 'props'
    | 'meta'
    | 'frontmatter'
    | 'pathsFile'
    | 'styleFileName'
    | 'batchSlug'
    | 'routePattern'
    | 'params'
    | 'inheritedLayouts'
  >,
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
    ...(extra?.routePattern !== undefined ? { routePattern: extra.routePattern } : {}),
    ...(extra?.params ? { params: extra.params } : {}),
    layouts,
    ...(extra?.inheritedLayouts ? { inheritedLayouts: extra.inheritedLayouts } : {}),
    ...(extra?.props ? { props: extra.props } : {}),
    ...(extra?.meta ? { meta: extra.meta } : {}),
    ...(extra?.frontmatter ? { frontmatter: extra.frontmatter } : {}),
    ...(extra?.pathsFile ? { pathsFile: extra.pathsFile } : {}),
    ...(extra?.styleFileName ? { styleFileName: extra.styleFileName } : {}),
    ...(extra?.batchSlug ? { batchSlug: extra.batchSlug } : {}),
  }
}

async function walkPagesDir(
  dir: string,
  root: string,
  pagesRoot: string,
  ancestorLayouts: string[],
  urlSegments: string[],
  routes: PageRoute[],
  cleanUrls: boolean,
  extMap: ReadonlyMap<string, ContentExtension>,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
  onRouteError?: ScanPagesOptions['onRouteError'],
): Promise<void> {
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))

  const layoutPath = path.join(dir, LAYOUT_FILE)
  const hasLayout = entries.some((entry) => entry.isFile() && entry.name === LAYOUT_FILE)
  const nextLayouts = hasLayout ? [...ancestorLayouts, layoutPath] : ancestorLayouts

  for (const entry of entries) {
    if (!entry.isFile() || entry.name === LAYOUT_FILE) continue
    const isVue = entry.name.endsWith('.vue')
    const extMatch = isVue ? null : findContentExtension(entry.name, extMap)
    if (!isVue && !extMatch) continue

    const entryFile = path.join(dir, entry.name)
    const stem = isVue ? entry.name.slice(0, -4) : entry.name.slice(0, -extMatch!.ext.length)
    const rawSegments = [...urlSegments, stem]
    const routePattern =
      stem === 'index'
        ? urlSegments.length === 0
          ? '/'
          : `/${urlSegments.join('/')}/`
        : `/${rawSegments.join('/')}`

    if (extMatch) {
      const invalidSeg = rawSegments.find((seg) => seg.includes('[') || seg.includes(']'))
      if (invalidSeg) {
        throw new VueStaticCompileError({
          code: 'INVALID_ROUTE_SEGMENT',
          file: entryFile,
          message: `Dynamic route segment "${invalidSeg}" is not supported for content extension file "${normalizeFsPath(path.relative(root, entryFile))}". Use a static filename or a .vue dynamic page with a companion .paths.ts file.`,
        })
      }
      let inspection: ReturnType<NonNullable<ContentExtension['inspectPage']>> | undefined
      try {
        inspection = extMatch.handler.inspectPage?.({
          filePath: entryFile,
          source: fs.readFileSync(entryFile, 'utf-8'),
          root,
          pagesRoot,
        })
      } catch (err) {
        if (!onRouteError) throw err
        onRouteError(err, entryFile, 'INVALID_FRONTMATTER')
      }
      routes.push(
        buildRoute(
          entryFile,
          rawSegments,
          inspection?.layout === false ? [] : nextLayouts,
          cleanUrls,
          {
            routePattern,
            inheritedLayouts: nextLayouts,
            meta: inspection?.meta,
            frontmatter: inspection?.frontmatter,
          },
        ),
      )
      continue
    }

    for (const seg of rawSegments) {
      assertValidRouteSegmentBrackets(seg, entryFile)
    }
    const isDynamic = rawSegments.some((segment) => hasDynamicParam(segment))

    if (!isDynamic) {
      routes.push(buildRoute(entryFile, rawSegments, nextLayouts, cleanUrls, { routePattern }))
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
    let pathEntries: Awaited<ReturnType<typeof loadPathsEntries>>
    try {
      pathEntries = await loadPathsEntries(pathsFile, root, aliases, loadModule)
    } catch (err) {
      if (!onRouteError) throw err
      onRouteError(err, pathsFile, 'COMPILE_ERROR')
      continue
    }
    for (const item of pathEntries) {
      const resolvedSegments = substituteRouteParams(rawSegments, item.params, entryFile)
      routes.push(
        buildRoute(entryFile, resolvedSegments, nextLayouts, cleanUrls, {
          routePattern,
          params: item.params,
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
      pagesRoot,
      nextLayouts,
      nextSegments,
      routes,
      cleanUrls,
      extMap,
      aliases,
      loadModule,
      onRouteError,
    )
  }
}

export async function scanPages(
  root: string,
  pagesDirOption = 'src/pages',
  cleanUrls = false,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
  extensions?: readonly ContentExtension[],
  scanOptions?: ScanPagesOptions,
): Promise<PageRoute[]> {
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(root, pagesDirOption)

  if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) {
    throw new Error(
      `Pages directory "${pagesDirOption}" not found (resolved: ${pagesRoot}). Create src/pages/index.vue as your entry page.`,
    )
  }

  const extMap = buildExtensionMap(extensions)
  const routes: PageRoute[] = []
  let hadRouteErrors = false
  const onRouteError: ScanPagesOptions['onRouteError'] = scanOptions?.onRouteError
    ? (err, entryFile, fallbackCode) => {
        hadRouteErrors = true
        scanOptions.onRouteError!(err, entryFile, fallbackCode)
      }
    : undefined
  await walkPagesDir(
    pagesRoot,
    root,
    pagesRoot,
    [],
    [],
    routes,
    cleanUrls,
    extMap,
    aliases,
    loadModule,
    onRouteError,
  )

  if (routes.length === 0 && !hadRouteErrors) {
    throw new Error(
      `No page files found in "${pagesDirOption}" (layout.vue files only wrap pages). Add at least one page such as src/pages/index.vue.`,
    )
  }

  const seenHtml = new Map<string, string>()
  for (const route of routes) {
    const existing = seenHtml.get(route.htmlFileName)
    if (existing) {
      throw new VueStaticCompileError({
        code: 'ROUTE_CONFLICT',
        file: route.entryFile,
        message: `Route output conflict: "${existing}" and "${route.entryFile}" both map to "${route.htmlFileName}". Check (group) directories, filenames, or .paths params.`,
      })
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

export {
  isPageStructureFile,
  isTrackedDevFile,
  resolveRelativeVirtualId,
} from './routing/dev-match.js'
