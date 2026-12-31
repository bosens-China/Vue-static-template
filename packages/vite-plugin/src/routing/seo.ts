import type { ContentHeading, PageContext, PageMeta } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { computeRootPrefix } from '../pages.js'
import type { PageRoute, VueStaticPluginOptions } from '../types.js'

export function isPathOnlyBase(base: string | null | undefined): base is string {
  return Boolean(base && base.startsWith('/') && !base.startsWith('//'))
}

export function resolveRouteExplicitBase(
  explicitBase: string | null,
  resolvedConfig: Pick<ResolvedConfig, 'command' | 'base'>,
): string | null {
  if (explicitBase === null || isPathOnlyBase(explicitBase)) return explicitBase
  if (resolvedConfig.command === 'serve') {
    const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
    return devBase.endsWith('/') ? devBase : `${devBase}/`
  }
  return null
}

function siteAlreadyIncludesSubpath(normalizedSite: string, baseSubpath: string): boolean {
  try {
    const sitePath = new URL(normalizedSite).pathname.replace(/\/+$/, '')
    return sitePath === baseSubpath
  } catch {
    return normalizedSite.endsWith(baseSubpath)
  }
}

export interface I18nMetaContext {
  defaultLang?: string
  defaultCanonical?: string
  hreflangLinks?: readonly Record<string, string>[]
}

export function buildAbsoluteRouteUrl(
  htmlFileName: string,
  site: string | undefined,
  explicitBase: string | null,
): string | undefined {
  if (!site) return undefined
  const normalizedSite = site.replace(/\/+$/, '')
  const hasPathBase = isPathOnlyBase(explicitBase)
  let baseSubpath = hasPathBase ? explicitBase.replace(/\/+$/, '') : ''
  if (baseSubpath && siteAlreadyIncludesSubpath(normalizedSite, baseSubpath)) {
    baseSubpath = ''
  }
  const pathname = buildRoutePathname(htmlFileName)
  return `${normalizedSite}${baseSubpath}${pathname}`
}

function mergeDeduplicatedLinks(
  pageLinks: readonly Record<string, string>[] | undefined,
  extraLinks: readonly Record<string, string>[] | undefined,
): Array<Record<string, string>> | undefined {
  if (!extraLinks?.length) return pageLinks ? [...pageLinks] : undefined
  const result: Array<Record<string, string>> = pageLinks ? [...pageLinks] : []
  const seenHreflangs = new Set<string>()
  for (const link of result) {
    const relTokens = (link.rel ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    if (
      relTokens.includes('alternate') &&
      typeof link.hreflang === 'string' &&
      link.hreflang.trim()
    ) {
      seenHreflangs.add(link.hreflang.trim().toLowerCase())
    }
  }
  for (const link of extraLinks) {
    const key =
      typeof link.hreflang === 'string' && link.hreflang.trim()
        ? link.hreflang.trim().toLowerCase()
        : null
    if (key !== null && seenHreflangs.has(key)) continue
    if (key !== null) seenHreflangs.add(key)
    result.push(link)
  }
  return result
}

export function applySiteMetaDefaults(
  meta: PageMeta | undefined,
  options: Pick<VueStaticPluginOptions, 'metaDefaults'>,
  i18nContext?: I18nMetaContext,
): PageMeta | undefined {
  const defaults = options.metaDefaults
  const lang = meta?.lang ?? i18nContext?.defaultLang ?? defaults?.lang
  let title = meta?.title
  if (title !== undefined && title !== '' && defaults?.titleTemplate) {
    title =
      typeof defaults.titleTemplate === 'function'
        ? defaults.titleTemplate(title)
        : defaults.titleTemplate.includes('%s')
          ? defaults.titleTemplate.replace(/%s/g, () => title!)
          : title
  }
  const links = mergeDeduplicatedLinks(meta?.links, i18nContext?.hreflangLinks)
  const hasExplicitCanonicalLink = (links ?? []).some(
    (link) =>
      typeof link.rel === 'string' &&
      link.rel.toLowerCase().split(/\s+/).filter(Boolean).includes('canonical'),
  )
  const canonical =
    meta?.canonical !== undefined
      ? meta.canonical
      : hasExplicitCanonicalLink
        ? undefined
        : i18nContext?.defaultCanonical

  if (
    !meta &&
    lang === undefined &&
    title === undefined &&
    links === undefined &&
    canonical === undefined
  ) {
    return undefined
  }
  return {
    ...meta,
    ...(lang !== undefined ? { lang } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(canonical !== undefined ? { canonical } : {}),
    ...(links !== undefined ? { links } : {}),
  }
}

export function buildRoutePathname(htmlFileName: string): string {
  const clean = htmlFileName.replace(/\\/g, '/').replace(/^\/+/, '')
  if (clean === 'index.html') return '/'
  if (clean.endsWith('/index.html')) {
    return `/${clean.slice(0, -'index.html'.length)}`
  }
  return `/${clean}`
}

export function buildRoutePageContext(params: {
  route: PageRoute
  explicitBase: string | null
  site?: string
  frontmatter?: Record<string, unknown>
  headings?: readonly ContentHeading[]
  meta?: PageMeta
  locales?: readonly string[]
  defaultLocale?: string
  alternates?: Partial<Record<string, string>>
}): PageContext {
  const {
    route,
    explicitBase,
    site,
    frontmatter,
    headings,
    meta,
    locales,
    defaultLocale,
    alternates,
  } = params
  const hasPathBase = isPathOnlyBase(explicitBase)
  const routeBase = explicitBase === null || hasPathBase ? explicitBase : null
  const rootPrefix = computeRootPrefix(route.htmlFileName, routeBase)
  const pathname = buildRoutePathname(route.htmlFileName)
  const normalizedSite = site ? site.replace(/\/+$/, '') : undefined
  const base = routeBase ?? '/'
  const url = buildAbsoluteRouteUrl(route.htmlFileName, normalizedSite, explicitBase)

  return {
    pathname,
    route: route.routePattern ?? route.routePath,
    params: route.params ? { ...route.params } : {},
    rootPrefix,
    base,
    ...(normalizedSite !== undefined ? { site: normalizedSite } : {}),
    ...(url !== undefined ? { url } : {}),
    ...(meta !== undefined ? { meta } : {}),
    ...(route.locale !== undefined ? { locale: route.locale } : {}),
    ...(locales !== undefined ? { locales: [...locales] } : {}),
    ...(defaultLocale !== undefined ? { defaultLocale } : {}),
    ...(alternates !== undefined ? { alternates: { ...alternates } } : {}),
    frontmatter: frontmatter ? { ...frontmatter } : {},
    headings: headings ? headings.map((h) => ({ depth: h.depth, text: h.text, id: h.id })) : [],
  }
}
