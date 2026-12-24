import type { CompilePageOptions, PageContext, PageMeta } from '../../types.js'
import {
  buildBrowserHrefBindingLine,
  buildBrowserHrefHelperCode,
  buildBrowserHrefHelperWithPrefixParam,
  createScopedPageHref,
  resolvePageHref,
  type HrefResolveOptions,
} from './href.js'
export {
  collectNarrowedUsePageAccess,
  formatNarrowedPageLiteral,
  planRootPrefixForwarding,
  resolveRootPrefixAndChunks,
} from './page-narrow.js'

export {
  buildBrowserHrefHelperCode,
  createScopedPageHref,
  resolvePageHref,
  type HrefResolveOptions,
}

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
    headings: raw?.headings
      ? raw.headings.map((h) => ({ depth: h.depth, text: h.text, id: h.id }))
      : [],
  }
}

/**
 * Push the browser `href()` helper into module-level `helperLines`. Root pages bake the
 * prefix in as a literal. Non-root components receive `rootPrefix` only as an `init*()`
 * parameter, so they get a prefix-taking module helper plus a returned init-body binding
 * line (`const href = …`) that the caller must emit after the parameter/prop preamble.
 */
export function maybePushHrefHelper(params: {
  helperLines: string[]
  browserReferencedIds: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  usesMacroHref?: boolean
  hasHrefProp?: boolean
  options: HrefResolveOptions
  rootPrefixParam?: string
  allocateHelperName: () => string
}): string | null {
  const shadowedByUser =
    !params.usesMacroHref && (params.declaredNames.has('href') || Boolean(params.hasHrefProp))
  if (!params.browserReferencedIds.has('href') || shadowedByUser) return null
  if (!params.rootPrefixParam) {
    params.helperLines.push(buildBrowserHrefHelperCode('href', params.options))
    return null
  }
  const helperName = params.allocateHelperName()
  params.helperLines.push(buildBrowserHrefHelperWithPrefixParam(helperName, params.options))
  return buildBrowserHrefBindingLine(helperName, params.rootPrefixParam)
}
