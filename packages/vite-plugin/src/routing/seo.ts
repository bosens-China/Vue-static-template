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

export function applySiteMetaDefaults(
  meta: PageMeta | undefined,
  options: Pick<VueStaticPluginOptions, 'metaDefaults'>,
): PageMeta | undefined {
  const defaults = options.metaDefaults
  if (!defaults) return meta

  const lang = meta?.lang ?? defaults.lang
  let title = meta?.title
  if (title !== undefined && title !== '' && defaults.titleTemplate) {
    title =
      typeof defaults.titleTemplate === 'function'
        ? defaults.titleTemplate(title)
        : defaults.titleTemplate.includes('%s')
          ? defaults.titleTemplate.replace(/%s/g, () => title!)
          : title
  }

  if (!meta && lang === undefined && title === undefined) return undefined
  return {
    ...meta,
    ...(lang !== undefined ? { lang } : {}),
    ...(title !== undefined ? { title } : {}),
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
}): PageContext {
  const { route, explicitBase, site, frontmatter, headings, meta } = params
  const hasPathBase = isPathOnlyBase(explicitBase)
  const routeBase = explicitBase === null || hasPathBase ? explicitBase : null
  const rootPrefix = computeRootPrefix(route.htmlFileName, routeBase)
  const pathname = buildRoutePathname(route.htmlFileName)
  const normalizedSite = site ? site.replace(/\/+$/, '') : undefined
  const base = routeBase ?? '/'

  let url: string | undefined
  if (normalizedSite) {
    let baseSubpath = hasPathBase ? explicitBase.replace(/\/+$/, '') : ''
    if (baseSubpath && siteAlreadyIncludesSubpath(normalizedSite, baseSubpath)) {
      baseSubpath = ''
    }
    url = `${normalizedSite}${baseSubpath}${pathname}`
  }

  return {
    pathname,
    route: route.routePattern ?? route.routePath,
    params: route.params ? { ...route.params } : {},
    rootPrefix,
    base,
    ...(normalizedSite !== undefined ? { site: normalizedSite } : {}),
    ...(url !== undefined ? { url } : {}),
    ...(meta !== undefined ? { meta } : {}),
    frontmatter: frontmatter ? { ...frontmatter } : {},
    headings: headings ? headings.map((h) => ({ depth: h.depth, text: h.text, id: h.id })) : [],
  }
}
