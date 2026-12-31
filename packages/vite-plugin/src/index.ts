import path from 'node:path'
import { COMPILE_TIME_ONLY_SYMBOLS } from '@vue-static-template/core'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  createLayoutAssetPaths,
  DEFAULT_LAYOUT_PATHS,
  type LayoutAssetPaths,
} from './assets/build/layout-paths.js'
import { emitSiteBundle, prepareBuildState } from './assets/build-bundle.js'
import { handleDevHotUpdate, type HmrStagingContext } from './assets/helpers/dev-css.js'
import { attachDevFileWatchers } from './dev/hmr.js'
import { createSiteCompileSession } from './assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from './assets/helpers/static-assets.js'
import { createImageDimensionResolverOptions } from './assets/report/media/image-dimension-diagnostics.js'
import { resolveRouteExplicitBase } from './routing/seo.js'
import { createTimingRecorder, isTimingsEnvEnabled } from './assets/timings/index.js'
import { assertNoExternalCompileOnlyMacroImports } from './assets/post-process.js'
import { loadStaticFileEntries } from './assets/static-files.js'
import {
  createBuildRolldownConfig,
  createOptimizeDepsConfig,
  resolvePluginModuleId,
} from './assets/vendor.js'
import { attachDevtoolsMiddleware } from './dev/devtools/middleware.js'
import { attachDevServerMiddlewares, transformDevIndexHtml } from './dev/server.js'
import { reportUnknownDiagnosticRules } from './diagnostics/index.js'
import { compileViteRoute } from './extensions/compile-route.js'
import { createExtensionContext, handleDevFileAdded } from './extensions/index.js'
import { stripVueStaticScript } from './html.js'
import { normalizeExplicitBase, scanPages } from './pages.js'
import { normalizeFsPath } from './path-utils.js'
import { createStaticDataResolver } from './resolver.js'
import {
  buildI18nSiteRoutesIndex,
  resolveI18nOptions,
  toExtensionI18nConfig,
  type I18nSiteRoutesIndex,
} from './routing/i18n.js'
import type { CachedPageCompilation, PageRoute, VueStaticPluginOptions } from './types.js'

const DEV_PREFIX = '/__vue-static/'
const DEV_UNO_PATH = `${DEV_PREFIX}${DEFAULT_LAYOUT_PATHS.unoCssFile}`
const DEV_TRANSITIONS_PATH = `${DEV_PREFIX}${DEFAULT_LAYOUT_PATHS.transitionsCssFile}`
const VIRTUAL_PREFIX = '\0vue-static:'
const VENDOR_PREFIX = DEFAULT_LAYOUT_PATHS.vendorJsPrefix
const COMPILE_ONLY_MACRO_FILTER_RE = new RegExp(`(?:${[...COMPILE_TIME_ONLY_SYMBOLS].join('|')})`)

