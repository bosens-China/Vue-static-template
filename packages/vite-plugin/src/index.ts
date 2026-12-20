import path from 'node:path'
import { compilePage } from '@vue-static-template/core'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  emitSiteBundle,
  getPageEntryScripts,
  prepareBuildState,
  shouldEnableTransitions,
  TRANSITIONS_CSS_FILE,
  UNO_CSS_FILE,
  VENDOR_JS_DIR,
} from './assets/build-bundle.js'
import {
  handleDevHotUpdate,
  injectDevCssHmrClient,
  renderDevRouteShell,
  tryServeDevCss,
  warmDevVueGraph,
} from './assets/helpers/dev-css.js'
import { createSiteCompileSession, viteCompilerRuntime } from './assets/helpers/site-session.js'
import { createViteAssetUrlResolver } from './assets/helpers/static-assets.js'
import { assertNoExternalCompileOnlyMacroImports } from './assets/post-process.js'
import { loadStaticFileEntries, tryServeStaticFile } from './assets/static-files.js'
import { findUnoContext } from './assets/unocss.js'
import {
  createBuildRolldownConfig,
  createOptimizeDepsConfig,
  resolvePluginModuleId,
} from './assets/vendor.js'
import { injectIntoHtmlShell, stripVueStaticScript } from './html.js'
import {
  computeRootPrefix,
  isPageStructureFile,
  matchDevRoute,
  normalizeExplicitBase,
  scanPages,
  stripDevBase,
} from './pages.js'
import { createStaticDataResolver } from './resolver.js'
import type { CachedPageCompilation, PageRoute, VueStaticPluginOptions } from './types.js'

