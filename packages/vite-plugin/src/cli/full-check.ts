import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { DEFAULT_LAYOUT_PATHS } from '../assets/build/layout-paths.js'
import { createSiteCompileSession } from '../assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from '../assets/helpers/static-assets.js'
import {
  checkCompiledPageLargeScript,
  resolveLargePageScriptThreshold,
  type ParsedLocalModuleInfo,
} from '../assets/report/audit/large-page-script.js'
import {
  collectImageDimensionDiagnostics,
  createImageDimensionResolverOptions,
} from '../assets/report/media/image-dimension-diagnostics.js'
import { createReferencedImageCollector } from '../assets/report/media/referenced-images.js'
import {
  createCheckStrictStaticDiagnostic,
  hasCompiledPageClientJs,
  matchesStrictStaticPattern,
} from '../assets/report/strict-static.js'
import { assertNoRouteStaticCollisions, loadStaticFileEntries } from '../assets/static-files.js'
import type { TimingRecorder } from '../assets/timings/index.js'
import { compileViteRoute } from '../extensions/compile-route.js'
import { wrapWithExtensionContexts } from '../extensions/index.js'
import { scanPages } from '../pages.js'
import { normalizeFsPath } from '../path-utils.js'
import { createStaticDataResolver } from '../resolver.js'
import { buildI18nSiteRoutesIndex, type ResolvedI18nOptions } from '../routing/i18n.js'
import type {
  ContentExtensionConfigContext,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../types.js'
import { checkPageStaticLinks, collectPublicDirFiles } from './links.js'

export interface FullCheckParams {
  resolvedConfig: ResolvedConfig
  pluginOptions: VueStaticPluginOptions
  pagesDirOption: string
  cleanUrls: boolean
  explicitBase: string | null
  indexRoutes: ReadonlySet<string>
  resolvedI18n?: ResolvedI18nOptions
  extCtx: ContentExtensionConfigContext
  timings: TimingRecorder
  referencedSrcImages: Set<string>
  pushDiag: (diag: CompileDiagnostic, defaultSeverity: 'error' | 'warn', source?: string) => void
  pushCaught: (err: unknown, fallbackFile: string, fallbackCode: string) => void
}

export async function runFullSiteCheck(params: FullCheckParams): Promise<number | null> {
  const {
    resolvedConfig,
    pluginOptions,
    pagesDirOption,
    cleanUrls,
    explicitBase,
    indexRoutes,
    resolvedI18n,
    extCtx,
    timings,
    referencedSrcImages,
    pushDiag,
    pushCaught,
  } = params

  const session = createSiteCompileSession({
    virtualPrefix: '\0vue-static:',
    devPrefix: '/__vue-static/',
    vendorPrefix: DEFAULT_LAYOUT_PATHS.vendorJsPrefix,
  })
  session.configure(resolvedConfig.root)
  const loadModule = (filePath: string) =>
    wrapWithExtensionContexts(pluginOptions.extensions, extCtx, () =>
      session.loadModule(filePath, resolvedConfig, () => undefined),
    )
  const baseResolveAssetUrl = createViteAssetUrlResolver({
    resolvedConfig,
    hashStrategy: pluginOptions.hash ?? 'all',
    emittedStaticAssets: session.emittedStaticAssets,
  })
  const resolver = createStaticDataResolver({
    root: resolvedConfig.root,
    aliases: resolvedConfig.resolve.alias,
    getServer: () => undefined,
    moduleCache: session.moduleCache,
    loadModule,
    resolveAssetUrl: (filePath, resolveOpts) => {
      referencedSrcImages.add(filePath)
      return baseResolveAssetUrl(filePath, resolveOpts)
    },
    ...createImageDimensionResolverOptions({
      enabled: pluginOptions.imageDimensions,
      publicDir: resolvedConfig.publicDir,
      explicitBase,
    }),
  })
  const imageCollector = createReferencedImageCollector({
    root: resolvedConfig.root,
    resolveImport: resolver.resolveImport,
    explicitBase,
  })
  imageCollector.collectFromHtmlShell()
  const routeOptions: VueStaticPluginOptions = { ...pluginOptions, onDiagnostic: undefined }
  const configuredStrictRule = pluginOptions.diagnostics?.rules?.STRICT_STATIC_VIOLATION
  const effectiveStrictStatic =
    pluginOptions.strictStatic ??
    (configuredStrictRule === 'error' || configuredStrictRule === 'warn' ? true : undefined)

  try {
    let routes: Awaited<ReturnType<typeof scanPages>> = []
    let scannedRouteCount: number | null = null
    const failedRouteEntries = new Set<string>()
    const stopScan = timings.start('scanPages')
    try {
      routes = await scanPages(
        resolvedConfig.root,
        pagesDirOption,
        cleanUrls,
        resolvedConfig.resolve.alias,
        loadModule,
        pluginOptions.extensions,
        {
          i18n: pluginOptions.i18n,
          onRouteError: (err, entryFile, fallbackCode) => {
            failedRouteEntries.add(normalizeFsPath(path.resolve(entryFile)))
            pushCaught(err, entryFile, fallbackCode)
          },
        },
      )
      scannedRouteCount = routes.length
      stopScan({ count: routes.length })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const fallbackCode = message.includes('Route output conflict')
        ? 'ROUTE_CONFLICT'
        : message.includes('missing a companion paths file')
          ? 'MISSING_PATHS_FILE'
          : 'COMPILE_ERROR'
      pushCaught(err, path.resolve(resolvedConfig.root, pagesDirOption), fallbackCode)
    }

    let staticFiles = new Map<string, StaticFileEntry>()
    try {
      staticFiles = await loadStaticFileEntries({
        root: resolvedConfig.root,
        pagesDirOption,
        aliases: resolvedConfig.resolve.alias,
        files: pluginOptions.files,
        loadModule,
      })
      assertNoRouteStaticCollisions(routes, staticFiles)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      pushCaught(
        err,
        path.resolve(resolvedConfig.root, pagesDirOption),
        message.includes('Route output conflict') ? 'ROUTE_CONFLICT' : 'COMPILE_ERROR',
      )
    }

    const knownOutputs = collectPublicDirFiles(resolvedConfig.publicDir)
    for (const r of routes) knownOutputs.add(r.htmlFileName)
    for (const f of staticFiles.values()) knownOutputs.add(f.fileName)

    const compiledPages: Array<{
      htmlFileName: string
      entryFile: string
      html: string
      scripts: Awaited<ReturnType<typeof compileViteRoute>>['result']['scripts']
      hasClientJs: boolean
      routePath: string
      routePattern?: string
      logicalRoutePath?: string
      pagePrefix: string
    }> = []

    const i18nSiteIndex = buildI18nSiteRoutesIndex(routes, resolvedI18n)
    const pageScriptThreshold = resolveLargePageScriptThreshold(pluginOptions)
    const localModuleMetaCache = new Map<string, ParsedLocalModuleInfo | null>()

    const stopCompile = timings.start('compileRoutes')
    for (const route of routes) {
      if (failedRouteEntries.has(normalizeFsPath(path.resolve(route.entryFile)))) continue
      try {
        const compiled = await compileViteRoute({
          route,
          resolvedConfig,
          resolver,
          options: routeOptions,
          pagesDirOption,
          cleanUrls,
          explicitBase,
          indexRoutes,
          i18nSiteIndex,
          session,
        })
        imageCollector.collectFromPage(compiled.result, route.entryFile)
        for (const w of compiled.result.warnings ?? []) pushDiag(w, 'warn')
        const largeScriptDiag = checkCompiledPageLargeScript({
          htmlFileName: route.htmlFileName,
          entryFile: route.entryFile,
          scripts: compiled.result.scripts,
          localModules: compiled.result.localModules,
          resolver,
          root: resolvedConfig.root,
          thresholdBytes: pageScriptThreshold,
          moduleMetaCache: localModuleMetaCache,
        })
        if (largeScriptDiag) pushDiag(largeScriptDiag, 'warn')
        const hasClientJs = hasCompiledPageClientJs(compiled.result)
        compiledPages.push({
          htmlFileName: route.htmlFileName,
          entryFile: route.entryFile,
          html: compiled.result.html,
          scripts: compiled.result.scripts,
          hasClientJs,
          routePath: route.routePath,
          routePattern: route.routePattern,
          logicalRoutePath: route.logicalRoutePath,
          pagePrefix: route.pagePrefix,
        })
      } catch (err) {
        pushCaught(err, route.entryFile, 'COMPILE_ERROR')
      }
    }
    stopCompile({ count: compiledPages.length })

    for (const imgFile of imageCollector.files) referencedSrcImages.add(imgFile)
    for (const asset of session.emittedStaticAssets.values()) knownOutputs.add(asset.fileName)

    const stopLinks = timings.start('checkLinks')
    for (const page of compiledPages) {
      if (
        effectiveStrictStatic &&
        page.hasClientJs &&
        (effectiveStrictStatic === true ||
          effectiveStrictStatic.some((p) => matchesStrictStaticPattern(page, p)))
      ) {
        pushDiag(createCheckStrictStaticDiagnostic({ ...page, root: resolvedConfig.root }), 'error')
      }
      for (const linkDiag of checkPageStaticLinks({
        html: page.html,
        htmlFileName: page.htmlFileName,
        entryFile: page.entryFile,
        explicitBase,
        knownOutputs,
        assetsDir: resolvedConfig.build?.assetsDir,
      })) {
        pushDiag(linkDiag, 'error')
      }
    }
    stopLinks({ count: compiledPages.length })
    for (const diag of collectImageDimensionDiagnostics({
      renderedHtmlPages: compiledPages,
      extraAssets: session.emittedStaticAssets.values(),
      explicitBase,
      resolvedConfig,
      pluginOptions,
    })) {
      pushDiag(diag, diag.severity ?? 'warn')
    }
    return scannedRouteCount
  } finally {
    await session.closeModuleRunner()
  }
}
