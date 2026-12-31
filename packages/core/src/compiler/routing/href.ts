import type { PageI18nConfig } from '../../types.js'
import { markPureStaticCallable } from '../../utils/eval/web-globals.js'

export interface HrefResolveOptions {
  rootPrefix?: string
  cleanUrls?: boolean
  /** Set of non-root directory index routes without trailing slash (e.g. `'/playground'`). */
  indexRoutes?: ReadonlySet<string>
  /** Active page locale when `i18n` is enabled. */
  locale?: string
  /** Site i18n routing configuration. */
  i18n?: PageI18nConfig
}

export type ScopedPageHref = ((
  target: string,
  params?: Record<string, string | number>,
) => string) & {
  locale: (locale: string, target: string, params?: Record<string, string | number>) => string
}

const FILE_EXT_RE = /\.[a-zA-Z0-9]+$/

function splitUrlSuffix(target: string): { rawPath: string; suffix: string } {
  const qIdx = target.indexOf('?')
  const hIdx = target.indexOf('#')
  if (qIdx === -1 && hIdx === -1) return { rawPath: target, suffix: '' }
  const splitIdx = qIdx === -1 ? hIdx : hIdx === -1 ? qIdx : Math.min(qIdx, hIdx)
  return { rawPath: target.slice(0, splitIdx), suffix: target.slice(splitIdx) }
}

function normalizeRouteEntry(raw: string): string {
  let p = raw.trim()
  if (!p.startsWith('/')) p = `/${p}`
  if (p.length > 1 && p.endsWith('/')) p = p.replace(/\/+$/, '') || '/'
  if (p === '/index') return '/'
  if (p.endsWith('/index')) return p.slice(0, -'/index'.length) || '/'
  return p
}

function normalizeUnlocalizedRoutes(
  routes: ReadonlySet<string> | readonly string[] | undefined,
): Set<string> {
  const out = new Set<string>()
  if (!routes) return out
  for (const r of routes) {
    out.add(normalizeRouteEntry(r))
  }
  return out
}

function normalizeSingleLocaleRoutes(
  routes: Readonly<Record<string, string>> | undefined,
): Map<string, string> {
  const out = new Map<string, string>()
  if (!routes) return out
  for (const [route, locale] of Object.entries(routes)) {
    out.set(normalizeRouteEntry(route), locale)
  }
  return out
}

function stripLocalePrefix(
  normalized: string,
  locales: readonly string[],
): { locale: string | null; stripped: string } {
  if (normalized === '/' || locales.length === 0) return { locale: null, stripped: normalized }
  const rest = normalized.slice(1)
  const slashIdx = rest.indexOf('/')
  const firstSeg = slashIdx === -1 ? rest : rest.slice(0, slashIdx)
  if (!locales.includes(firstSeg)) return { locale: null, stripped: normalized }
  return {
    locale: firstSeg,
    stripped: slashIdx === -1 ? '/' : rest.slice(slashIdx),
  }
}

function shouldPrefixLocale(locale: string | undefined, i18n?: PageI18nConfig): locale is string {
  if (!i18n || !locale) return false
  if (i18n.prefixDefaultLocale) return true
  return locale !== i18n.defaultLocale
}

