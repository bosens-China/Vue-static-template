import fs from 'node:fs'
import path from 'node:path'
import { compilePage } from '@vue-static-template/core'
import type { CompiledAsset } from '@vue-static-template/core'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  emitSiteBundle,
  getPageEntryScripts,
  shouldEnableTransitions,
  TRANSITIONS_CSS_FILE,
  UNO_CSS_FILE,
  VENDOR_JS_DIR,
} from './assets/build-bundle.js'
import { resolveLayoutAssetFileName } from './assets/post-process.js'
import { loadStaticFileEntries, tryServeStaticFile } from './assets/static-files.js'
import { findUnoContext, generateDevUnoCss } from './assets/unocss.js'
import { collectVendorBindings, createVendorEntrySource } from './assets/vendor.js'
import {
  createFallbackHtmlShell,
  injectIntoHtmlShell,
  stripVueStaticScript,
  TRANSITIONS_CSS,
} from './html.js'
import { computeRootPrefix, matchDevRoute, normalizeExplicitBase, scanPages } from './pages.js'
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

function normalizePosix(filePath: string): string {
  return filePath.split(path.sep).join('/')
}

export function vueStatic(options: VueStaticPluginOptions = {}): Plugin {
  const shouldFormat = options.format ?? true
  const target = options.target ?? 'es2023'
  const pagesDirOption = options.pagesDir ?? 'src/pages'
  const cleanUrls = options.cleanUrls ?? false
  const unoStrategy = options.unoStrategy ?? 'split'

  let resolvedConfig: ResolvedConfig
  let explicitBase: string | null = null
  let devServer: ViteDevServer | undefined
  let rawBuildHtml: string | null = null
  let cachedRoutes: PageRoute[] | null = null
  let cachedStaticFiles: Map<string, StaticFileEntry> | null = null
  const cachedPages = new Map<string, CachedPageCompilation>()

  const getResolver = () =>
    createStaticDataResolver({ root: resolvedConfig.root, getServer: () => devServer })

  const getRoutes = async (): Promise<PageRoute[]> => {
    cachedRoutes ??= await scanPages(resolvedConfig.root, pagesDirOption, cleanUrls)
    return cachedRoutes
  }

  const getStaticFiles = async (): Promise<Map<string, StaticFileEntry>> => {
    cachedStaticFiles ??= await loadStaticFileEntries(options.staticFiles)
    return cachedStaticFiles
  }

  const compileRoute = async (route: PageRoute): Promise<CachedPageCompilation> => {
    const mergedProps =
      options.props || route.props ? { ...options.props, ...route.props } : undefined
    const rootPrefix = computeRootPrefix(route.htmlFileName, explicitBase)
    const result = await compilePage({
      entryFile: route.entryFile,
      props: mergedProps,
      resolver: getResolver(),
      format: shouldFormat,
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
      const esbuildConfig =
        userConfig.esbuild === false ? undefined : { target: userConfig.esbuild?.target ?? target }

      if (env.command === 'build') {
        const existingOutput = userConfig.build?.rollupOptions?.output
        const hasUserAssetFileNames =
          existingOutput !== undefined &&
          !Array.isArray(existingOutput) &&
          existingOutput.assetFileNames !== undefined

        return {
          ...(esbuildConfig ? { esbuild: esbuildConfig } : {}),
          build: {
            target: userConfig.build?.target ?? target,
            minify: userConfig.build?.minify ?? false,
            ...(hasUserAssetFileNames
              ? {}
              : {
                  rollupOptions: {
                    output: {
                      assetFileNames: resolveLayoutAssetFileName,
                    },
                  },
                }),
          },
        }
      }
      return esbuildConfig ? { esbuild: esbuildConfig } : undefined
    },

    configResolved(config) {
      resolvedConfig = config
    },

    buildStart() {
      cachedRoutes = null
      cachedStaticFiles = null
      cachedPages.clear()
      const indexHtmlPath = path.resolve(resolvedConfig.root, 'index.html')
      rawBuildHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf-8') : null
    },

    configureServer(server) {
      devServer = server

      server.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? '/').split('?')[0] ?? '/'

        if (url === DEV_TRANSITIONS_PATH) {
          res.setHeader('Content-Type', 'text/css; charset=utf-8')
          res.end(TRANSITIONS_CSS)
          return
        }

        if (url === DEV_UNO_PATH) {
          const unoCtx = findUnoContext(resolvedConfig)
          if (!unoCtx || cachedPages.size === 0) {
            res.setHeader('Content-Type', 'text/css; charset=utf-8')
            res.end('')
            return
          }
          try {
            const css = await generateDevUnoCss(unoCtx, cachedPages.values(), resolvedConfig.root)
            res.setHeader('Content-Type', 'text/css; charset=utf-8')
            res.end(css)
          } catch (err) {
            next(err)
          }
          return
        }

        if (url.startsWith(DEV_PREFIX) && url.endsWith('.css')) {
          const relName = url.slice(DEV_PREFIX.length)
          for (const entry of cachedPages.values()) {
            const style = entry.result.styles.find((s) => s.fileName === relName)
            if (style) {
              res.setHeader('Content-Type', 'text/css; charset=utf-8')
              res.end(style.code)
              return
            }
          }
        }

        const isInternal =
          url.startsWith('/@') ||
          url.startsWith(DEV_PREFIX) ||
          url.startsWith('/node_modules/') ||
          url.startsWith('/src/')
        if (!isInternal && (req.method === 'GET' || req.method === 'HEAD')) {
          try {
            if (
              options.staticFiles &&
              tryServeStaticFile(url, req.method, await getStaticFiles(), res)
            ) {
              return
            }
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
            next(err)
            return
          }
        }

        next()
      })
    },

    resolveId(id, importer) {
      if (id.startsWith(DEV_PREFIX) && id.endsWith('.js')) {
        return `${VIRTUAL_PREFIX}${id.slice(DEV_PREFIX.length)}`
      }
      if (importer?.startsWith(VIRTUAL_PREFIX) && (id.startsWith('./') || id.startsWith('../'))) {
        const importerRel = importer.slice(VIRTUAL_PREFIX.length)
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(importerRel), id))
        if (!resolved.startsWith('..') && resolved.endsWith('.js')) {
          return `${VIRTUAL_PREFIX}${resolved}`
        }
      }
      return null
    },

    load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX) || cachedPages.size === 0) {
        return null
      }

      const relName = id.slice(VIRTUAL_PREFIX.length)
      if (relName.startsWith(VENDOR_PREFIX)) {
        const vendorFile = relName.slice(VENDOR_PREFIX.length)
        const allScripts: CompiledAsset[] = []
        const allNpm = new Set<string>()
        for (const entry of cachedPages.values()) {
          allScripts.push(...entry.result.scripts)
          for (const pkg of entry.result.npmImports) allNpm.add(pkg)
        }
        const bindings = collectVendorBindings(allScripts, Array.from(allNpm))
        const matched = bindings.find((b) => b.fileName === vendorFile)
        if (matched) {
          return createVendorEntrySource(matched)
        }
        return `export * from ${JSON.stringify(vendorFile.replace(/\.js$/, ''))}\n`
      }

      for (const entry of cachedPages.values()) {
        const script = entry.result.scripts.find((s) => s.fileName === relName)
        if (script) {
          return script.code
        }
      }

      return null
    },

    transform: {
      order: 'post',
      handler(_code, id) {
        if (resolvedConfig.command === 'serve' && id.split('?')[0].endsWith('.vue')) {
          return { code: 'export default {}', map: null }
        }
        return null
      },
    },

    async handleHotUpdate(ctx) {
      const normalizedFile = path.resolve(ctx.file)
      if (path.basename(normalizedFile).startsWith('.vue-static-mod-')) {
        return []
      }
      const isTracked = Array.from(cachedPages.values()).some(
        (entry) =>
          (entry.route.pathsFile !== undefined &&
            path.resolve(entry.route.pathsFile) === normalizedFile) ||
          entry.result.usedFiles.some((f) => path.resolve(f) === normalizedFile),
      )
      const isVueOrData =
        normalizedFile.endsWith('.vue') ||
        normalizedFile.endsWith('.json') ||
        normalizedFile.endsWith('.ts') ||
        normalizedFile.endsWith('.js') ||
        normalizedFile === path.resolve(resolvedConfig.root, 'index.html')

      if (isTracked || isVueOrData) {
        invalidateDevCache(ctx.server)
        ctx.server.ws.send({ type: 'full-reload' })
        return []
      }

      return undefined
    },

    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (!ctx.server) {
          return stripVueStaticScript(html)
        }

        const routes = await getRoutes()
        const reqPath = ctx.originalUrl ?? ctx.path ?? '/'
        const route = matchDevRoute(reqPath, routes) ?? routes[0]
        if (!route) {
          return stripVueStaticScript(html)
        }

        const compiled = await compileRoute(route)

        for (const file of compiled.result.usedFiles) {
          if (file.endsWith('.vue')) {
            const rel = normalizePosix(path.relative(resolvedConfig.root, file))
            if (!rel.startsWith('..')) {
              await ctx.server.transformRequest(`/${rel}`).catch(() => undefined)
            }
          }
        }

        const styleHrefs: string[] = []
        if (findUnoContext(resolvedConfig)) {
          styleHrefs.push(DEV_UNO_PATH)
        }
        if (shouldEnableTransitions(routes, options.navigation)) {
          styleHrefs.push(DEV_TRANSITIONS_PATH)
        }
        for (const style of compiled.result.styles) {
          if (style.code.trim().length > 0) {
            styleHrefs.push(`${DEV_PREFIX}${style.fileName}`)
          }
        }

        const scriptSrcs = getPageEntryScripts(compiled.result.scripts, route.pagePrefix).map(
          (fileName) => `${DEV_PREFIX}${fileName}`,
        )

        const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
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
        await emitSiteBundle({
          emitter: this,
          bundle,
          resolvedConfig,
          rawBuildHtml,
          pagesDirOption,
          cleanUrls,
          explicitBase,
          shouldFormat,
          target,
          navigation: options.navigation,
          unoStrategy,
          staticFiles: options.staticFiles,
          compileRoute,
        })
      },
    },
  }
}

export default vueStatic
export { highlightCode, renderMarkdown } from './markdown.js'
export type { HighlightOptions, MarkdownTocItem, RenderMarkdownResult } from './markdown.js'
export type {
  DynamicPagePathEntry,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from './types.js'
