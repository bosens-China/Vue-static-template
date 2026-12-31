import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { resolveConfig } from 'vite'
import { DEFAULT_LAYOUT_PATHS } from '../../assets/build/layout-paths.js'
import { createSiteCompileSession } from '../../assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from '../../assets/helpers/static-assets.js'
import { createImageDimensionResolverOptions } from '../../assets/report/media/image-dimension-diagnostics.js'
import { collectProjectFiles } from '../../cli/scan.js'
import {
  createMissingPluginDiagnostic,
  extractVueStaticPluginApi,
} from '../../diagnostics/index.js'
import { compileViteRoute } from '../../extensions/compile-route.js'
import { notifyExtensionsConfigured, wrapWithExtensionContexts } from '../../extensions/index.js'
import { normalizeExplicitBase, scanPages } from '../../pages.js'
import { createStaticDataResolver } from '../../resolver.js'
import {
  buildI18nSiteRoutesIndex,
  resolveI18nOptions,
  toExtensionI18nConfig,
} from '../../routing/i18n.js'
import { syncProjectRoutesDts } from '../../routing/routes-dts.js'
import type { CachedPageCompilation, VueStaticPluginOptions } from '../../types.js'
import { createTimingRecorder } from '../../assets/timings/index.js'
import { buildSiteInspection } from './inspect.js'
import type { SiteInspection } from './types.js'

export interface InspectSiteOptions {
  root?: string
  configFile?: string | false
  pluginOptions?: VueStaticPluginOptions
  /** Attach per-phase timings to `SiteInspection.timings`. */
  timings?: boolean
  /**
   * Include full component `source`, compiled `html`/`js`/`css`, and per-page `usedFiles`.
   * Defaults to `false` so CLI `inspect --format json` stays compact.
   */
  includeCode?: boolean
}

/**
 * Compiles the whole site in memory (no `dist/` writes) and returns structured page and component
 * inspection data: per-page byte sizes, reactivity tier per `.vue` file, and exact reasons why the
 * shared reactivity runtime was required.
 */
export async function inspectSite(options: InspectSiteOptions = {}): Promise<SiteInspection> {
  const timings = createTimingRecorder(options.timings === true)
  const root = path.resolve(options.root ?? process.cwd())
  const resolvedConfig = await resolveConfig(
    { root, configFile: options.configFile, logLevel: 'silent' },
    'build',
  )
  const pluginApi = extractVueStaticPluginApi(resolvedConfig)
  if (!pluginApi.found && options.pluginOptions === undefined && options.configFile !== false) {
    throw new VueStaticCompileError(createMissingPluginDiagnostic(resolvedConfig))
  }
  const pluginOptions: VueStaticPluginOptions = {
    ...pluginApi.options,
    ...options.pluginOptions,
    onDiagnostic: undefined,
  }
  const pagesDirOption = pluginOptions.pagesDir ?? 'src/pages'
  const cleanUrls = pluginOptions.cleanUrls ?? false
  const resolvedI18n = resolveI18nOptions(pluginOptions.i18n)
  const explicitBase = pluginApi.hasExplicitBaseGetter
    ? pluginApi.explicitBase
    : resolvedConfig.base === '/'
      ? null
      : normalizeExplicitBase(resolvedConfig.base)
  const pagesRoot = path.resolve(resolvedConfig.root, pagesDirOption)
  const outDirAbs = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir ?? 'dist')
  const { indexRoutes } = syncProjectRoutesDts({
    root: resolvedConfig.root,
    pagesDirOption,
    extensions: pluginOptions.extensions,
    locales: resolvedI18n?.locales,
    write: pluginOptions.writeRoutesDts,
  })
  const extCtx = {
    root: resolvedConfig.root,
    pagesDir: pagesDirOption,
    cleanUrls,
    explicitBase,
    ...(resolvedI18n ? { i18n: toExtensionI18nConfig(resolvedI18n) } : {}),
  }
  notifyExtensionsConfigured(pluginOptions.extensions, extCtx)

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
  const resolver = createStaticDataResolver({
    root: resolvedConfig.root,
    aliases: resolvedConfig.resolve.alias,
    getServer: () => undefined,
    moduleCache: session.moduleCache,
    loadModule,
    resolveAssetUrl: createViteAssetUrlResolver({
      resolvedConfig,
      hashStrategy: pluginOptions.hash ?? 'all',
      emittedStaticAssets: session.emittedStaticAssets,
    }),
    ...createImageDimensionResolverOptions({
      enabled: pluginOptions.imageDimensions,
      publicDir: resolvedConfig.publicDir,
      explicitBase,
    }),
  })

  try {
    const stopScan = timings.start('scanPages')
    const routes = await scanPages(
      resolvedConfig.root,
      pagesDirOption,
      cleanUrls,
      resolvedConfig.resolve.alias,
      loadModule,
      pluginOptions.extensions,
      pluginOptions.i18n ? { i18n: pluginOptions.i18n } : undefined,
    )
    stopScan({ count: routes.length })
    const i18nSiteIndex = buildI18nSiteRoutesIndex(routes, resolvedI18n)
    const compiledPages: CachedPageCompilation[] = []
    const stopCompile = timings.start('compileRoutes')
    for (const route of routes) {
      compiledPages.push(
        await compileViteRoute({
          route,
          resolvedConfig,
          resolver,
          options: pluginOptions,
          pagesDirOption,
          cleanUrls,
          explicitBase,
          indexRoutes,
          i18nSiteIndex,
          session,
        }),
      )
    }
    stopCompile({ count: compiledPages.length })
    const { vueFiles } = collectProjectFiles(resolvedConfig.root, outDirAbs)
    const stopInspect = timings.start('buildInspection')
    const inspection = await buildSiteInspection({
      root: resolvedConfig.root,
      base: resolvedConfig.base,
      pagesRoot,
      compiledPages,
      vueFiles,
      resolver,
      includeCode: options.includeCode === true,
    })
    stopInspect({ count: inspection.components.length })
    return timings.enabled ? { ...inspection, timings: timings.summary() } : inspection
  } finally {
    await session.closeModuleRunner()
  }
}