function resolveHrefInternal(
  target: string,
  params?: Record<string, string | number>,
  options?: HrefResolveOptions,
  explicitLocale?: string,
): string {
  const { rawPath, suffix } = splitUrlSuffix(target.trim())
  const prefixRaw = options?.rootPrefix ?? './'
  const prefix = prefixRaw.endsWith('/') ? prefixRaw : `${prefixRaw}/`
  const cleanUrls = options?.cleanUrls ?? false
  const i18n = options?.i18n

  if (explicitLocale !== undefined && i18n && !i18n.locales.includes(explicitLocale)) {
    throw new Error(
      `Unknown locale "${explicitLocale}" in href.locale("${explicitLocale}", "${target}"). Configured locales: ${i18n.locales.join(', ')}.`,
    )
  }

  let normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  let hadTrailingSlash = normalized.length > 1 && normalized.endsWith('/')
  if (hadTrailingSlash) normalized = normalized.replace(/\/+$/, '') || '/'
  if (normalized === '/index') {
    normalized = '/'
    hadTrailingSlash = true
  } else if (normalized.endsWith('/index')) {
    normalized = normalized.slice(0, -'/index'.length) || '/'
    hadTrailingSlash = true
  }

  let existingLocale: string | null = null
  let logicalPattern = normalized
  if (i18n && i18n.locales.length > 0) {
    const stripped = stripLocalePrefix(normalized, i18n.locales)
    existingLocale = stripped.locale
    logicalPattern = stripped.stripped
  }

  const lastPatternSeg = logicalPattern.slice(logicalPattern.lastIndexOf('/') + 1)
  const hasExplicitExt = FILE_EXT_RE.test(lastPatternSeg)
  const is404Route = logicalPattern === '/404'

  const substitutedLogical = logicalPattern.replace(/\[([^\]]+)\]/g, (_match, rawKey: string) => {
    const val = params?.[rawKey]
    if (val === undefined || val === '') {
      throw new Error(`Missing required route parameter "${rawKey}" in href("${target}").`)
    }
    return encodeURIComponent(String(val))
  })

  let localePrefix = ''
  if (i18n) {
    const unlocalized = normalizeUnlocalizedRoutes(i18n.unlocalizedRoutes)
    const isUnlocalized = unlocalized.has(logicalPattern) || unlocalized.has(substitutedLogical)
    if (!isUnlocalized) {
      if (explicitLocale !== undefined) {
        if (shouldPrefixLocale(explicitLocale, i18n)) localePrefix = `${explicitLocale}/`
      } else if (existingLocale !== null) {
        if (shouldPrefixLocale(existingLocale, i18n)) localePrefix = `${existingLocale}/`
      } else if (!hasExplicitExt) {
        const singleMap = normalizeSingleLocaleRoutes(i18n.singleLocaleRoutes)
        const targetLocale =
          singleMap.get(logicalPattern) ?? singleMap.get(substitutedLogical) ?? options?.locale
        if (shouldPrefixLocale(targetLocale, i18n)) localePrefix = `${targetLocale}/`
      }
    }
  }

  if (substitutedLogical === '/') {
    if (localePrefix) {
      return `${cleanUrls ? `${prefix}${localePrefix}` : `${prefix}${localePrefix}index.html`}${suffix}`
    }
    return `${cleanUrls ? prefix : `${prefix}index.html`}${suffix}`
  }

  const rel = substitutedLogical.slice(1)
  if (is404Route) {
    return `${prefix}${localePrefix}404.html${suffix}`
  }
  if (hasExplicitExt) {
    return `${prefix}${localePrefix}${rel}${suffix}`
  }

  const isDirIndex = hadTrailingSlash || Boolean(options?.indexRoutes?.has(`/${rel}`))
  if (cleanUrls) {
    return `${prefix}${localePrefix}${rel}/${suffix}`
  }
  return `${prefix}${localePrefix}${isDirIndex ? `${rel}/index.html` : `${rel}.html`}${suffix}`
}

export function resolvePageHref(
  target: string,
  params?: Record<string, string | number>,
  options?: HrefResolveOptions,
): string {
  return resolveHrefInternal(target, params, options)
}

export function resolveLocaleHref(
  locale: string,
  target: string,
  params?: Record<string, string | number>,
  options?: HrefResolveOptions,
): string {
  return resolveHrefInternal(target, params, options, locale)
}

markPureStaticCallable(resolvePageHref)
markPureStaticCallable(resolveLocaleHref)

export function createScopedPageHref(options: HrefResolveOptions): ScopedPageHref {
  const fn = markPureStaticCallable((target: string, params?: Record<string, string | number>) =>
    resolvePageHref(target, params, options),
  ) as ScopedPageHref
  fn.locale = markPureStaticCallable(
    (locale: string, target: string, params?: Record<string, string | number>) =>
      resolveLocaleHref(locale, target, params, options),
  )
  return fn
}

/** Browser `href(target, params)` helper (plus `href.locale`) with page prefix/locale baked in. */
export function buildBrowserHrefHelperCode(fnName: string, options: HrefResolveOptions): string {
  const prefixRaw = options.rootPrefix ?? './'
  const prefixLit = JSON.stringify(prefixRaw.endsWith('/') ? prefixRaw : `${prefixRaw}/`)
  if (!options.i18n) {
    return `${renderSimpleBrowserHrefHelper(`${fnName}(target, params)`, '', prefixLit, options)}\n${fnName}.locale = (_l, target, params) => ${fnName}(target, params)`
  }
  const activeLocaleLit = JSON.stringify(options.locale ?? options.i18n.defaultLocale)
  const core = renderI18nBrowserHrefHelper(
    `${fnName}(target, params, __loc, __exp)`,
    '',
    prefixLit,
    `__exp ? String(__loc) : ${activeLocaleLit}`,
    options.i18n,
    options,
  )
  return `${core}\n${fnName}.locale = (loc, target, params) => ${fnName}(target, params, loc, true)`
}

