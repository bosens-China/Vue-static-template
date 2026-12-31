import fs from 'node:fs'
import path from 'node:path'
import type { ContentExtensionI18nConfig, PageRoute, VueStaticI18nOptions } from '../types.js'

const VALID_LOCALE_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
const LAYOUT_FILE = 'layout.vue'

export interface ResolvedI18nOptions {
  defaultLocale: string
  locales: readonly string[]
  localeSet: ReadonlySet<string>
  prefixDefaultLocale: boolean
  htmlLangs: Readonly<Record<string, string>>
  hreflang: boolean
}

export interface PrioritizedRouteCandidate<T> {
  htmlFileName: string
  entryFile: string
  priority: 0 | 1
  item: T
}

export interface I18nSiteRoutesIndex {
  unlocalizedRoutes: ReadonlySet<string>
  singleLocaleRoutes: Readonly<Record<string, string>>
  routesByLogicalKey: ReadonlyMap<string, ReadonlyMap<string, PageRoute>>
}

export function resolveI18nOptions(i18n?: VueStaticI18nOptions): ResolvedI18nOptions | undefined {
  if (!i18n) return undefined
  if (!Array.isArray(i18n.locales) || i18n.locales.length === 0) {
    throw new Error('[vite-plugin-vue-static] `i18n.locales` must be a non-empty array of strings.')
  }

  const localeSet = new Set<string>()
  const locales: string[] = []
  for (const raw of i18n.locales) {
    if (typeof raw !== 'string' || !VALID_LOCALE_SEGMENT_RE.test(raw)) {
      throw new Error(
        `[vite-plugin-vue-static] Invalid locale "${String(raw)}" in \`i18n.locales\`. Locales must be valid URL path segments matching /^[A-Za-z0-9][A-Za-z0-9_-]*$/.`,
      )
    }
    if (localeSet.has(raw)) {
      throw new Error(`[vite-plugin-vue-static] Duplicate locale "${raw}" in \`i18n.locales\`.`)
    }
    localeSet.add(raw)
    locales.push(raw)
  }

  if (typeof i18n.defaultLocale !== 'string' || !localeSet.has(i18n.defaultLocale)) {
    throw new Error(
      `[vite-plugin-vue-static] \`i18n.defaultLocale\` ("${String(i18n.defaultLocale)}") must be included in \`i18n.locales\` (${JSON.stringify(locales)}).`,
    )
  }

  const htmlLangs: Record<string, string> = {}
  if (i18n.htmlLangs) {
    for (const [key, value] of Object.entries(i18n.htmlLangs)) {
      if (typeof value === 'string' && value.trim().length > 0) {
        htmlLangs[key] = value.trim()
      }
    }
  }

  return {
    defaultLocale: i18n.defaultLocale,
    locales,
    localeSet,
    prefixDefaultLocale: i18n.prefixDefaultLocale ?? false,
    htmlLangs,
    hreflang: i18n.hreflang ?? true,
  }
}

export function toExtensionI18nConfig(
  i18n?: ResolvedI18nOptions,
): ContentExtensionI18nConfig | undefined {
  if (!i18n) return undefined
  return {
    defaultLocale: i18n.defaultLocale,
    locales: i18n.locales,
    prefixDefaultLocale: i18n.prefixDefaultLocale,
  }
}

export function needsLocalePrefix(i18n: ResolvedI18nOptions, locale: string): boolean {
  return i18n.prefixDefaultLocale || locale !== i18n.defaultLocale
}

export function resolveHtmlLang(i18n: ResolvedI18nOptions, locale: string): string {
  return i18n.htmlLangs[locale] ?? locale
}

export function isNotFoundRoute(
  route: Pick<PageRoute, 'pagePrefix' | 'logicalRoutePath' | 'routePattern'>,
): boolean {
  return (
    route.pagePrefix === '404' || route.logicalRoutePath === '/404' || route.routePattern === '/404'
  )
}

export function mergePrioritizedRoutes<T>(
  candidates: readonly PrioritizedRouteCandidate<T>[],
  onConflict: (
    existing: PrioritizedRouteCandidate<T>,
    incoming: PrioritizedRouteCandidate<T>,
  ) => void,
): T[] {
  const byHtml = new Map<string, PrioritizedRouteCandidate<T>>()
  const order: string[] = []
  for (const candidate of candidates) {
    const existing = byHtml.get(candidate.htmlFileName)
    if (!existing) {
      byHtml.set(candidate.htmlFileName, candidate)
      order.push(candidate.htmlFileName)
      continue
    }
    if (candidate.priority > existing.priority) {
      byHtml.set(candidate.htmlFileName, candidate)
    } else if (candidate.priority === existing.priority) {
      onConflict(existing, candidate)
    }
  }
  return order.map((key) => byHtml.get(key)!.item)
}

