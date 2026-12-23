import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { resolveConfig, type ResolvedConfig } from 'vite'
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
import {
  resolveLargeImageThreshold,
  scanProjectLargeImages,
} from '../assets/report/media/large-image.js'
import { createReferencedImageCollector } from '../assets/report/media/referenced-images.js'
import {
  createCheckStrictStaticDiagnostic,
  hasCompiledPageClientJs,
  matchesStrictStaticPattern,
} from '../assets/report/strict-static.js'
import { assertNoRouteStaticCollisions, loadStaticFileEntries } from '../assets/static-files.js'
import { resolveDiagnosticSeverity } from '../diagnostics/index.js'
import { compileViteRoute } from '../extensions/compile-route.js'
import { notifyExtensionsConfigured, wrapWithExtensionContexts } from '../extensions/index.js'
import { normalizeExplicitBase, scanPages } from '../pages.js'
import { normalizeFsPath } from '../path-utils.js'
import { createStaticDataResolver } from '../resolver.js'
import { syncProjectRoutesDts } from '../routing/routes-dts.js'
import type {
  CheckSiteOptions,
  CheckSiteResult,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../types.js'
import { createTimingRecorder } from '../assets/timings/index.js'
import { checkPageStaticLinks, collectPublicDirFiles } from './links.js'
import { collectProjectFiles, scanProjectSourceFiles, scanStaticPageStructure } from './scan.js'

export type { CheckSiteOptions, CheckSiteResult }

const STRUCTURE_ERROR_CODES = new Set([
  'MISSING_PAGES_DIR',
  'INVALID_ROUTE_SEGMENT',
  'MISSING_PATHS_FILE',
  'ROUTE_CONFLICT',
])

function extractPluginApi(config: ResolvedConfig): {
  options: VueStaticPluginOptions
  hasExplicitBaseGetter: boolean
  explicitBase: string | null
} {
  for (const plugin of config.plugins) {
    if (plugin.name === 'vite-plugin-vue-static') {
      const api = plugin.api as
        | {
            getOptions?: () => VueStaticPluginOptions
            getExplicitBase?: () => string | null
          }
        | undefined
      const hasExplicitBaseGetter = typeof api?.getExplicitBase === 'function'
      return {
        options: api?.getOptions?.() ?? {},
        hasExplicitBaseGetter,
        explicitBase: hasExplicitBaseGetter ? api!.getExplicitBase!() : null,
      }
    }
  }
  return { options: {}, hasExplicitBaseGetter: false, explicitBase: null }
}

export async function checkSite(options: CheckSiteOptions = {}): Promise<CheckSiteResult> {
  const startedAt = Date.now()
  const timings = createTimingRecorder(options.timings === true)
  const mode: 'fast' | 'full' = options.full ? 'full' : 'fast'
  const root = path.resolve(options.root ?? process.cwd())
  const resolvedConfig = await resolveConfig(
    { root, configFile: options.configFile, logLevel: 'silent' },
    'build',
  )
  const pluginApi = extractPluginApi(resolvedConfig)
  const pluginOptions: VueStaticPluginOptions = {
    ...pluginApi.options,
    ...options.pluginOptions,
  }
  const pagesDirOption = pluginOptions.pagesDir ?? 'src/pages'
  const cleanUrls = pluginOptions.cleanUrls ?? false
  const explicitBase = pluginApi.hasExplicitBaseGetter
    ? pluginApi.explicitBase
    : resolvedConfig.base === '/'
      ? null
      : normalizeExplicitBase(resolvedConfig.base)
  const outDirAbs = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir ?? 'dist')
  const { indexRoutes } = syncProjectRoutesDts({
    root: resolvedConfig.root,
    pagesDirOption,
    extensions: pluginOptions.extensions,
    write: pluginOptions.writeRoutesDts,
  })
  const extCtx = { root: resolvedConfig.root, pagesDir: pagesDirOption, cleanUrls, explicitBase }
  notifyExtensionsConfigured(pluginOptions.extensions, extCtx)

  const rawDiagnostics: Array<{
    diag: CompileDiagnostic
    source?: string
    defaultSeverity: 'error' | 'warn'
  }> = []
  const pushDiag = (
    diag: CompileDiagnostic,
    defaultSeverity: 'error' | 'warn',
    source?: string,
  ): void => {
    rawDiagnostics.push({ diag, source, defaultSeverity })
  }
  const pushCaught = (err: unknown, fallbackFile: string, fallbackCode: string): void => {
    if (err instanceof VueStaticCompileError) {
      pushDiag(err.diagnostic, 'error')
      return
    }
    const message = err instanceof Error ? err.message : String(err)
    pushDiag({ code: fallbackCode, file: fallbackFile, message }, 'error')
  }

  const { vueFiles, scriptFiles } = collectProjectFiles(resolvedConfig.root, outDirAbs)
  const stopSources = timings.start('scanSources')
  scanProjectSourceFiles(vueFiles, scriptFiles, pushDiag)
  stopSources({ count: vueFiles.length + scriptFiles.length })

  const readOnlyResolver =
    mode === 'fast'
      ? createStaticDataResolver({
          root: resolvedConfig.root,
          aliases: resolvedConfig.resolve.alias,
        })
      : undefined
  const stopStructure = timings.start(mode === 'fast' ? 'scanPages' : 'scanStructure')
  let routesChecked = scanStaticPageStructure({
    root: resolvedConfig.root,
    pagesDirOption,
    cleanUrls,
    checkStaticRequiredProps: mode === 'fast',
    extensions: pluginOptions.extensions,
    resolver: readOnlyResolver,
    onDiag: pushDiag,
  })
  stopStructure({ count: routesChecked })
  const hasStructureError = rawDiagnostics.some(
    (d) => d.defaultSeverity === 'error' && STRUCTURE_ERROR_CODES.has(d.diag.code),
  )

  const referencedSrcImages = new Set<string>()
  if (mode === 'full' && !hasStructureError) {
    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })
    session.configure(resolvedConfig.root)
    const loadModule = (filePath: string) =>
      wrapWithExtensionContexts(pluginOptions.extensions, extCtx, () =>
        session.loadModule(filePath, resolvedConfig, () => undefined),
      )
    const baseResolveAssetUrl = createViteAssetUrlResolver({
      resolvedConfig,
      hashStrategy: pluginOptions.hash ?? 'external',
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
            onRouteError: (err, entryFile, fallbackCode) => {
              failedRouteEntries.add(normalizeFsPath(path.resolve(entryFile)))
              pushCaught(err, entryFile, fallbackCode)
            },
          },
        )
        routesChecked = routes.length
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
        pagePrefix: string
      }> = []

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
          pushDiag(
            createCheckStrictStaticDiagnostic({ ...page, root: resolvedConfig.root }),
            'error',
          )
        }
        for (const linkDiag of checkPageStaticLinks({
          html: page.html,
          htmlFileName: page.htmlFileName,
          entryFile: page.entryFile,
          explicitBase,
          knownOutputs,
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
    } finally {
      await session.closeModuleRunner()
    }
  }

  if (mode === 'full') {
    const stopImages = timings.start('auditImages')
    const imageDiags = scanProjectLargeImages({
      root: resolvedConfig.root,
      publicDir: resolvedConfig.publicDir,
      thresholdBytes: resolveLargeImageThreshold(pluginOptions),
      referencedSrcImages,
    })
    for (const diag of imageDiags) pushDiag(diag, 'warn')
    stopImages({ count: imageDiags.length })
  }

  const seen = new Set<string>()
  const diagnostics: CompileDiagnostic[] = []
  let errorCount = 0
  let warningCount = 0

  for (const item of rawDiagnostics) {
    const severity = resolveDiagnosticSeverity(item.diag.code, item.defaultSeverity, pluginOptions)
    if (severity === 'off') continue
    const enriched = enrichCompileDiagnostic({ ...item.diag, severity }, item.source)
    const key = `${enriched.code}:${enriched.file}:${enriched.line ?? ''}:${enriched.column ?? ''}:${enriched.message}`
    if (seen.has(key)) continue
    seen.add(key)
    diagnostics.push(enriched)
    pluginOptions.onDiagnostic?.(enriched)
    if (severity === 'error') errorCount++
    else warningCount++
  }

  return {
    ok: errorCount === 0,
    mode,
    filesChecked: vueFiles.length + scriptFiles.length,
    routesChecked,
    errorCount,
    warningCount,
    durationMs: Date.now() - startedAt,
    diagnostics,
    ...(timings.enabled ? { timings: timings.summary() } : {}),
  }
}