export function vueStatic(options: VueStaticPluginOptions = {}): Plugin {
  const resolvedI18n = resolveI18nOptions(options.i18n)
  const formatOption = options.format ?? true
  const hashStrategy = options.hash ?? 'all'
  const pagesDirOption = options.pagesDir ?? 'src/pages'
  const cleanUrls = options.cleanUrls ?? false
  const timings = createTimingRecorder(options.timings === true || isTimingsEnvEnabled())

  let resolvedConfig: ResolvedConfig
  let resolvedCssCodeSplit: boolean | undefined
  let layoutPaths: LayoutAssetPaths = DEFAULT_LAYOUT_PATHS
  let explicitBase: string | null = null
  let indexRoutes: Set<string> = new Set()
  let devServer: ViteDevServer | undefined
  const session = createSiteCompileSession({
    virtualPrefix: VIRTUAL_PREFIX,
    devPrefix: DEV_PREFIX,
    vendorPrefix: VENDOR_PREFIX,
  })

  const ext = createExtensionContext(
    options,
    () => ({
      root: resolvedConfig.root,
      pagesDir: pagesDirOption,
      cleanUrls,
      explicitBase,
      ...(resolvedI18n ? { i18n: toExtensionI18nConfig(resolvedI18n) } : {}),
    }),
    (filePath) => session.loadModule(filePath, resolvedConfig, () => devServer),
  )
  const { loadModule } = ext

  const getResolver = () =>
    session.getResolver(() =>
      createStaticDataResolver({
        root: resolvedConfig.root,
        aliases: resolvedConfig.resolve.alias,
        getServer: () => devServer,
        moduleCache: session.moduleCache,
        loadModule,
        resolveAssetUrl: createViteAssetUrlResolver({
          resolvedConfig,
          hashStrategy,
          emittedStaticAssets: session.emittedStaticAssets,
        }),
        ...createImageDimensionResolverOptions({
          enabled: options.imageDimensions,
          publicDir: resolvedConfig.publicDir,
          explicitBase: resolveRouteExplicitBase(explicitBase, resolvedConfig),
        }),
      }),
    )

  const getPagesRoot = (): string =>
    normalizeFsPath(path.resolve(resolvedConfig.root, pagesDirOption))

  const syncRoutes = (): void => {
    indexRoutes = ext.syncRoutes()
  }

  const getRoutes = () =>
    session.getRoutes(() => {
      syncRoutes()
      return scanPages(
        resolvedConfig.root,
        pagesDirOption,
        cleanUrls,
        resolvedConfig.resolve.alias,
        loadModule,
        options.extensions,
        options.i18n ? { i18n: options.i18n } : undefined,
      )
    })

  const getStaticFiles = () =>
    session.getStaticFiles(() =>
      loadStaticFileEntries({
        root: resolvedConfig.root,
        pagesDirOption,
        aliases: resolvedConfig.resolve.alias,
        files: options.files,
        loadModule,
      }),
    )

  const compileRoute = async (
    route: PageRoute,
    staging?: HmrStagingContext,
    i18nSiteIndex?: I18nSiteRoutesIndex,
  ): Promise<CachedPageCompilation> =>
    compileViteRoute({
      route,
      staging,
      resolvedConfig,
      resolver: getResolver(),
      options,
      pagesDirOption,
      cleanUrls,
      explicitBase,
      indexRoutes,
      i18nSiteIndex:
        i18nSiteIndex ??
        (resolvedI18n ? buildI18nSiteRoutesIndex(await getRoutes(), resolvedI18n) : undefined),
      session,
      devServer,
    })

  return {
    name: 'vite-plugin-vue-static',
    api: { getOptions: () => options, getExplicitBase: () => explicitBase },

    config(userConfig, env) {
      explicitBase = normalizeExplicitBase(userConfig.base)
      layoutPaths = createLayoutAssetPaths(userConfig.build?.assetsDir)
      const optimizeDeps = createOptimizeDepsConfig(userConfig)
      const appType = userConfig.appType ?? 'mpa'
      if (env.command !== 'build') return { appType, optimizeDeps }
      return {
        ...createBuildRolldownConfig({
          userConfig,
          hashStrategy,
          bundleStrategy: options.bundleStrategy ?? 'auto',
          virtualPrefix: VIRTUAL_PREFIX,
          knownVendorByPath: session.knownVendorByPath,
          localModuleNameByPath: session.localModuleNameByPath,
          isCssCodeSplit: () => (resolvedCssCodeSplit ?? userConfig.build?.cssCodeSplit) !== false,
          getRootDir: () => resolvedConfig?.root,
          getAliases: () => resolvedConfig?.resolve.alias,
          getLayoutPaths: () => layoutPaths,
        }),
        appType,
        optimizeDeps,
      }
    },

    configResolved(config) {
      resolvedConfig = config
      resolvedCssCodeSplit = config.build.cssCodeSplit
      layoutPaths = createLayoutAssetPaths(config.build?.assetsDir)
      session.configure(config.root)
      syncRoutes()
    },

    async buildStart() {
      await session.closeModuleRunner()
      session.resetForBuild()
      timings.reset()
      if (resolvedConfig.command !== 'build') return
      reportUnknownDiagnosticRules(options, resolvedConfig)

      try {
        syncRoutes()
        const state = await prepareBuildState({
          root: resolvedConfig.root,
          pagesDirOption,
          cleanUrls,
          aliases: resolvedConfig.resolve.alias,
          compileRoute: (route, siteIndex) => compileRoute(route, undefined, siteIndex),
          identityRegistry: session.identityRegistry ?? undefined,
          loadModule,
          knownVendorByPath: session.knownVendorByPath,
          extensions: options.extensions,
          i18n: options.i18n,
          timings,
          // Unhashed same-name assets are numbered in arrival order, which must stay deterministic.
          ...(hashStrategy === 'none' ? { concurrency: 1 } : {}),
        })
        session.applyBuildState(state)

        for (const fileName of state.entryScripts) {
          this.emitFile({
            type: 'chunk',
            id: `${VIRTUAL_PREFIX}${fileName}`,
            name: layoutPaths.toOutputChunkName(fileName.replace(/\.js$/, '')),
          })
        }
      } catch (err) {
        await session.closeModuleRunner()
        throw err
      }
    },

    async buildEnd(error) {
      if (error) await session.closeModuleRunner()
    },

    configureServer(server) {
      devServer = server
      attachDevFileWatchers({
        server,
        resolvedConfig,
        getPagesRoot,
        session,
        extensions: options.extensions,
        onPageStructureChange: syncRoutes,
        onFileAdded: handleDevFileAdded,
      })

      if (options.devtools !== false) {
        attachDevtoolsMiddleware({
          server,
          getResolvedConfig: () => resolvedConfig,
          getRoutes,
          getResolver,
          compileRoute,
          cachedPages: session.cachedPages,
          getPagesRoot,
        })
      }
      return attachDevServerMiddlewares({
        server,
        getResolvedConfig: () => resolvedConfig,
        devPrefix: DEV_PREFIX,
        devUnoPath: DEV_UNO_PATH,
        devTransitionsPath: DEV_TRANSITIONS_PATH,
        session,
        getResolver,
        getRoutes,
        getStaticFiles,
        pluginOptions: options,
      })
    },

    resolveId: {
      order: 'pre',
      handler(id, importer, opts) {
        return resolvePluginModuleId({
          id,
          importer,
          isSsr: opts?.ssr,
          command: resolvedConfig.command,
          root: resolvedConfig.root,
          devPrefix: DEV_PREFIX,
          virtualPrefix: VIRTUAL_PREFIX,
          buildLocalModules: session.buildState?.localModuleByFile,
          cachedPages: session.cachedPages.values(),
          knownVendorByPath: session.knownVendorByPath,
          resolveExternal: (spec, fakeImporter) =>
            this.resolve(spec, fakeImporter, { ...opts, skipSelf: true }),
        })
      },
    },

    load: {
      filter: { id: /^(?:\0vue-static:|.*\.vue(?:\?.*)?$)/ },
      handler(id) {
        if (id.startsWith(VIRTUAL_PREFIX))
          return session.loadVirtualScript(id.slice(VIRTUAL_PREFIX.length), resolvedConfig.command)
        // Barrels may re-export components next to composables; SFCs never exist as runtime modules.
        return { code: 'export default {}', map: null, moduleType: 'js', moduleSideEffects: false }
      },
    },

    transform: {
      order: 'pre',
      filter: {
        id: { include: /\.[cm]?[jt]sx?(?:\?.*)?$/, exclude: [/node_modules/, /^\0/] },
        code: COMPILE_ONLY_MACRO_FILTER_RE,
      },
      handler(code, id, opts) {
        if (!opts?.ssr)
          assertNoExternalCompileOnlyMacroImports(
            code,
            id,
            resolvedConfig.root,
            options.onDiagnostic,
          )
        return null
      },
    },

    handleHotUpdate(ctx) {
      return handleDevHotUpdate({
        ctx,
        resolvedConfig,
        pagesRoot: getPagesRoot(),
        devPrefix: DEV_PREFIX,
        session,
        pluginOptions: options,
        compileRoute,
      })
    },

    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx) {
        if (!ctx.server) return stripVueStaticScript(html)
        return transformDevIndexHtml({
          html,
          originalUrl: ctx.originalUrl ?? ctx.path ?? '/',
          server: ctx.server,
          resolvedConfig,
          devPrefix: DEV_PREFIX,
          navigation: options.navigation,
          getRoutes,
          compileRoute: (route) => compileRoute(route),
          cachedPages: session.cachedPages,
          session,
          getResolver,
          pluginOptions: options,
        })
      },
    },

    generateBundle: {
      order: 'post',
      async handler(_outputOptions, bundle) {
        if (!session.buildState) return
        const resolver = getResolver()
        await emitSiteBundle({
          emitter: this,
          bundle,
          resolvedConfig,
          pagesDirOption,
          explicitBase,
          formatOption,
          hashStrategy,
          navigation: options.navigation,
          virtualPrefix: VIRTUAL_PREFIX,
          files: options.files,
          strictStatic: options.strictStatic,
          reportStatic: options.reportStatic,
          pluginOptions: options,
          buildState: session.buildState,
          emittedStaticAssets: session.emittedStaticAssets,
          resolveAssetUrl: resolver.resolveAssetUrl,
          resolveImport: resolver.resolveImport,
          loadModule,
          closeModuleRunner: () => session.closeModuleRunner(),
          timings,
        })
      },
    },

    async closeBundle() {
      await session.closeModuleRunner()
    },
  }
}
export default vueStatic
export type { BuildTimingsSummary, PhaseTiming } from './types.js'
export * from './reactivity/index.js'
export * from './dev/devtools/index.js'
export * from './diagnostics/public-api.js'
