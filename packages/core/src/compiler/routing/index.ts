import type { CompilePageOptions, PageContext, PageMeta } from '../../types.js'
import { buildBrowserHrefHelperCode, resolvePageHref, type HrefResolveOptions } from './href.js'

export { buildBrowserHrefHelperCode, resolvePageHref, type HrefResolveOptions }

export function buildDefaultPageContext(
  options: CompilePageOptions,
  resolvedMeta?: PageMeta,
): PageContext {
  const raw = options.pageContext
  const baseRoute = options.routePath ?? '/'
  const rootPrefix = options.rootPrefix ?? './'
  const meta = resolvedMeta ?? raw?.meta
  return {
    pathname: raw?.pathname ?? baseRoute,
    route: raw?.route ?? baseRoute,
    params: raw?.params ? { ...raw.params } : {},
    rootPrefix: raw?.rootPrefix ?? rootPrefix,
    base: raw?.base ?? '/',
    ...(raw?.site !== undefined ? { site: raw.site } : {}),
    ...(raw?.url !== undefined ? { url: raw.url } : {}),
    ...(meta !== undefined ? { meta } : {}),
    frontmatter: raw?.frontmatter ? { ...raw.frontmatter } : {},
  }
}

export function maybePushHrefHelper(params: {
  helperLines: string[]
  browserReferencedIds: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  usesMacroHref?: boolean
  hasHrefProp?: boolean
  options: HrefResolveOptions
}): void {
  const shadowedByUser =
    !params.usesMacroHref && (params.declaredNames.has('href') || Boolean(params.hasHrefProp))
  if (params.browserReferencedIds.has('href') && !shadowedByUser) {
    params.helperLines.push(buildBrowserHrefHelperCode('href', params.options))
  }
}
