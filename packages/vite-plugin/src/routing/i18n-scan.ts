import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  inspectPageMetaLocales,
  type CompileDiagnostic,
  type PageI18nConfig,
  type PageMetaLocalesInspection,
} from '@vue-static-template/core'
import { viteCompilerRuntime } from '../dev/runtime.js'
import { normalizeFsPath } from '../path-utils.js'
import type { PageRoute } from '../types.js'
import type { I18nSiteRoutesIndex, ResolvedI18nOptions } from './i18n.js'

export interface PageMetaLocalesResolution {
  targetLocales: readonly string[]
  unlocalized: boolean
  hasStaticLang: boolean
}

export interface InspectedPageMetaLocales {
  locales: false | readonly string[] | undefined
  localesLoc?: { line: number; column: number }
  hasStaticLang: boolean
  staticLangLoc?: { line: number; column: number }
  source?: string
  error?: CompileDiagnostic
}

function toInspectedMeta(res: PageMetaLocalesInspection, source: string): InspectedPageMetaLocales {
  return {
    locales: res.locales,
    ...(res.localesLoc ? { localesLoc: res.localesLoc } : {}),
    hasStaticLang: res.staticLang !== undefined,
    ...(res.staticLangLoc ? { staticLangLoc: res.staticLangLoc } : {}),
    source,
    ...(res.error ? { error: res.error } : {}),
  }
}

export function inspectCachedVuePageMeta(
  entryFile: string,
  cache: Map<string, InspectedPageMetaLocales>,
): InspectedPageMetaLocales {
  const key = normalizeFsPath(path.resolve(entryFile))
  const cached = cache.get(key)
  if (cached) return cached

  const source = fs.readFileSync(entryFile, 'utf-8')
  const inspected = toInspectedMeta(
    inspectPageMetaLocales(source, entryFile, viteCompilerRuntime),
    source,
  )
  cache.set(key, inspected)
  return inspected
}

export function resolveValidatedTargetLocales(params: {
  entryFile: string
  explicitLocale?: string
  i18n: ResolvedI18nOptions
  metaLocales: false | readonly string[] | undefined
  hasStaticLang: boolean
  localesLoc?: { line: number; column: number }
  source?: string
}): PageMetaLocalesResolution {
  const { entryFile, explicitLocale, i18n, metaLocales, hasStaticLang, localesLoc, source } = params

  const throwInvalidMeta: (message: string) => never = (message) => {
    throw new VueStaticCompileError(
      enrichCompileDiagnostic(
        {
          code: 'INVALID_PAGE_META',
          severity: 'error',
          file: entryFile,
          ...(localesLoc ? { line: localesLoc.line, column: localesLoc.column } : {}),
          message,
        },
        source,
      ),
    )
  }

  if (explicitLocale) {
    if (metaLocales === false) {
      throwInvalidMeta(
        `\`definePageMeta({ locales: false })\` is not allowed inside explicit locale directory "${explicitLocale}/". Move the page out of "${explicitLocale}/" to opt out of locale routing.`,
      )
    }
    if (metaLocales !== undefined) {
      const invalid = metaLocales.find((loc) => loc !== explicitLocale)
      if (invalid !== undefined || metaLocales.length === 0) {
        throwInvalidMeta(
          `\`definePageMeta({ locales })\` inside explicit locale directory "${explicitLocale}/" cannot target other locales (${JSON.stringify(metaLocales)}).`,
        )
      }
    }
    return { targetLocales: [explicitLocale], unlocalized: false, hasStaticLang }
  }

  if (metaLocales === false) {
    return { targetLocales: [i18n.defaultLocale], unlocalized: true, hasStaticLang }
  }

  if (metaLocales !== undefined) {
    const deduped: string[] = []
    for (const loc of metaLocales) {
      if (!i18n.localeSet.has(loc)) {
        throwInvalidMeta(
          `Unknown locale "${loc}" in \`definePageMeta({ locales })\`. Configured \`i18n.locales\` are ${JSON.stringify(i18n.locales)}.`,
        )
      }
      if (!deduped.includes(loc)) deduped.push(loc)
    }
    return { targetLocales: deduped, unlocalized: false, hasStaticLang }
  }

  return { targetLocales: i18n.locales, unlocalized: false, hasStaticLang }
}

