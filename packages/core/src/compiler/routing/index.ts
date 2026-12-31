import type { CompilePageOptions, PageContext, PageMeta } from '../../types.js'
import {
  buildBrowserHrefBindingLine,
  buildBrowserHrefHelperCode,
  buildBrowserHrefHelperWithPrefixParam,
  createScopedPageHref,
  resolveLocaleHref,
  resolvePageHref,
  type HrefResolveOptions,
  type ScopedPageHref,
} from './href.js'
export {
  collectExcludedLocaleStaticNames,
  collectLocaleDerivedInfo,
  doesExprTouchLocale,
  prepareDynamicMountI18nForwarding,
  type DynamicMountI18nPlan,
  type ImplicitInitParam,
  type LiftedI18nProp,
  type LocaleDerivedInfo,
} from './i18n-lift.js'
export {
  collectNarrowedUsePageAccess,
  formatNarrowedPageLiteral,
  planRootPrefixForwarding,
  resolveRootPrefixAndChunks,
  type RootPrefixAndI18nPlan,
} from './page-narrow.js'

export {
  buildBrowserHrefHelperCode,
  createScopedPageHref,
  resolveLocaleHref,
  resolvePageHref,
  type HrefResolveOptions,
  type ScopedPageHref,
}

export function buildDefaultPageContext(
  options: CompilePageOptions,
  resolvedMeta?: PageMeta,
): PageContext {
  const raw = options.pageContext
  const baseRoute = options.routePath ?? '/'
  const rootPrefix = options.rootPrefix ?? './'
  const meta = resolvedMeta ?? raw?.meta
  const i18n = options.i18n
  const locale = raw?.locale ?? (i18n ? i18n.defaultLocale : undefined)
  const locales = raw?.locales ? [...raw.locales] : i18n ? [...i18n.locales] : undefined
  const defaultLocale = raw?.defaultLocale ?? i18n?.defaultLocale
  const alternates = raw?.alternates ? { ...raw.alternates } : undefined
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
    ...(locale !== undefined ? { locale } : {}),
    ...(locales !== undefined ? { locales } : {}),
    ...(defaultLocale !== undefined ? { defaultLocale } : {}),
    ...(alternates !== undefined ? { alternates } : {}),
  }
}

/**
 * Push the browser `href()` helper into module-level `helperLines`. Root pages bake the
 * prefix and active locale in as literals. Non-root components receive `rootPrefix` (and
 * `__vstLocale` when `i18n` is enabled) as `init*()` parameters, keeping one shared module.
 */
export function maybePushHrefHelper(params: {
  helperLines: string[]
  browserReferencedIds: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  usesMacroHref?: boolean
  hasHrefProp?: boolean
  options: HrefResolveOptions
  rootPrefixParam?: string
  localeParam?: string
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
  return buildBrowserHrefBindingLine(helperName, params.rootPrefixParam, params.localeParam)
}
