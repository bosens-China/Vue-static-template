import fs from 'node:fs'
import { VueStaticCompileError, type StaticDataResolver } from '@vue-static-template/core'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import {
  getPageEntryScripts,
  shouldEnableTransitions,
  TRANSITIONS_CSS_FILE,
  UNO_CSS_FILE,
} from '../assets/build-bundle.js'
import {
  injectDevCssHmrClient,
  renderDevRouteShell,
  tryServeDevCss,
  warmDevVueGraph,
} from '../assets/helpers/dev-css.js'
import type { SiteCompileSession } from '../assets/helpers/site-session.js'
import { assertNoRouteStaticCollisions, tryServeStaticFile } from '../assets/static-files.js'
import { findUnoContext } from '../assets/unocss.js'
import { injectIntoHtmlShell, stripVueStaticScript } from '../html.js'
import { buildPageStoreHeadScripts } from '../hydrator/script.js'
import { matchDevRoute, stripDevBase } from '../pages.js'
import { decodeDevPathname, isWithinDevBase } from '../path-utils.js'
import { findLocalizedNotFoundRoute, resolveI18nOptions } from '../routing/i18n.js'
import type {
  CachedPageCompilation,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../types.js'
import { clearDevOverlayError, emitDevCompileErrorOverlay } from './diagnostics/index.js'

export interface DevServerHelperParams {
  server: ViteDevServer
  getResolvedConfig: () => ResolvedConfig
  devPrefix: string
  devUnoPath: string
  devTransitionsPath: string
  session: SiteCompileSession
  getResolver: () => StaticDataResolver
  getRoutes: () => Promise<PageRoute[]>
  getStaticFiles: () => Promise<Map<string, StaticFileEntry>>
  pluginOptions?: VueStaticPluginOptions
}

function handleDevRequestCompileError(params: {
  err: unknown
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
  fallbackFile?: string
  notifyOnDiagnostic: boolean
}): void {
  const { err, server, resolvedConfig, pluginOptions, fallbackFile, notifyOnDiagnostic } = params
  if (!(err instanceof VueStaticCompileError)) return
  let source: string | undefined
  const errFile = err.diagnostic.file || fallbackFile
  if (!err.diagnostic.frame && errFile) {
    try {
      source = fs.readFileSync(errFile, 'utf-8')
    } catch {
      source = undefined
    }
  }
  emitDevCompileErrorOverlay({
    server,
    resolvedConfig,
    pluginOptions,
    diagnostic: err.diagnostic,
    file: errFile,
    source,
    notifyOnDiagnostic,
    error: err,
    skipLogger: true,
  })
}

function isInternalDevUrl(url: string, devPrefix: string): boolean {
  return (
    url.startsWith('/@') ||
    url.startsWith(devPrefix) ||
    url.startsWith('/node_modules/') ||
    url.startsWith('/src/')
  )
}

export function attachDevServerMiddlewares(params: DevServerHelperParams): () => void {
  const {
    server,
    getResolvedConfig,
    devPrefix,
    devUnoPath,
    devTransitionsPath,
    session,
    getResolver,
    getRoutes,
    getStaticFiles,
    pluginOptions,
  } = params

  server.middlewares.use(async (req, res, next) => {
    const resolvedConfig = getResolvedConfig()
    const decodedReqPath = decodeDevPathname(req.url ?? '/')
    if (decodedReqPath === null) {
      res.statusCode = 400
      res.end()
      return
    }
    if (!isWithinDevBase(decodedReqPath, resolvedConfig.base)) return next()

    const url = stripDevBase(req.url ?? '/', resolvedConfig.base)
    const resolver = getResolver()
    try {
      const devCss = await tryServeDevCss({
        url,
        devPrefix,
        devUnoPath,
        devTransitionsPath,
        cachedPages: session.cachedPages,
        resolvedConfig,
        resolveAssetUrl: resolver.resolveAssetUrl,
        resolveImport: resolver.resolveImport,
        devCssDeps: session.devCssDeps,
        devServer: server,
      })
      if (devCss !== null) {
        res.setHeader('Content-Type', 'text/css; charset=utf-8')
        res.end(req.method === 'HEAD' ? undefined : devCss)
        return
      }
      if (!isInternalDevUrl(url, devPrefix) && (req.method === 'GET' || req.method === 'HEAD')) {
        const [staticFiles, routes] = await Promise.all([getStaticFiles(), getRoutes()])
        assertNoRouteStaticCollisions(routes, staticFiles)
        if (tryServeStaticFile(url, req.method, staticFiles, res)) return
        const matched = matchDevRoute(url, routes)
        if (matched) {
          const { statusCode, html } = await renderDevRouteShell(
            url,
            matched,
            resolvedConfig.root,
            server,
            req.originalUrl ?? req.url ?? url,
          )
          res.statusCode = statusCode
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(req.method === 'HEAD' ? undefined : html)
          return
        }
      }
    } catch (err) {
      handleDevRequestCompileError({
        err,
        server,
        resolvedConfig,
        pluginOptions,
        notifyOnDiagnostic: true,
      })
      return next(err)
    }
    next()
  })

  return () => {
    server.middlewares.use(async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next()
      const resolvedConfig = getResolvedConfig()
      const rawUrl = req.originalUrl ?? req.url ?? '/'
      const decoded = decodeDevPathname(rawUrl)
      if (!decoded || !isWithinDevBase(decoded, resolvedConfig.base)) return next()
      const url = stripDevBase(rawUrl, resolvedConfig.base)
      if (!url || isInternalDevUrl(url, devPrefix)) return next()
      try {
        const routes = await getRoutes()
        if (!matchDevRoute(url, routes)) {
          const resolvedI18n = resolveI18nOptions(pluginOptions?.i18n)
          const notFound = findLocalizedNotFoundRoute(url, routes, resolvedI18n)
          if (notFound) {
            const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
            const { html } = await renderDevRouteShell(
              `/${notFound.htmlFileName}`,
              notFound,
              resolvedConfig.root,
              server,
              `${devBase}${notFound.htmlFileName}`,
            )
            res.statusCode = 404
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(req.method === 'HEAD' ? undefined : html)
            return
          }
        }
      } catch (err) {
        handleDevRequestCompileError({
          err,
          server,
          resolvedConfig,
          pluginOptions,
          notifyOnDiagnostic: true,
        })
        return next(err)
      }
      next()
    })
  }
}