export function resolveVuePageLocalesFromDisk(params: {
  entryFile: string
  explicitLocale?: string
  i18n: ResolvedI18nOptions
  cache: Map<string, InspectedPageMetaLocales>
}): PageMetaLocalesResolution {
  const inspected = inspectCachedVuePageMeta(params.entryFile, params.cache)
  if (inspected.error) {
    throw new VueStaticCompileError(inspected.error)
  }
  return resolveValidatedTargetLocales({
    entryFile: params.entryFile,
    explicitLocale: params.explicitLocale,
    i18n: params.i18n,
    metaLocales: inspected.locales,
    hasStaticLang: inspected.hasStaticLang,
    localesLoc: inspected.localesLoc,
    source: inspected.source,
  })
}

export function checkLayoutLocalesMeta(
  layoutFile: string,
  cache: Map<string, InspectedPageMetaLocales>,
): CompileDiagnostic | null {
  let inspected: InspectedPageMetaLocales
  try {
    inspected = inspectCachedVuePageMeta(layoutFile, cache)
  } catch {
    return null
  }
  if (inspected.error) return inspected.error
  if (inspected.locales !== undefined) {
    return enrichCompileDiagnostic(
      {
        code: 'INVALID_PAGE_META',
        severity: 'error',
        file: layoutFile,
        ...(inspected.localesLoc
          ? { line: inspected.localesLoc.line, column: inspected.localesLoc.column }
          : {}),
        message: `\`definePageMeta({ locales })\` is not allowed in layout file "${path.basename(layoutFile)}". Declare \`locales\` on individual page files instead.`,
      },
      inspected.source,
    )
  }
  return null
}

export function createStaticLangMultiLocaleWarning(params: {
  entryFile: string
  root: string
  targetLocales: readonly string[]
  loc?: { line: number; column: number }
  source?: string
}): CompileDiagnostic {
  const relFile = normalizeFsPath(path.relative(params.root, params.entryFile))
  return enrichCompileDiagnostic(
    {
      code: 'STATIC_LANG_ON_MULTILOCALE_PAGE',
      severity: 'warn',
      file: params.entryFile,
      ...(params.loc ? { line: params.loc.line, column: params.loc.column } : {}),
      message: `Page "${relFile}" is generated for multiple locales (${params.targetLocales.join(', ')}) but hardcodes a static \`definePageMeta({ lang })\`, which overrides the automatic per-locale \`<html lang>\`.`,
    },
    params.source,
  )
}

export function computeRouteFileNames(
  outputSegments: readonly string[],
  cleanUrls: boolean,
): { pagePrefix: string; htmlFileName: string; routePath: string } {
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
  return { pagePrefix, htmlFileName, routePath }
}

export function deriveBatchSlug(rawSegments: readonly string[]): string {
  const slug = rawSegments
    .map((segment) => segment.replace(/\[([^\]]+)\]/g, '$1').replace(/[^a-zA-Z0-9]+/g, '-'))
    .map((segment) => segment.replace(/^-+|-+$/g, '').toLowerCase())
    .filter((segment) => segment.length > 0)
    .join('-')
  return slug || 'page'
}

export function buildScannedPageRoute(
  entryFile: string,
  outputSegments: readonly string[],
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
    | 'logicalRoutePath'
    | 'locale'
    | 'unlocalized'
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
  const { pagePrefix, htmlFileName, routePath } = computeRouteFileNames(outputSegments, cleanUrls)
  return {
    entryFile,
    htmlFileName,
    pagePrefix,
    routePath,
    ...(extra?.routePattern !== undefined ? { routePattern: extra.routePattern } : {}),
    ...(extra?.logicalRoutePath !== undefined ? { logicalRoutePath: extra.logicalRoutePath } : {}),
    ...(extra?.locale !== undefined ? { locale: extra.locale } : {}),
    ...(extra?.unlocalized ? { unlocalized: true } : {}),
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

export function toCorePageI18nConfig(
  i18n?: ResolvedI18nOptions,
  siteIndex?: I18nSiteRoutesIndex,
): PageI18nConfig | undefined {
  if (!i18n) return undefined
  const singleLocaleRoutes = siteIndex?.singleLocaleRoutes
  return {
    defaultLocale: i18n.defaultLocale,
    locales: i18n.locales,
    prefixDefaultLocale: i18n.prefixDefaultLocale,
    ...(siteIndex?.unlocalizedRoutes.size
      ? { unlocalizedRoutes: siteIndex.unlocalizedRoutes }
      : {}),
    ...(singleLocaleRoutes && Object.keys(singleLocaleRoutes).length > 0
      ? { singleLocaleRoutes }
      : {}),
  }
}