/**
 * Module-level helper for non-root components. Without `i18n`: `fnName(rp, target, params)`.
 * With `i18n`: `fnName(rp, loc, target, params, __exp)` so one component module serves all
 * directory depths and all locales.
 */
export function buildBrowserHrefHelperWithPrefixParam(
  fnName: string,
  options: Omit<HrefResolveOptions, 'rootPrefix' | 'locale'>,
): string {
  const prefixInit = `const __rp = String(rp).endsWith('/') ? String(rp) : String(rp) + '/';\n  `
  if (!options.i18n) {
    return renderSimpleBrowserHrefHelper(
      `${fnName}(rp, target, params)`,
      prefixInit,
      '__rp',
      options,
    )
  }
  return renderI18nBrowserHrefHelper(
    `${fnName}(rp, loc, target, params, __exp)`,
    prefixInit,
    '__rp',
    'loc == null ? "" : String(loc)',
    options.i18n,
    options,
  )
}

export function buildBrowserHrefBindingLine(
  helperFnName: string,
  rootPrefixVar: string,
  localeVar?: string,
): string {
  if (!localeVar) {
    return `const href = Object.assign((target, params) => ${helperFnName}(${rootPrefixVar}, target, params), { locale: (_l, target, params) => ${helperFnName}(${rootPrefixVar}, target, params) })`
  }
  return `const href = Object.assign((target, params) => ${helperFnName}(${rootPrefixVar}, ${localeVar}, target, params, false), { locale: (loc, target, params) => ${helperFnName}(${rootPrefixVar}, loc, target, params, true) })`
}

function renderSimpleBrowserHrefHelper(
  signature: string,
  prefixInit: string,
  prefixLit: string,
  options: Omit<HrefResolveOptions, 'rootPrefix' | 'locale' | 'i18n'>,
): string {
  const cleanUrlsLit = options.cleanUrls ? 'true' : 'false'
  const indexList = options.indexRoutes ? [...options.indexRoutes].sort() : []
  const indexInit =
    indexList.length > 0 ? `const __idx = new Set(${JSON.stringify(indexList)});\n  ` : ''
  const isDirCheck = indexList.length > 0 ? `hadSlash || __idx.has('/' + rel)` : `hadSlash`
  return `function ${signature} {
  ${prefixInit}${indexInit}const s = String(target).trim();
  const q = s.indexOf('?');
  const h = s.indexOf('#');
  const cut = q === -1 ? h : h === -1 ? q : Math.min(q, h);
  const raw = cut === -1 ? s : s.slice(0, cut);
  const suffix = cut === -1 ? '' : s.slice(cut);
  let p = raw.startsWith('/') ? raw : '/' + raw;
  let hadSlash = p.length > 1 && p.endsWith('/');
  if (hadSlash) p = p.replace(/\\/+$/, '') || '/';
  if (p === '/index') { p = '/'; hadSlash = true; }
  else if (p.endsWith('/index')) { p = p.slice(0, -6) || '/'; hadSlash = true; }
  const hasExt = /\\.[a-zA-Z0-9]+$/.test(p.slice(p.lastIndexOf('/') + 1));
  const is404 = p === '/404';
  const sub = p.replace(/\\[([^\\]]+)\\]/g, (_, k) => {
    const v = params?.[k];
    if (v === undefined || v === '') throw new Error('Missing required route parameter "' + k + '" in href("' + target + '").');
    return encodeURIComponent(String(v));
  });
  if (sub === '/') return (${cleanUrlsLit} ? ${prefixLit} : ${prefixLit} + 'index.html') + suffix;
  const rel = sub.slice(1);
  if (is404) return ${prefixLit} + '404.html' + suffix;
  if (hasExt) return ${prefixLit} + rel + suffix;
  if (${cleanUrlsLit}) return ${prefixLit} + rel + '/' + suffix;
  return ${prefixLit} + (${isDirCheck} ? rel + '/index.html' : rel + '.html') + suffix;
}`
}