export async function transformDevIndexHtml(params: {
  html: string
  originalUrl: string
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  devPrefix: string
  navigation: VueStaticPluginOptions['navigation']
  getRoutes: () => Promise<PageRoute[]>
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
  cachedPages?: ReadonlyMap<string, CachedPageCompilation>
  session?: SiteCompileSession
  getResolver?: () => StaticDataResolver
  pluginOptions?: VueStaticPluginOptions
}): Promise<string> {
  const {
    html,
    originalUrl,
    server,
    resolvedConfig,
    devPrefix,
    navigation,
    getRoutes,
    compileRoute,
    cachedPages,
    session,
    getResolver,
    pluginOptions,
  } = params
  const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
  const devBasePrefix = devBase.slice(1)
  const devPrefixHref = `${devBase}${devPrefix.slice(1)}`
  let routes: PageRoute[]
  try {
    routes = await getRoutes()
  } catch (err) {
    handleDevRequestCompileError({
      err,
      server,
      resolvedConfig,
      pluginOptions,
      notifyOnDiagnostic: true,
    })
    throw err
  }
  const reqPath = stripDevBase(originalUrl, devBase)
  const resolvedI18n = resolveI18nOptions(pluginOptions?.i18n)
  const route =
    matchDevRoute(reqPath, routes) ??
    findLocalizedNotFoundRoute(reqPath, routes, resolvedI18n) ??
    routes.find((r) => r.routePath === '/') ??
    routes[0]
  if (!route) return stripVueStaticScript(html)

  const existing = cachedPages?.get(route.htmlFileName)
  let compiled: CachedPageCompilation
  try {
    compiled = existing ?? (await compileRoute(route))
  } catch (err) {
    handleDevRequestCompileError({
      err,
      server,
      resolvedConfig,
      pluginOptions,
      fallbackFile: route.entryFile,
      notifyOnDiagnostic: false,
    })
    throw err
  }
  clearDevOverlayError(server, route.entryFile)
  if (!existing) {
    await warmDevVueGraph(compiled.result.usedFiles, resolvedConfig.root, server)
  }

  const styleHrefs: string[] = []
  if (findUnoContext(resolvedConfig)) styleHrefs.push(`${devPrefixHref}${UNO_CSS_FILE}`)
  if (shouldEnableTransitions(routes, navigation)) {
    styleHrefs.push(`${devPrefixHref}${TRANSITIONS_CSS_FILE}`)
  }
  for (const style of compiled.result.styles) {
    if (style.code.trim().length > 0) styleHrefs.push(`${devPrefixHref}${style.fileName}`)
  }
  const scriptSrcs = getPageEntryScripts(compiled.result.scripts, route.pagePrefix).map(
    (fileName) => `${devPrefixHref}${fileName}`,
  )
  const { headScripts, trackedFiles } = buildPageStoreHeadScripts({
    result: compiled.result,
    resolveImport: getResolver?.().resolveImport,
    cache: session?.storeScanCache,
  })
  if (session) {
    session.recordRouteStoreFiles(route.htmlFileName, trackedFiles)
  }
  const htmlWithAssets = injectIntoHtmlShell(html, {
    bodyHtml: compiled.result.html,
    styleHrefs,
    scriptSrcs,
    headScripts,
    meta: compiled.result.meta,
    resolveHeadHref: (assetPath) =>
      devBasePrefix && assetPath.startsWith(devBasePrefix)
        ? `/${assetPath}`
        : `${devBase}${assetPath}`,
  })
  return injectDevCssHmrClient(htmlWithAssets, devBase)
}
