import fs from 'node:fs'
import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import type { Alias } from 'vite'
import {
  assertValidRouteSegmentBrackets,
  findCompanionPathsFile,
  hasDynamicParam,
  loadPathsEntriesForLocales,
  substituteRouteParams,
} from './assets/paths-loader.js'
import { DEFAULT_LAYOUT_PATHS } from './assets/build/layout-paths.js'
import { buildExtensionMap, findContentExtension } from './extensions/index.js'
import { normalizeFsPath } from './path-utils.js'
import type { ModuleLoader } from './resolver.js'
import {
  buildScannedPageRoute,
  checkLayoutLocalesMeta,
  deriveBatchSlug,
  resolveVuePageLocalesFromDisk,
  type InspectedPageMetaLocales,
} from './routing/i18n-scan.js'
import {
  formatLogicalRoutePath,
  mergePrioritizedRoutes,
  needsLocalePrefix,
  resolveI18nOptions,
  resolveLocaleDirLayouts,
  type PrioritizedRouteCandidate,
  type ResolvedI18nOptions,
} from './routing/i18n.js'
import type { ContentExtension, PageRoute, VueStaticI18nOptions } from './types.js'

const ROUTE_GROUP_RE = /^\(.+\)$/
const LAYOUT_FILE = 'layout.vue'

export interface ScanPagesOptions {
  /** Per-page error hook so `check --full` can keep checking unrelated routes. */
  onRouteError?: (err: unknown, entryFile: string, fallbackCode: string) => void
  /** Active i18n routing configuration. */
  i18n?: VueStaticI18nOptions
}

interface WalkContext {
  root: string
  pagesRoot: string
  cleanUrls: boolean
  extMap: ReadonlyMap<string, ContentExtension>
  aliases?: readonly Alias[]
  loadModule?: ModuleLoader
  onRouteError?: ScanPagesOptions['onRouteError']
  i18n?: ResolvedI18nOptions
  metaCache: Map<string, InspectedPageMetaLocales>
  candidates: PrioritizedRouteCandidate<PageRoute>[]
}

