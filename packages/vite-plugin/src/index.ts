import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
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
  type PreparedBuildState,
} from './assets/build-bundle.js'
import { loadStaticFileEntries, tryServeStaticFile } from './assets/static-files.js'
import { findUnoContext, generateSiteUnoCss } from './assets/unocss.js'
import { createBuildRolldownConfig, loadDevVendorModule } from './assets/vendor.js'
import {
  createFallbackHtmlShell,
  injectIntoHtmlShell,
  stripVueStaticScript,
  TRANSITIONS_CSS,
} from './html.js'
import {
  computeRootPrefix,
  matchDevRoute,
  normalizeExplicitBase,
  scanPages,
  stripDevBase,
} from './pages.js'
import { createStaticDataResolver } from './resolver.js'
import type {
  CachedPageCompilation,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from './types.js'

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
  let explicitBase: string | null = null
  let devServer: ViteDevServer | undefined
  let cachedRoutes: PageRoute[] | null = null
  let cachedStaticFiles: Map<string, StaticFileEntry> | null = null
  let buildState: PreparedBuildState | null = null
  const cachedPages = new Map<string, CachedPageCompilation>()
  const moduleCache = new Map<string, Record<string, unknown>>()
  const knownVendorByPath = new Map<string, string>()

  const getResolver = () =>
    createStaticDataResolver({
      root: resolvedConfig.root,
      aliases: resolvedConfig.resolve.alias,
      getServer: () => devServer,
      moduleCache,
    })

  const getPagesRoot = (): string => path.resolve(resolvedConfig.root, pagesDirOption)

  const getRoutes = async (): Promise<PageRoute[]> =>
    (cachedRoutes ??= await scanPages(
      resolvedConfig.root,
      pagesDirOption,
      cleanUrls,
      resolvedConfig.resolve.alias,
    ))

  const getStaticFiles = async (): Promise<Map<string, StaticFileEntry>> =>
    (cachedStaticFiles ??= await loadStaticFileEntries({
      root: resolvedConfig.root,
      pagesDirOption,
      aliases: resolvedConfig.resolve.alias,
      files: options.files,
    }))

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
    })
    const compiled: CachedPageCompilation = { route, result }
    cachedPages.set(route.htmlFileName, compiled)
    return compiled
  }

  const invalidateDevCache = (server: ViteDevServer): void => {
    cachedRoutes = null
    cachedStaticFiles = null
    cachedPages.clear()
    moduleCache.clear()
    for (const [id, mod] of server.moduleGraph.idToModuleMap.entries()) {
      if (id.startsWith(VIRTUAL_PREFIX) || id.startsWith(DEV_PREFIX)) {
        server.moduleGraph.invalidateModule(mod)
      }
    }
  }

  return {
    name: 'vite-plugin-vue-static',

    config(userConfig, env) {
      explicitBase = normalizeExplicitBase(userConfig.base)
      if (env.command !== 'build') return undefined
      return createBuildRolldownConfig({
        userConfig,
        hashStrategy,
        vendorJsDir: VENDOR_JS_DIR,
        virtualPrefix: VIRTUAL_PREFIX,
        knownVendorByPath,
      })
    },

    configResolved(config) {
      resolvedConfig = config
    },

    async buildStart() {
      cachedRoutes = null
      cachedStaticFiles = null
      cachedPages.clear()
      moduleCache.clear()
      knownVendorByPath.clear()
      buildState = null

      if (resolvedConfig.command !== 'build') return

      buildState = await prepareBuildState({
        root: resolvedConfig.root,
        pagesDirOption,
        cleanUrls,
        aliases: resolvedConfig.resolve.alias,
        compileRoute,
      })

      for (const fileName of buildState.entryScripts) {
        this.emitFile({
          type: 'chunk',
          id: `${VIRTUAL_PREFIX}${fileName}`,
          name: fileName.replace(/\.js$/, ''),
        })
      }
    },

    configureServer(server) {
      devServer = server
      const onPageStructureChange = (changedFile: string): void => {
        const abs = path.resolve(changedFile)
        if (
          abs.startsWith(`${getPagesRoot()}${path.sep}`) &&
          (abs.endsWith('.vue') || /\.paths\.(?:ts|js|json)$/.test(abs) || /\.mts$|\.ts$/.test(abs))
        ) {
          invalidateDevCache(server)
          server.ws.send({ type: 'full-reload' })
        }
      }
      server.watcher.on('add', onPageStructureChange)
      server.watcher.on('unlink', onPageStructureChange)

      server.middlewares.use(async (req, res, next) => {
        const url = stripDevBase(req.url ?? '/', resolvedConfig.base)
        const sendCss = (css: string) => {
          res.setHeader('Content-Type', 'text/css; charset=utf-8')
          res.end(css)
        }

        if (url === DEV_TRANSITIONS_PATH) return sendCss(TRANSITIONS_CSS)
        if (url === DEV_UNO_PATH) {
          const unoCtx = findUnoContext(resolvedConfig)
          if (!unoCtx || cachedPages.size === 0) return sendCss('')
          try {
            return sendCss(
              await generateSiteUnoCss(unoCtx, cachedPages.values(), resolvedConfig.root),
            )
          } catch (err) {
            return next(err)
          }
        }
        if (url.startsWith(DEV_PREFIX) && url.endsWith('.css')) {
          const relName = url.slice(DEV_PREFIX.length)
          for (const entry of cachedPages.values()) {
            const style = entry.result.styles.find((s) => s.fileName === relName)
            if (style) return sendCss(style.code)
          }
        }

        const isInternal =
          url.startsWith('/@') ||
          url.startsWith(DEV_PREFIX) ||
          url.startsWith('/node_modules/') ||
          url.startsWith('/src/')
        if (!isInternal && (req.method === 'GET' || req.method === 'HEAD')) {
          try {
            if (tryServeStaticFile(url, req.method, await getStaticFiles(), res)) return
            if (req.method === 'GET' && url !== '/' && url !== '/index.html') {
              const matched = matchDevRoute(url, await getRoutes())
              if (matched) {
                const shellPath = path.resolve(resolvedConfig.root, 'index.html')
                const rawShell = fs.existsSync(shellPath)
                  ? fs.readFileSync(shellPath, 'utf-8')
                  : createFallbackHtmlShell()
                const html = await server.transformIndexHtml(url, rawShell)
                res.statusCode = matched.pagePrefix === '404' ? 404 : 200
                res.setHeader('Content-Type', 'text/html; charset=utf-8')
                res.end(html)
                return
              }
            }
          } catch (err) {
            return next(err)
          }
        }
        next()
      })
    },

    async resolveId(id, importer, opts) {
      if (id.startsWith(VIRTUAL_PREFIX)) return id
      if (id.startsWith(DEV_PREFIX) && id.endsWith('.js')) {
        return `${VIRTUAL_PREFIX}${id.slice(DEV_PREFIX.length)}`
      }
      if (importer?.startsWith(VIRTUAL_PREFIX)) {
        if (id.startsWith('./') || id.startsWith('../')) {
          const importerRel = importer.slice(VIRTUAL_PREFIX.length)
          const resolved = path.posix.normalize(
            path.posix.join(path.posix.dirname(importerRel), id),
          )
          if (!resolved.startsWith('..') && resolved.endsWith('.js')) {
            return `${VIRTUAL_PREFIX}${resolved}`
          }
          return null
        }
        if (resolvedConfig.command === 'build') {
          const fakeImporter = path.join(resolvedConfig.root, 'index.html')
          const resolved = await this.resolve(id, fakeImporter, { ...opts, skipSelf: true })
          const targetId =
            resolved?.id ??
            (id === '@vue-static-template/core/browser'
              ? fileURLToPath(import.meta.resolve('@vue-static-template/core/browser'))
              : null)
          if (targetId) {
            knownVendorByPath.set(targetId.split('?')[0] ?? targetId, id)
            return targetId
          }
        }
      }
      return null
    },

    load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return null
      const relName = id.slice(VIRTUAL_PREFIX.length)

      if (resolvedConfig.command === 'build' && buildState) {
        const code = buildState.virtualScripts.get(relName)
        return code !== undefined ? { code, moduleType: 'js' as const } : null
      }

      if (cachedPages.size === 0) return null
      if (relName.startsWith(VENDOR_PREFIX)) {
        return loadDevVendorModule(relName.slice(VENDOR_PREFIX.length), cachedPages.values())
      }

      for (const entry of cachedPages.values()) {
        const script = entry.result.scripts.find((s) => s.fileName === relName)
        if (script) return script.code
      }
      return null
    },

    transform: {
      order: 'post',
      filter: { id: /\.vue(?:\?.*)?$/ },
      handler: () =>
        resolvedConfig.command === 'serve'
          ? { code: 'export default {}', map: null, moduleType: 'js' }
          : null,
    },

    async handleHotUpdate(ctx) {
      const normalizedFile = path.resolve(ctx.file)
      const isTracked = Array.from(cachedPages.values()).some(
        (entry) =>
          (entry.route.pathsFile !== undefined &&
            path.resolve(entry.route.pathsFile) === normalizedFile) ||
          entry.result.usedFiles.some((f) => path.resolve(f) === normalizedFile),
      )
      const isInPagesDir = normalizedFile.startsWith(`${getPagesRoot()}${path.sep}`)
      const isRootShell = normalizedFile === path.resolve(resolvedConfig.root, 'index.html')

      if (isTracked || isInPagesDir || isRootShell) {
        invalidateDevCache(ctx.server)
        ctx.server.ws.send({ type: 'full-reload' })
        return []
      }
      return undefined
    },

    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (!ctx.server) return stripVueStaticScript(html)

        const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
        const routes = await getRoutes()
        const reqPath = stripDevBase(ctx.originalUrl ?? ctx.path ?? '/', devBase)
        const route =
          matchDevRoute(reqPath, routes) ?? routes.find((r) => r.routePath === '/') ?? routes[0]
        if (!route) return stripVueStaticScript(html)

        const compiled = await compileRoute(route)
        for (const file of compiled.result.usedFiles) {
          if (file.endsWith('.vue')) {
            const rel = path.relative(resolvedConfig.root, file).split(path.sep).join('/')
            if (!rel.startsWith('..')) {
              await ctx.server.transformRequest(`/${rel}`).catch(() => undefined)
            }
          }
        }

        const styleHrefs: string[] = []
        if (findUnoContext(resolvedConfig)) styleHrefs.push(DEV_UNO_PATH)
        if (shouldEnableTransitions(routes, options.navigation)) {
          styleHrefs.push(DEV_TRANSITIONS_PATH)
        }
        for (const style of compiled.result.styles) {
          if (style.code.trim().length > 0) styleHrefs.push(`${DEV_PREFIX}${style.fileName}`)
        }
        const scriptSrcs = getPageEntryScripts(compiled.result.scripts, route.pagePrefix).map(
          (fileName) => `${DEV_PREFIX}${fileName}`,
        )
        return injectIntoHtmlShell(html, {
          bodyHtml: compiled.result.html,
          styleHrefs,
          scriptSrcs,
          meta: compiled.result.meta,
          resolveHeadHref: (assetPath) => `${devBase}${assetPath}`,
        })
      },
    },

    generateBundle: {
      order: 'post',
      async handler(_outputOptions, bundle) {
        if (!buildState) return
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
          buildState,
        })
      },
    },
  }
}

export default vueStatic
export { highlightCode, renderMarkdown } from './markdown.js'
export type { HighlightOptions, MarkdownTocItem, RenderMarkdownResult } from './markdown.js'
export type { CodeFormatter, FormatOption, FormatParser } from '@vue-static-template/core'
export type {
  AssetHashStrategy,
  DynamicPagePathEntry,
  StaticFileEntry,
  StaticFilesMap,
  StaticFileValue,
  VueStaticPluginOptions,
} from './types.js'
