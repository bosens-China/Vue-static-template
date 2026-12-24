import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { resolveConfig } from 'vite'
import { createSiteCompileSession } from '../../assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from '../../assets/helpers/static-assets.js'
import { createImageDimensionResolverOptions } from '../../assets/report/media/image-dimension-diagnostics.js'
import { collectProjectFiles } from '../../cli/scan.js'
import { compileViteRoute } from '../../extensions/compile-route.js'
import { notifyExtensionsConfigured, wrapWithExtensionContexts } from '../../extensions/index.js'
import { normalizeExplicitBase, scanPages } from '../../pages.js'
import { createStaticDataResolver } from '../../resolver.js'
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
  let pluginFound = false
  let apiOptions: VueStaticPluginOptions = {}
  let apiExplicitBase: string | null | undefined
  for (const plugin of resolvedConfig.plugins) {
    if (plugin.name !== 'vite-plugin-vue-static') continue
    pluginFound = true
    const api = plugin.api as
      | { getOptions?: () => VueStaticPluginOptions; getExplicitBase?: () => string | null }
      | undefined
    apiOptions = api?.getOptions?.() ?? {}
    apiExplicitBase = api?.getExplicitBase?.()
  }
  if (!pluginFound && options.pluginOptions === undefined && options.configFile !== false) {
    const file = resolvedConfig.configFile ?? path.join(resolvedConfig.root, 'vite.config.ts')
    const message = resolvedConfig.configFile
      ? `Vite config "${resolvedConfig.configFile}" does not register \`vite-plugin-vue-static\`.`
      : `No Vite config with \`vite-plugin-vue-static\` found in "${resolvedConfig.root}".`
    throw new VueStaticCompileError({
      code: 'MISSING_VUE_STATIC_PLUGIN',
      severity: 'error',
      file,
      message,
      hint: 'Register vueStatic() in Vite plugins, e.g. plugins: [vueStatic()].',
    })
  }
  const pluginOptions: VueStaticPluginOptions = {
    ...apiOptions,
    ...options.pluginOptions,
    onDiagnostic: undefined,
  }
  const pagesDirOption = pluginOptions.pagesDir ?? 'src/pages'
  const cleanUrls = pluginOptions.cleanUrls ?? false
  const explicitBase =
    apiExplicitBase !== undefined
      ? apiExplicitBase
      : resolvedConfig.base === '/'
        ? null
        : normalizeExplicitBase(resolvedConfig.base)
  const pagesRoot = path.resolve(resolvedConfig.root, pagesDirOption)
  const outDirAbs = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir ?? 'dist')
  const { indexRoutes } = syncProjectRoutesDts({
    root: resolvedConfig.root,
    pagesDirOption,
    extensions: pluginOptions.extensions,
    write: pluginOptions.writeRoutesDts,
  })
  const extCtx = { root: resolvedConfig.root, pagesDir: pagesDirOption, cleanUrls, explicitBase }
  notifyExtensionsConfigured(pluginOptions.extensions, extCtx)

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
  const resolver = createStaticDataResolver({
    root: resolvedConfig.root,
    aliases: resolvedConfig.resolve.alias,
    getServer: () => undefined,
    moduleCache: session.moduleCache,
    loadModule,
    resolveAssetUrl: createViteAssetUrlResolver({
      resolvedConfig,
      hashStrategy: pluginOptions.hash ?? 'external',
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
    )
    stopScan({ count: routes.length })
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