const DEV_PREFIX = '/__vue-static/'
const DEV_UNO_PATH = `${DEV_PREFIX}${UNO_CSS_FILE}`
const DEV_TRANSITIONS_PATH = `${DEV_PREFIX}${TRANSITIONS_CSS_FILE}`
const VIRTUAL_PREFIX = '\0vue-static:'
const VENDOR_PREFIX = `${VENDOR_JS_DIR}/`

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

  const getPagesRoot = (): string => path.resolve(resolvedConfig.root, pagesDirOption)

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

  const compileRoute = async (route: PageRoute): Promise<CachedPageCompilation> => {
    const rootPrefix = computeRootPrefix(route.htmlFileName, explicitBase)
    const result = await compilePage({
      entryFile: route.entryFile,
      props: route.props,
      resolver: getResolver(),
      format: false,
      layouts: route.layouts,
      pagePrefix: route.pagePrefix,
      routePath: route.routePath,
      rootPrefix,
      metaOverride: route.meta,
      styleFileName: route.styleFileName,
      identityRegistry: session.identityRegistry ?? undefined,
      compileCache: session.compileCache,
      runtime: viteCompilerRuntime,
    })
    return session.recordCompiledPage({ compiled: { route, result }, resolvedConfig, devServer })
  }

  return {
    name: 'vite-plugin-vue-static',

    config(userConfig, env) {
      explicitBase = normalizeExplicitBase(userConfig.base)
      const optimizeDeps = createOptimizeDepsConfig(userConfig)
      if (env.command !== 'build') return { optimizeDeps }
      return {
        ...createBuildRolldownConfig({
          userConfig,
          hashStrategy,
          vendorJsDir: VENDOR_JS_DIR,
          virtualPrefix: VIRTUAL_PREFIX,
          knownVendorByPath: session.knownVendorByPath,
          localModuleNameByPath: session.localModuleNameByPath,
          isCssCodeSplit: () => (resolvedCssCodeSplit ?? userConfig.build?.cssCodeSplit) !== false,
        }),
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
          compileRoute,
          identityRegistry: session.identityRegistry ?? undefined,
          loadModule,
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
      const onPageStructureChange = (changedFile: string): void => {
        if (isPageStructureFile(path.resolve(changedFile), getPagesRoot())) {
          session.invalidateDev(server)
          server.ws.send({ type: 'full-reload' })
        } else {
          session.resetResolver()
        }
      }
      server.watcher.on('add', onPageStructureChange)
      server.watcher.on('unlink', onPageStructureChange)

      server.middlewares.use(async (req, res, next) => {
        const url = stripDevBase(req.url ?? '/', resolvedConfig.base)
        const isInternal =
          url.startsWith('/@') ||
          url.startsWith(DEV_PREFIX) ||
          url.startsWith('/node_modules/') ||
          url.startsWith('/src/')
        try {
          const devCss = await tryServeDevCss({
            url,
            devPrefix: DEV_PREFIX,
            devUnoPath: DEV_UNO_PATH,
            devTransitionsPath: DEV_TRANSITIONS_PATH,
            cachedPages: session.cachedPages,
            resolvedConfig,
            resolveAssetUrl: getResolver().resolveAssetUrl,
            devCssDeps: session.devCssDeps,
            devServer: server,
          })
          if (devCss !== null) {
            res.setHeader('Content-Type', 'text/css; charset=utf-8')
            res.end(devCss)
            return
          }
          if (!isInternal && (req.method === 'GET' || req.method === 'HEAD')) {
            if (tryServeStaticFile(url, req.method, await getStaticFiles(), res)) return
            if (req.method === 'GET' && url !== '/' && url !== '/index.html') {
              const matched = matchDevRoute(url, await getRoutes())
              if (matched) {
                const { statusCode, html } = await renderDevRouteShell(
                  url,
                  matched,
                  resolvedConfig.root,
                  server,
                )
                res.statusCode = statusCode
                res.setHeader('Content-Type', 'text/html; charset=utf-8')
                res.end(html)
                return
              }
            }
          }
        } catch (err) {
          return next(err)
        }
        next()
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
        code: /(?:useId|useTemplateRef|definePageMeta)/,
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

        const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
        const devBasePrefix = devBase.slice(1)
        const devPrefixHref = `${devBase}${DEV_PREFIX.slice(1)}`
        const routes = await getRoutes()
        const reqPath = stripDevBase(ctx.originalUrl ?? ctx.path ?? '/', devBase)
        const route =
          matchDevRoute(reqPath, routes) ?? routes.find((r) => r.routePath === '/') ?? routes[0]
        if (!route) return stripVueStaticScript(html)

        const compiled = await compileRoute(route)
        await warmDevVueGraph(compiled.result.usedFiles, resolvedConfig.root, ctx.server)

        const styleHrefs: string[] = []
        if (findUnoContext(resolvedConfig)) styleHrefs.push(`${devPrefixHref}${UNO_CSS_FILE}`)
        if (shouldEnableTransitions(routes, options.navigation)) {
          styleHrefs.push(`${devPrefixHref}${TRANSITIONS_CSS_FILE}`)
        }
        for (const style of compiled.result.styles) {
          if (style.code.trim().length > 0) styleHrefs.push(`${devPrefixHref}${style.fileName}`)
        }
        const scriptSrcs = getPageEntryScripts(compiled.result.scripts, route.pagePrefix).map(
          (fileName) => `${devPrefixHref}${fileName}`,
        )
        const htmlWithAssets = injectIntoHtmlShell(html, {
          bodyHtml: compiled.result.html,
          styleHrefs,
          scriptSrcs,
          meta: compiled.result.meta,
          resolveHeadHref: (assetPath) =>
            devBasePrefix && assetPath.startsWith(devBasePrefix)
              ? `/${assetPath}`
              : `${devBase}${assetPath}`,
        })
        return injectDevCssHmrClient(htmlWithAssets, devBase)
      },
    },

    generateBundle: {
      order: 'post',
      async handler(_outputOptions, bundle) {
        if (!session.buildState) return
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
          buildState: session.buildState,
          emittedStaticAssets: session.emittedStaticAssets,
          resolveAssetUrl: getResolver().resolveAssetUrl,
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
  definePageMeta,
  useId,
  useTemplateRef,
  type CodeFormatter,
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
  VueStaticPluginOptions,
} from './types.js'
