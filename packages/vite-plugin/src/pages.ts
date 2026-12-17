import fs from 'node:fs'
import path from 'node:path'
import type { Alias } from 'vite'
import {
  findCompanionPathsFile,
  hasDynamicParam,
  loadPathsEntries,
  substituteRouteParams,
} from './assets/paths-loader.js'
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
    const isDynamic = rawSegments.some((segment) => hasDynamicParam(segment))

    if (!isDynamic) {
      routes.push(buildRoute(entryFile, rawSegments, nextLayouts, cleanUrls))
      continue
    }

    const pathsFile = findCompanionPathsFile(entryFile)
    if (!pathsFile) {
      const relVue = path.relative(root, entryFile).split(path.sep).join('/')
      throw new Error(
        `动态页面 "${relVue}" 缺少配套的路径数据文件。请在同目录下创建 "${stem}.paths.ts"、"${stem}.paths.js" 或 "${stem}.paths.json"，导出包含 { params, props?, meta? } 的数组或函数。`,
      )
    }

    const batchSlug = deriveBatchSlug(rawSegments)
    const sharedStyleFileName = `assets/css/components/${batchSlug}.css`
    const pathEntries = await loadPathsEntries(pathsFile, root, aliases)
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
    await walkPagesDir(nextDir, root, nextLayouts, nextSegments, routes, cleanUrls, aliases)
  }
}

export async function scanPages(
  root: string,
  pagesDirOption = 'src/pages',
  cleanUrls = false,
  aliases?: readonly Alias[],
): Promise<PageRoute[]> {
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(root, pagesDirOption)

  if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) {
    throw new Error(
      `未找到页面目录 "${pagesDirOption}"（解析路径：${pagesRoot}）。请创建 src/pages/index.vue 作为站点入口页面。`,
    )
  }

  const routes: PageRoute[] = []
  await walkPagesDir(pagesRoot, root, [], [], routes, cleanUrls, aliases)

  if (routes.length === 0) {
    throw new Error(
      `页面目录 "${pagesDirOption}" 中未找到任何页面 .vue 文件（layout.vue 仅作为布局组件）。请至少添加一个页面，例如 src/pages/index.vue。`,
    )
  }

  const seenHtml = new Map<string, string>()
  for (const route of routes) {
    const existing = seenHtml.get(route.htmlFileName)
    if (existing) {
      throw new Error(
        `路由输出冲突："${existing}" 与 "${route.entryFile}" 均映射到 "${route.htmlFileName}"。请检查 (group) 目录、文件名或 .paths 参数。`,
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

export function matchDevRoute(rawUrl: string, routes: PageRoute[]): PageRoute | null {
  const pathname = (rawUrl.split('?')[0] ?? '/').split('#')[0] ?? '/'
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