function renderI18nBrowserHrefHelper(
  signature: string,
  prefixInit: string,
  prefixLit: string,
  localeExpr: string,
  i18n: PageI18nConfig,
  options: Omit<HrefResolveOptions, 'rootPrefix' | 'locale' | 'i18n'>,
): string {
  const cleanUrlsLit = options.cleanUrls ? 'true' : 'false'
  const indexList = options.indexRoutes ? [...options.indexRoutes].sort() : []
  const indexInit =
    indexList.length > 0 ? `const __idx = new Set(${JSON.stringify(indexList)});\n  ` : ''
  const isDirCheck = indexList.length > 0 ? `hadSlash || __idx.has('/' + rel)` : `hadSlash`
  const unlocList = [...normalizeUnlocalizedRoutes(i18n.unlocalizedRoutes)].sort()
  const unlocInit =
    unlocList.length > 0 ? `const __unloc = new Set(${JSON.stringify(unlocList)});\n  ` : ''
  const isUnlocCheck = unlocList.length > 0 ? `__unloc.has(lp) || __unloc.has(sub)` : 'false'
  const singleEntries = [...normalizeSingleLocaleRoutes(i18n.singleLocaleRoutes).entries()].sort(
    ([a], [b]) => a.localeCompare(b),
  )
  const singleInit =
    singleEntries.length > 0
      ? `const __single = new Map(${JSON.stringify(singleEntries)});\n  `
      : ''
  const singleLookup =
    singleEntries.length > 0 ? `(__single.get(lp) ?? __single.get(sub) ?? __cur)` : '__cur'
  const locsLit = JSON.stringify([...i18n.locales])
  const defLit = JSON.stringify(i18n.defaultLocale)
  const prefDefLit = i18n.prefixDefaultLocale ? 'true' : 'false'
  return `function ${signature} {
  ${prefixInit}${indexInit}${unlocInit}${singleInit}const __locs = new Set(${locsLit});
  const __cur = ${localeExpr};
  if (__exp && !__locs.has(__cur)) throw new Error('Unknown locale "' + __cur + '" in href.locale("' + __cur + '", "' + target + '").');
  const s = String(target).trim();
  const q = s.indexOf('?');
  const h = s.indexOf('#');
  const cut = q === -1 ? h : h === -1 ? q : Math.min(q, h);
  const raw = cut === -1 ? s : s.slice(0, cut);
  const suffix = cut === -1 ? '' : s.slice(cut);
  let p = raw.startsWith('/') ? raw : '/' + raw;
  let hadSlash = p.length > 1 && p.endsWith('/');
  if (hadSlash) p = p.replace(/\\/+$/, '') || '/';
  if (p === '/index') { p = '/'; hadSlash = true; }
  else if (p.endsWith('/index')) { p = p.slice(0, -6) || '/'; hadSlash = true; }
  let exLoc = null;
  let lp = p;
  if (p !== '/') {
    const rest = p.slice(1);
    const si = rest.indexOf('/');
    const seg = si === -1 ? rest : rest.slice(0, si);
    if (__locs.has(seg)) { exLoc = seg; lp = si === -1 ? '/' : rest.slice(si); }
  }
  const hasExt = /\\.[a-zA-Z0-9]+$/.test(lp.slice(lp.lastIndexOf('/') + 1));
  const is404 = lp === '/404';
  const sub = lp.replace(/\\[([^\\]]+)\\]/g, (_, k) => {
    const v = params?.[k];
    if (v === undefined || v === '') throw new Error('Missing required route parameter "' + k + '" in href("' + target + '").');
    return encodeURIComponent(String(v));
  });
  let lpfx = '';
  if (!(${isUnlocCheck})) {
    const useLoc = __exp ? __cur : exLoc !== null ? exLoc : (!hasExt ? ${singleLookup} : '');
    if (useLoc && (${prefDefLit} || useLoc !== ${defLit})) lpfx = useLoc + '/';
  }
  if (sub === '/') return (${cleanUrlsLit} ? ${prefixLit} + lpfx : ${prefixLit} + lpfx + 'index.html') + suffix;
  const rel = sub.slice(1);
  if (is404) return ${prefixLit} + lpfx + '404.html' + suffix;
  if (hasExt) return ${prefixLit} + lpfx + rel + suffix;
  if (${cleanUrlsLit}) return ${prefixLit} + lpfx + rel + '/' + suffix;
  return ${prefixLit} + lpfx + (${isDirCheck} ? rel + '/index.html' : rel + '.html') + suffix;
}`
}
