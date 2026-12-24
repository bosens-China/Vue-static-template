import { markPureStaticCallable } from '../../utils/eval/web-globals.js'

export interface HrefResolveOptions {
  rootPrefix?: string
  cleanUrls?: boolean
  /** Set of non-root directory index routes without trailing slash (e.g. `'/playground'`). */
  indexRoutes?: ReadonlySet<string>
}

const FILE_EXT_RE = /\.[a-zA-Z0-9]+$/

function splitUrlSuffix(target: string): { rawPath: string; suffix: string } {
  const qIdx = target.indexOf('?')
  const hIdx = target.indexOf('#')
  if (qIdx === -1 && hIdx === -1) return { rawPath: target, suffix: '' }
  const splitIdx = qIdx === -1 ? hIdx : hIdx === -1 ? qIdx : Math.min(qIdx, hIdx)
  return { rawPath: target.slice(0, splitIdx), suffix: target.slice(splitIdx) }
}

export function resolvePageHref(
  target: string,
  params?: Record<string, string | number>,
  options?: HrefResolveOptions,
): string {
  const { rawPath, suffix } = splitUrlSuffix(target.trim())
  const prefixRaw = options?.rootPrefix ?? './'
  const prefix = prefixRaw.endsWith('/') ? prefixRaw : `${prefixRaw}/`
  const cleanUrls = options?.cleanUrls ?? false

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

  const lastPatternSeg = normalized.slice(normalized.lastIndexOf('/') + 1)
  const hasExplicitExt = FILE_EXT_RE.test(lastPatternSeg)
  const is404Route = normalized === '/404'

  const substituted = normalized.replace(/\[([^\]]+)\]/g, (_match, rawKey: string) => {
    const val = params?.[rawKey]
    if (val === undefined || val === '') {
      throw new Error(`Missing required route parameter "${rawKey}" in href("${target}").`)
    }
    return encodeURIComponent(String(val))
  })

  if (substituted === '/') {
    return `${cleanUrls ? prefix : `${prefix}index.html`}${suffix}`
  }

  const rel = substituted.slice(1)
  if (is404Route) {
    return `${prefix}404.html${suffix}`
  }
  if (hasExplicitExt) {
    return `${prefix}${rel}${suffix}`
  }

  const isDirIndex = hadTrailingSlash || Boolean(options?.indexRoutes?.has(`/${rel}`))
  if (cleanUrls) {
    return `${prefix}${rel}/${suffix}`
  }
  return `${prefix}${isDirIndex ? `${rel}/index.html` : `${rel}.html`}${suffix}`
}

markPureStaticCallable(resolvePageHref)

export function createScopedPageHref(
  options: HrefResolveOptions,
): (target: string, params?: Record<string, string | number>) => string {
  return markPureStaticCallable((target: string, params?: Record<string, string | number>) =>
    resolvePageHref(target, params, options),
  )
}

/** Browser `href(target, params)` helper with the page's root prefix baked in as a literal. */
export function buildBrowserHrefHelperCode(fnName: string, options: HrefResolveOptions): string {
  const prefixRaw = options.rootPrefix ?? './'
  const prefixLit = JSON.stringify(prefixRaw.endsWith('/') ? prefixRaw : `${prefixRaw}/`)
  return renderBrowserHrefHelper(`${fnName}(target, params)`, '', prefixLit, options)
}

/**
 * Module-level `fnName(rootPrefix, target, params)` helper for non-root components, whose root
 * prefix is only known per `init*()` call. The caller binds `href` inside the init body (see
 * {@link buildBrowserHrefBindingLine}), so the helper never reads init-scoped variables.
 */
export function buildBrowserHrefHelperWithPrefixParam(
  fnName: string,
  options: Omit<HrefResolveOptions, 'rootPrefix'>,
): string {
  const prefixInit = `const __rp = String(rp).endsWith('/') ? String(rp) : String(rp) + '/';\n  `
  return renderBrowserHrefHelper(`${fnName}(rp, target, params)`, prefixInit, '__rp', options)
}

export function buildBrowserHrefBindingLine(helperFnName: string, rootPrefixVar: string): string {
  return `const href = (target, params) => ${helperFnName}(${rootPrefixVar}, target, params)`
}

function renderBrowserHrefHelper(
  signature: string,
  prefixInit: string,
  prefixLit: string,
  options: Omit<HrefResolveOptions, 'rootPrefix'>,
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