function isExistingFile(filePath: string): boolean {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

/**
 * Resolves the layout chain for a directory inside `<pagesRoot>/<localeDir>/...`.
 * At every depth (root and each mirrored subdirectory), a locale-specific `layout.vue`
 * replaces (rather than nests) the root-side `layout.vue` at the same depth.
 */
export function resolveLocaleDirLayouts(
  pagesRoot: string,
  localeDir: string,
  relDirSegments: readonly string[],
): string[] {
  const layouts: string[] = []
  for (let depth = 0; depth <= relDirSegments.length; depth++) {
    const sub = relDirSegments.slice(0, depth)
    const localeLayout = path.join(pagesRoot, localeDir, ...sub, LAYOUT_FILE)
    if (isExistingFile(localeLayout)) {
      layouts.push(localeLayout)
      continue
    }
    const rootLayout = path.join(pagesRoot, ...sub, LAYOUT_FILE)
    if (isExistingFile(rootLayout)) {
      layouts.push(rootLayout)
    }
  }
  return layouts
}

export function formatLogicalRoutePath(
  resolvedLogicalSegments: readonly string[],
  cleanUrls: boolean,
): string {
  const stem = resolvedLogicalSegments[resolvedLogicalSegments.length - 1] ?? 'index'
  const dirSegments = resolvedLogicalSegments.slice(0, -1)
  const pagePrefix = resolvedLogicalSegments.join('/')
  const useCleanDir = cleanUrls && stem !== 'index' && stem !== '404'
  if (stem === 'index') {
    return dirSegments.length === 0 ? '/' : `/${dirSegments.join('/')}/`
  }
  return useCleanDir ? `/${pagePrefix}/` : `/${pagePrefix}`
}

export function getRouteLogicalKey(route: PageRoute): string {
  return route.logicalRoutePath ?? route.routePattern ?? route.routePath
}

function normalizeLogicalKeyForLookup(raw: string): string {
  let p = raw.trim()
  if (!p.startsWith('/')) p = `/${p}`
  if (p.length > 1 && p.endsWith('/')) p = p.replace(/\/+$/, '') || '/'
  if (p === '/index') return '/'
  if (p.endsWith('/index')) return p.slice(0, -'/index'.length) || '/'
  return p
}

export function buildI18nSiteRoutesIndex(
  routes: readonly PageRoute[],
  i18n?: ResolvedI18nOptions,
): I18nSiteRoutesIndex | undefined {
  if (!i18n) return undefined
  const unlocalizedRoutes = new Set<string>()
  const unlocalizedNorm = new Set<string>()
  const routesByLogicalKey = new Map<string, Map<string, PageRoute>>()
  const localesByNormKey = new Map<string, Set<string>>()
  const rawKeysByNormKey = new Map<string, Set<string>>()

  for (const route of routes) {
    if (route.unlocalized) {
      const keys = [route.routePattern, route.logicalRoutePath, route.routePath]
      for (const key of keys) {
        if (!key) continue
        unlocalizedRoutes.add(key)
        unlocalizedNorm.add(normalizeLogicalKeyForLookup(key))
        if (key.length > 1 && key.endsWith('/')) {
          unlocalizedRoutes.add(key.slice(0, -1))
        }
      }
    }
    if (!route.locale) continue
    const logicalKey = getRouteLogicalKey(route)
    let byLocale = routesByLogicalKey.get(logicalKey)
    if (!byLocale) {
      byLocale = new Map<string, PageRoute>()
      routesByLogicalKey.set(logicalKey, byLocale)
    }
    byLocale.set(route.locale, route)

    if (!route.unlocalized) {
      const rawKeys = [route.routePattern, route.logicalRoutePath].filter(
        (key): key is string => typeof key === 'string' && key.length > 0,
      )
      if (rawKeys.length === 0 && route.routePath) rawKeys.push(route.routePath)
      for (const rawKey of rawKeys) {
        const norm = normalizeLogicalKeyForLookup(rawKey)
        let locales = localesByNormKey.get(norm)
        if (!locales) {
          locales = new Set<string>()
          localesByNormKey.set(norm, locales)
        }
        locales.add(route.locale)
        let raws = rawKeysByNormKey.get(norm)
        if (!raws) {
          raws = new Set<string>()
          rawKeysByNormKey.set(norm, raws)
        }
        raws.add(rawKey)
      }
    }
  }

  const singleLocaleRoutes: Record<string, string> = {}
  for (const [norm, locales] of localesByNormKey) {
    if (locales.size !== 1 || unlocalizedNorm.has(norm)) continue
    const soleLocale = [...locales][0]!
    for (const rawKey of rawKeysByNormKey.get(norm) ?? []) {
      singleLocaleRoutes[rawKey] = soleLocale
    }
  }

  return { unlocalizedRoutes, singleLocaleRoutes, routesByLogicalKey }
}

export function formatAlternateHref(
  targetHtmlFileName: string,
  rootPrefix: string,
  cleanUrls: boolean,
): string {
  const prefix = rootPrefix.endsWith('/') ? rootPrefix : `${rootPrefix}/`
  const clean = targetHtmlFileName.replace(/\\/g, '/').replace(/^\/+/, '')
  if (cleanUrls) {
    if (clean === 'index.html') return prefix
    if (clean.endsWith('/index.html')) return `${prefix}${clean.slice(0, -'index.html'.length)}`
  }
  return `${prefix}${clean}`
}

export function buildPageAlternates(params: {
  route: PageRoute
  siteIndex?: I18nSiteRoutesIndex
  i18n?: ResolvedI18nOptions
  rootPrefix: string
  cleanUrls: boolean
}): Partial<Record<string, string>> | undefined {
  const { route, siteIndex, i18n, rootPrefix, cleanUrls } = params
  if (!i18n || !siteIndex || !route.locale) return undefined
  const byLocale = siteIndex.routesByLogicalKey.get(getRouteLogicalKey(route))
  const alternates: Partial<Record<string, string>> = {}
  if (!byLocale) {
    alternates[route.locale] = formatAlternateHref(route.htmlFileName, rootPrefix, cleanUrls)
    return alternates
  }
  for (const loc of i18n.locales) {
    const target = byLocale.get(loc)
    if (target) {
      alternates[loc] = formatAlternateHref(target.htmlFileName, rootPrefix, cleanUrls)
    }
  }
  return alternates
}

export function buildPageHreflangLinks(params: {
  route: PageRoute
  siteIndex?: I18nSiteRoutesIndex
  i18n?: ResolvedI18nOptions
  buildAbsoluteUrl: (htmlFileName: string) => string | undefined
}): Array<Record<string, string>> {
  const { route, siteIndex, i18n, buildAbsoluteUrl } = params
  if (
    !i18n ||
    !i18n.hreflang ||
    !siteIndex ||
    !route.locale ||
    route.unlocalized ||
    isNotFoundRoute(route) ||
    route.pagePrefix.endsWith('/404')
  ) {
    return []
  }
  const byLocale = siteIndex.routesByLogicalKey.get(getRouteLogicalKey(route))
  if (!byLocale || byLocale.size === 0) return []

  const links: Array<Record<string, string>> = []
  for (const loc of i18n.locales) {
    const target = byLocale.get(loc)
    if (!target) continue
    const href = buildAbsoluteUrl(target.htmlFileName)
    if (href) {
      links.push({ rel: 'alternate', hreflang: resolveHtmlLang(i18n, loc), href })
    }
  }

  const defaultTarget = byLocale.get(i18n.defaultLocale)
  if (defaultTarget) {
    const defaultHref = buildAbsoluteUrl(defaultTarget.htmlFileName)
    if (defaultHref) {
      links.push({ rel: 'alternate', hreflang: 'x-default', href: defaultHref })
    }
  }

  return links
}

export function findLocalizedNotFoundRoute(
  reqPath: string,
  routes: readonly PageRoute[],
  i18n?: ResolvedI18nOptions,
): PageRoute | undefined {
  if (i18n) {
    const firstSeg = reqPath.replace(/^\/+/, '').split('/')[0] ?? ''
    if (firstSeg && i18n.localeSet.has(firstSeg)) {
      const localized = routes.find(
        (r) => r.pagePrefix === `${firstSeg}/404` || (r.locale === firstSeg && isNotFoundRoute(r)),
      )
      if (localized) return localized
    }
  }
  const rootNotFound = routes.find((r) => r.pagePrefix === '404')
  if (rootNotFound) return rootNotFound
  if (i18n) {
    return routes.find(
      (r) =>
        r.pagePrefix === `${i18n.defaultLocale}/404` ||
        (r.locale === i18n.defaultLocale && isNotFoundRoute(r)),
    )
  }
  return undefined
}
