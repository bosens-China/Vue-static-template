import path from 'node:path'
import { COMPILE_TIME_ONLY_SYMBOLS, compilePage } from '@vue-static-template/core'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  emitSiteBundle,
  prepareBuildState,
  TRANSITIONS_CSS_FILE,
  UNO_CSS_FILE,
  VENDOR_JS_DIR,
} from './assets/build-bundle.js'
import { handleDevHotUpdate, type HmrStagingContext } from './assets/helpers/dev-css.js'
import { handleDevFileUnlink } from './dev/hmr.js'
import { createSiteCompileSession, viteCompilerRuntime } from './assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from './assets/helpers/static-assets.js'
import { assertNoExternalCompileOnlyMacroImports } from './assets/post-process.js'
import { checkViteRouteRequiredProps } from './assets/report/entry-props.js'
import { loadStaticFileEntries } from './assets/static-files.js'
import {
  createBuildRolldownConfig,
  createOptimizeDepsConfig,
  resolvePluginModuleId,
} from './assets/vendor.js'
import { attachDevServerMiddlewares, transformDevIndexHtml } from './dev/server.js'
import { stripVueStaticScript } from './html.js'
import {
  computeRootPrefix,
  isPageStructureFile,
  normalizeExplicitBase,
  scanPages,
} from './pages.js'
import { normalizeFsPath } from './path-utils.js'
import { createStaticDataResolver } from './resolver.js'
import type { CachedPageCompilation, PageRoute, VueStaticPluginOptions } from './types.js'

const DEV_PREFIX = '/__vue-static/'
const DEV_UNO_PATH = `${DEV_PREFIX}${UNO_CSS_FILE}`
const DEV_TRANSITIONS_PATH = `${DEV_PREFIX}${TRANSITIONS_CSS_FILE}`
const VIRTUAL_PREFIX = '\0vue-static:'
const VENDOR_PREFIX = `${VENDOR_JS_DIR}/`
const COMPILE_ONLY_MACRO_FILTER_RE = new RegExp(`(?:${[...COMPILE_TIME_ONLY_SYMBOLS].join('|')})`)

