import path from 'node:path'
import type { StaticDataResolver } from '@vue-static-template/core'
import type { Connect, ResolvedConfig, ViteDevServer } from 'vite'
import { collectProjectFiles } from '../../cli/scan.js'
import { stripDevBase } from '../../pages.js'
import { decodeDevPathname, normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
import { buildSiteInspection } from './inspect.js'
import { renderPanelHtml } from './panel/html.js'
import type { SiteInspection } from './types.js'

export const DEVTOOLS_PATH = '/__vue-static/'
export const DEVTOOLS_API_PATH = `${DEVTOOLS_PATH}api/inspect.json`

function isWithinBase(decodedPath: string, base: string): boolean {
  if (!base.startsWith('/') || base === '/') return true
  const decodedBase = decodeDevPathname(base) ?? base
  const trimmed = decodedBase.endsWith('/') ? decodedBase.slice(0, -1) : decodedBase
  return decodedPath === trimmed || decodedPath.startsWith(`${trimmed}/`)
}

/**
 * Dev-only inspector: `GET <base>__vue-static/` (panel) and `GET <base>__vue-static/api/inspect.json`.
 * Never registered for `vite build`, so production output carries 0 B of devtools code.
 */
export function attachDevtoolsMiddleware(params: {
  server: ViteDevServer
  getResolvedConfig: () => ResolvedConfig
  getRoutes: () => Promise<PageRoute[]>
  getResolver: () => StaticDataResolver
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
  cachedPages: ReadonlyMap<string, CachedPageCompilation>
  getPagesRoot: () => string
}): void {
  const { server, getResolvedConfig, getRoutes, getResolver, compileRoute, cachedPages } = params
  const { getPagesRoot } = params
  const loadInspection = async (): Promise<SiteInspection> => {
    const config = getResolvedConfig()
    const compiledPages: CachedPageCompilation[] = []
    for (const route of await getRoutes()) {
      compiledPages.push(cachedPages.get(route.htmlFileName) ?? (await compileRoute(route)))
    }
    const outDir = path.resolve(config.root, config.build.outDir ?? 'dist')
    return buildSiteInspection({
      root: config.root,
      base: config.base,
      pagesRoot: getPagesRoot(),
      compiledPages,
      vueFiles: collectProjectFiles(config.root, outDir).vueFiles,
      resolver: getResolver(),
      includeCode: true,
    })
  }
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const config = getResolvedConfig()
    const decoded = decodeDevPathname(req.url ?? '/')
    if (!decoded || !isWithinBase(decoded, config.base)) return next()
    const url = stripDevBase(req.url ?? '/', config.base).split('?')[0] ?? ''
    const isPanel = url === DEVTOOLS_PATH
    const isApi = url === DEVTOOLS_API_PATH
    if (url === DEVTOOLS_PATH.slice(0, -1)) {
      const devBase = config.base.startsWith('/') ? config.base : '/'
      res.statusCode = 302
      res.setHeader('Location', `${devBase}${DEVTOOLS_PATH.slice(1)}`)
      res.end()
      return
    }
    if (!isPanel && !isApi) return next()
    try {
      if (isPanel) {
        const devBase = config.base.startsWith('/') ? config.base : '/'
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(
          req.method === 'HEAD'
            ? undefined
            : renderPanelHtml({
                openInEditorUrl: `${devBase}__open-in-editor`,
                root: normalizeFsPath(config.root),
              }),
        )
        return
      }
      const inspection = await loadInspection()
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(inspection))
    } catch (err) {
      next(err)
    }
  }
  server.middlewares.use(handler)
}