async function walkPagesDir(
  dir: string,
  ancestorLayouts: string[],
  urlSegments: string[],
  ctx: WalkContext,
  explicitLocale?: string,
  localeRelDirs: readonly string[] = [],
): Promise<void> {
  const { root, pagesRoot, cleanUrls, extMap, aliases, loadModule, onRouteError, i18n } = ctx
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))

  const layoutPath = path.join(dir, LAYOUT_FILE)
  const hasLayout = entries.some((entry) => entry.isFile() && entry.name === LAYOUT_FILE)
  if (hasLayout && i18n) {
    const layoutDiag = checkLayoutLocalesMeta(layoutPath, ctx.metaCache)
    if (layoutDiag) {
      const err = new VueStaticCompileError(layoutDiag)
      if (!onRouteError) throw err
      onRouteError(err, layoutPath, 'INVALID_PAGE_META')
    }
  }
  const nextLayouts = explicitLocale
    ? resolveLocaleDirLayouts(pagesRoot, explicitLocale, localeRelDirs)
    : hasLayout
      ? [...ancestorLayouts, layoutPath]
      : ancestorLayouts
  const priority: 0 | 1 = explicitLocale ? 1 : 0
  const pushRoute = (route: PageRoute): void => {
    ctx.candidates.push({
      htmlFileName: route.htmlFileName,
      entryFile: route.entryFile,
      priority,
      item: route,
    })
  }

  for (const entry of entries) {
    if (!entry.isFile() || entry.name === LAYOUT_FILE) continue
    const isVue = entry.name.endsWith('.vue')
    const extMatch = isVue ? null : findContentExtension(entry.name, extMap)
    if (!isVue && !extMatch) continue

    const entryFile = path.join(dir, entry.name)
    const stem = isVue ? entry.name.slice(0, -4) : entry.name.slice(0, -extMatch!.ext.length)
    const rawSegments = [...urlSegments, stem]
    const routePattern =
      stem === 'index'
        ? urlSegments.length === 0
          ? '/'
          : `/${urlSegments.join('/')}/`
        : `/${rawSegments.join('/')}`

    if (extMatch) {
      const invalidSeg = rawSegments.find((seg) => seg.includes('[') || seg.includes(']'))
      if (invalidSeg) {
        throw new VueStaticCompileError({
          code: 'INVALID_ROUTE_SEGMENT',
          file: entryFile,
          message: `Dynamic route segment "${invalidSeg}" is not supported for content extension file "${normalizeFsPath(path.relative(root, entryFile))}". Use a static filename or a .vue dynamic page with a companion .paths.ts file.`,
        })
      }
      let inspection: ReturnType<NonNullable<ContentExtension['inspectPage']>> | undefined
      try {
        inspection = extMatch.handler.inspectPage?.({
          filePath: entryFile,
          source: fs.readFileSync(entryFile, 'utf-8'),
          root,
          pagesRoot,
        })
      } catch (err) {
        if (!onRouteError) throw err
        onRouteError(err, entryFile, 'INVALID_FRONTMATTER')
      }
      const locale = i18n ? (explicitLocale ?? i18n.defaultLocale) : undefined
      const outputSegments =
        i18n && locale && needsLocalePrefix(i18n, locale) ? [locale, ...rawSegments] : rawSegments
      pushRoute(
        buildScannedPageRoute(
          entryFile,
          outputSegments,
          inspection?.layout === false ? [] : nextLayouts,
          cleanUrls,
          {
            routePattern,
            ...(i18n
              ? { logicalRoutePath: formatLogicalRoutePath(rawSegments, cleanUrls), locale }
              : {}),
            inheritedLayouts: nextLayouts,
            meta: inspection?.meta,
            frontmatter: inspection?.frontmatter,
          },
        ),
      )
      continue
    }

    for (const seg of rawSegments) {
      assertValidRouteSegmentBrackets(seg, entryFile)
    }
    const isDynamic = rawSegments.some((segment) => hasDynamicParam(segment))

    let targetLocales: readonly (string | undefined)[] = [undefined]
    let unlocalized = false
    if (i18n) {
      try {
        const resolved = resolveVuePageLocalesFromDisk({
          entryFile,
          explicitLocale,
          i18n,
          cache: ctx.metaCache,
        })
        targetLocales = resolved.targetLocales
        unlocalized = resolved.unlocalized
      } catch (err) {
        if (!onRouteError) throw err
        onRouteError(err, entryFile, 'INVALID_PAGE_META')
        continue
      }
    }

    if (!isDynamic) {
      const logicalRoutePath = i18n ? formatLogicalRoutePath(rawSegments, cleanUrls) : undefined
      for (const locale of targetLocales) {
        const outputSegments =
          i18n && !unlocalized && locale && needsLocalePrefix(i18n, locale)
            ? [locale, ...rawSegments]
            : rawSegments
        pushRoute(
          buildScannedPageRoute(entryFile, outputSegments, nextLayouts, cleanUrls, {
            routePattern,
            ...(logicalRoutePath !== undefined ? { logicalRoutePath } : {}),
            ...(locale !== undefined ? { locale } : {}),
            ...(unlocalized ? { unlocalized: true } : {}),
          }),
        )
      }
      continue
    }

    const pathsFile = findCompanionPathsFile(entryFile)
    if (!pathsFile) {
      const relVue = normalizeFsPath(path.relative(root, entryFile))
      throw new Error(
        `Dynamic page "${relVue}" is missing a companion paths file. Create "${stem}.paths.ts", "${stem}.paths.js", or "${stem}.paths.json" exporting an array (or function returning an array) of { params, props?, meta? } entries.`,
      )
    }

    const batchSlug = deriveBatchSlug(
      explicitLocale ? [explicitLocale, ...rawSegments] : rawSegments,
    )
    const sharedStyleFileName = `${DEFAULT_LAYOUT_PATHS.cssComponentsPrefix}${batchSlug}.css`
    let localeBatches: Awaited<ReturnType<typeof loadPathsEntriesForLocales>>
    try {
      localeBatches = await loadPathsEntriesForLocales({
        pathsFile,
        locales: targetLocales,
        root,
        aliases,
        loadModule,
      })
    } catch (err) {
      if (!onRouteError) throw err
      onRouteError(err, pathsFile, 'COMPILE_ERROR')
      continue
    }
    for (const { locale, entries: pathEntries } of localeBatches) {
      for (const item of pathEntries) {
        const resolvedLogicalSegments = substituteRouteParams(rawSegments, item.params, entryFile)
        const logicalRoutePath = i18n
          ? formatLogicalRoutePath(resolvedLogicalSegments, cleanUrls)
          : undefined
        const outputSegments =
          i18n && !unlocalized && locale && needsLocalePrefix(i18n, locale)
            ? [locale, ...resolvedLogicalSegments]
            : resolvedLogicalSegments
        pushRoute(
          buildScannedPageRoute(entryFile, outputSegments, nextLayouts, cleanUrls, {
            routePattern,
            ...(logicalRoutePath !== undefined ? { logicalRoutePath } : {}),
            ...(locale !== undefined ? { locale } : {}),
            ...(unlocalized ? { unlocalized: true } : {}),
            params: item.params,
            props: item.props,
            meta: item.meta,
            pathsFile,
            styleFileName: sharedStyleFileName,
            batchSlug,
          }),
        )
      }
    }
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue

    const nextDir = path.join(dir, entry.name)
    if (!explicitLocale && dir === pagesRoot && i18n?.localeSet.has(entry.name)) {
      await walkPagesDir(nextDir, [], [], ctx, entry.name, [])
      continue
    }
    const nextSegments = ROUTE_GROUP_RE.test(entry.name)
      ? urlSegments
      : [...urlSegments, entry.name]
    await walkPagesDir(
      nextDir,
      nextLayouts,
      nextSegments,
      ctx,
      explicitLocale,
      explicitLocale ? [...localeRelDirs, entry.name] : localeRelDirs,
    )
  }
}