export function vueStatic(options: VueStaticPluginOptions = {}): Plugin {
  const formatOption = options.format ?? true
  const hashStrategy = options.hash ?? 'external'
  const pagesDirOption = options.pagesDir ?? 'src/pages'
  const cleanUrls = options.cleanUrls ?? false

  let resolvedConfig: ResolvedConfig
  let resolvedCssCodeSplit: boolean | undefined
  let explicitBase: string | null = null
  let devServer: ViteDevServer | undefined
  const session = createSiteCompileSession({
    virtualPrefix: VIRTUAL_PREFIX,
    devPrefix: DEV_PREFIX,
    vendorPrefix: VENDOR_PREFIX,
  })

  const loadModule = (filePath: string) =>
    session.loadModule(filePath, resolvedConfig, () => devServer)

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
      }),
    )

  const getPagesRoot = (): string =>
    normalizeFsPath(path.resolve(resolvedConfig.root, pagesDirOption))

  const getRoutes = () =>
    session.getRoutes(() =>
      scanPages(
        resolvedConfig.root,
        pagesDirOption,
        cleanUrls,
        resolvedConfig.resolve.alias,
        loadModule,
      ),
    )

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
  ): Promise<CachedPageCompilation> => {
    const resolver = getResolver()
    const entryWarnings = checkViteRouteRequiredProps({
      route,
      resolvedConfig,
      resolver,
      strictProps: options.strictProps,
      emittedWarnings: session.emittedWarnings,
      requiredPropsCache: session.requiredPropsCache,
    })
    const rootPrefix = computeRootPrefix(route.htmlFileName, explicitBase)
    const result = await compilePage({
      entryFile: route.entryFile,
      props: route.props,
      resolver,
      format: false,
      layouts: route.layouts,
      pagePrefix: route.pagePrefix,
      routePath: route.routePath,
      rootPrefix,
      metaOverride: route.meta,
      styleFileName: route.styleFileName,
      identityRegistry: staging
        ? staging.identityRegistry
        : (session.identityRegistry ?? undefined),
      compileCache: session.compileCache,
      runtime: viteCompilerRuntime,
    })
    if (entryWarnings.length > 0) {
      result.warnings = [...entryWarnings, ...(result.warnings ?? [])]
    }
    return session.recordCompiledPage({
      compiled: { route, result },
      resolvedConfig,
      devServer,
      targetPages: staging?.pages,
    })
  }

  return {
    name: 'vite-plugin-vue-static',

    config(userConfig, env) {
      explicitBase = normalizeExplicitBase(userConfig.base)
      const optimizeDeps = createOptimizeDepsConfig(userConfig)
      const appType = userConfig.appType ?? 'mpa'
      if (env.command !== 'build') return { appType, optimizeDeps }
      return {
        ...createBuildRolldownConfig({
          userConfig,
          hashStrategy,
          vendorJsDir: VENDOR_JS_DIR,
          virtualPrefix: VIRTUAL_PREFIX,
          knownVendorByPath: session.knownVendorByPath,
          localModuleNameByPath: session.localModuleNameByPath,
          isCssCodeSplit: () => (resolvedCssCodeSplit ?? userConfig.build?.cssCodeSplit) !== false,
          getRootDir: () => resolvedConfig?.root,
          getAliases: () => resolvedConfig?.resolve.alias,
        }),
        appType,
        optimizeDeps,
      }
    },

    configResolved(config) {
      resolvedConfig = config
      resolvedCssCodeSplit = config.build.cssCodeSplit
      session.configure(config.root)
    },

    async buildStart() {
      await session.closeModuleRunner()
      session.resetForBuild()
      if (resolvedConfig.command !== 'build') return

      try {
        const state = await prepareBuildState({
          root: resolvedConfig.root,
          pagesDirOption,
          cleanUrls,
          aliases: resolvedConfig.resolve.alias,
          compileRoute: (route) => compileRoute(route),
          identityRegistry: session.identityRegistry ?? undefined,
          loadModule,
          knownVendorByPath: session.knownVendorByPath,
        })
        session.applyBuildState(state)

        for (const fileName of state.entryScripts) {
          this.emitFile({
            type: 'chunk',
            id: `${VIRTUAL_PREFIX}${fileName}`,
            name: fileName.replace(/\.js$/, ''),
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
      const onFileAdded = (changedFile: string): void => {
        if (isPageStructureFile(normalizeFsPath(path.resolve(changedFile)), getPagesRoot())) {
          session.invalidateDev(server)
          server.ws.send({ type: 'full-reload' })
        } else {
          session.resetResolver()
        }
      }
      server.watcher.on('add', onFileAdded)
      server.watcher.on('unlink', (changedFile: string) =>
        handleDevFileUnlink({
          changedFile,
          resolvedConfig,
          pagesRoot: getPagesRoot(),
          session,
          server,
        }),
      )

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
        return resolvedConfig.command === 'serve' && /\.vue(?:\?.*)?$/.test(id)
          ? { code: 'export default {}', map: null, moduleType: 'js' }
          : null
      },
    },

    transform: {
      order: 'pre',
      filter: {
        id: { include: /\.[cm]?[jt]sx?(?:\?.*)?$/, exclude: [/node_modules/, /^\0/] },
        code: COMPILE_ONLY_MACRO_FILTER_RE,
      },
      handler(code, id, opts) {
        if (!opts?.ssr) assertNoExternalCompileOnlyMacroImports(code, id, resolvedConfig.root)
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
          buildState: session.buildState,
          emittedStaticAssets: session.emittedStaticAssets,
          resolveAssetUrl: resolver.resolveAssetUrl,
          resolveImport: resolver.resolveImport,
          loadModule,
          closeModuleRunner: () => session.closeModuleRunner(),
        })
      },
    },

    async closeBundle() {
      await session.closeModuleRunner()
    },
  }
}

export default vueStatic
export * from './reactivity/index.js'
export {
  VueStaticCompileError,
  definePageMeta,
  useId,
  useTemplateRef,
  type CodeFormatter,
  type CompileDiagnostic,
  type FormatOption,
  type FormatParser,
  type PageMeta,
} from '@vue-static-template/core'
export type {
  AssetHashStrategy,
  DynamicPagePathEntry,
  StaticFileEntry,
  StaticFilesMap,
  StaticFileValue,
  VueStaticOptions,
  VueStaticPluginOptions,
} from './types.js'