export async function scanPages(
  root: string,
  pagesDirOption = 'src/pages',
  cleanUrls = false,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
  extensions?: readonly ContentExtension[],
  scanOptions?: ScanPagesOptions,
): Promise<PageRoute[]> {
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(root, pagesDirOption)

  if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) {
    throw new Error(
      `Pages directory "${pagesDirOption}" not found (resolved: ${pagesRoot}). Create src/pages/index.vue as your entry page.`,
    )
  }

  const i18n = resolveI18nOptions(scanOptions?.i18n)
  const extMap = buildExtensionMap(extensions)
  const candidates: PrioritizedRouteCandidate<PageRoute>[] = []
  let hadRouteErrors = false
  const onRouteError: ScanPagesOptions['onRouteError'] = scanOptions?.onRouteError
    ? (err, entryFile, fallbackCode) => {
        hadRouteErrors = true
        scanOptions.onRouteError!(err, entryFile, fallbackCode)
      }
    : undefined

  await walkPagesDir(pagesRoot, [], [], {
    root,
    pagesRoot,
    cleanUrls,
    extMap,
    aliases,
    loadModule,
    onRouteError,
    i18n,
    metaCache: new Map(),
    candidates,
  })

  if (candidates.length === 0 && !hadRouteErrors) {
    throw new Error(
      `No page files found in "${pagesDirOption}" (layout.vue files only wrap pages). Add at least one page such as src/pages/index.vue.`,
    )
  }

  return mergePrioritizedRoutes(candidates, (existing, incoming) => {
    throw new VueStaticCompileError({
      code: 'ROUTE_CONFLICT',
      file: incoming.entryFile,
      message: `Route output conflict: "${existing.entryFile}" and "${incoming.entryFile}" both map to "${incoming.htmlFileName}". Check (group) directories, filenames, or .paths params.`,
    })
  })
}

export {
  computeRootPrefix,
  isPageStructureFile,
  isTrackedDevFile,
  matchDevRoute,
  normalizeExplicitBase,
  resolveAssetHref,
  resolveRelativeVirtualId,
  stripDevBase,
} from './routing/dev-match.js'
