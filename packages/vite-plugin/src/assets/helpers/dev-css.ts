import fs from 'node:fs'
import path from 'node:path'
import {
  createComponentIdentityRegistry,
  type CompileDiagnostic,
  type ComponentIdentityRegistry,
  type StaticDataResolver,
} from '@vue-static-template/core'
import postcss from 'postcss'
import {
  isRunnableDevEnvironment,
  type HmrContext,
  type ResolvedConfig,
  type ViteDevServer,
} from 'vite'
import { appendBeforeBodyClose, createFallbackHtmlShell, TRANSITIONS_CSS } from '../../html.js'
import { isTrackedDevFile } from '../../pages.js'
import { decodeDevPathname, normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
import { UNO_CSS_FILE } from '../build-bundle.js'
import { parseCssImportParams } from '../css/at-rules.js'
import { findUnoContext, generateSiteUnoCss } from '../unocss.js'
import { preprocessCssWithUrlRewrite } from './css-urls.js'
import type { SiteCompileSession } from './site-session.js'
import { resolveCssPreprocessFile } from './static-assets.js'

export const DEV_CSS_HMR_EVENT = 'vue-static:css-update'

export function injectDevCssHmrClient(html: string, devBase: string): string {
  const clientUrl = `${devBase}@vite/client`
  const snippet = [
    `<script type="module">`,
    `import { createHotContext } from ${JSON.stringify(clientUrl)};`,
    `const hot = createHotContext('/__vue-static/css-hmr');`,
    `if (hot) {`,
    `  hot.on(${JSON.stringify(DEV_CSS_HMR_EVENT)}, ({ paths, t }) => {`,
    `    const set = new Set(paths);`,
    `    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {`,
    `      const raw = link.getAttribute('href') || '';`,
    `      const next = new URL(raw, location.href);`,
    `      let decoded = next.pathname;`,
    `      try { decoded = decodeURIComponent(decoded); } catch {}`,
    `      if (!set.has(decoded) && !set.has(next.pathname)) continue;`,
    `      next.searchParams.set('t', String(t));`,
    `      link.setAttribute('href', next.pathname + next.search);`,
    `    }`,
    `  });`,
    `}`,
    `</script>`,
  ].join('\n')
  return appendBeforeBodyClose(html, snippet)
}

export async function warmDevVueGraph(
  usedFiles: readonly string[],
  root: string,
  server: ViteDevServer,
): Promise<void> {
  const resolvedRoot = path.resolve(root)
  for (const file of usedFiles) {
    const absFile = path.resolve(file)
    const rel = normalizeFsPath(path.relative(resolvedRoot, absFile))
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      server.watcher.add(absFile)
    } else if (file.endsWith('.vue')) {
      await server.transformRequest(`/${rel}`).catch(() => undefined)
    }
  }
}

export async function renderDevRouteShell(
  url: string,
  matched: PageRoute,
  root: string,
  server: ViteDevServer,
  originalUrl?: string,
): Promise<{ statusCode: number; html: string }> {
  const shellPath = path.resolve(root, 'index.html')
  const rawShell = fs.existsSync(shellPath)
    ? fs.readFileSync(shellPath, 'utf-8')
    : createFallbackHtmlShell()
  const html = await server.transformIndexHtml(url, rawShell, originalUrl)
  return { statusCode: matched.pagePrefix === '404' ? 404 : 200, html }
}

export async function findAndProcessDevVirtualCss(
  relName: string,
  cachedPages: Iterable<CachedPageCompilation>,
  resolvedConfig: ResolvedConfig,
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl'],
  devCssDeps?: Set<string>,
  devServer?: ViteDevServer,
  resolveImport?: StaticDataResolver['resolveImport'],
): Promise<string | null> {
  for (const entry of cachedPages) {
    const style = entry.result.styles.find((s) => s.fileName === relName)
    if (style) {
      return processDevVirtualCss(
        style.code,
        style.fileName,
        style.sourceFile,
        resolvedConfig,
        resolveAssetUrl,
        devCssDeps,
        devServer,
        resolveImport,
      )
    }
  }
  return null
}

export async function tryServeDevCss(params: {
  url: string
  devPrefix: string
  devUnoPath: string
  devTransitionsPath: string
  cachedPages: Map<string, CachedPageCompilation>
  resolvedConfig: ResolvedConfig
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
  devCssDeps?: Set<string>
  devServer?: ViteDevServer
}): Promise<string | null> {
  const decodedUrl = decodeDevPathname(params.url)
  if (!decodedUrl) return null
  if (decodedUrl === params.devTransitionsPath) return TRANSITIONS_CSS
  if (decodedUrl === params.devUnoPath) {
    const unoCtx = findUnoContext(params.resolvedConfig)
    if (!unoCtx || params.cachedPages.size === 0) return ''
    return generateSiteUnoCss(unoCtx, params.cachedPages.values(), params.resolvedConfig.root)
  }
  if (decodedUrl.startsWith(params.devPrefix) && decodedUrl.endsWith('.css')) {
    return findAndProcessDevVirtualCss(
      decodedUrl.slice(params.devPrefix.length),
      params.cachedPages.values(),
      params.resolvedConfig,
      params.resolveAssetUrl,
      params.devCssDeps,
      params.devServer,
      params.resolveImport,
    )
  }
  return null
}

export function emitCompileWarnings(
  warnings: readonly CompileDiagnostic[] | undefined,
  emitted: Set<string>,
  resolvedConfig: ResolvedConfig,
): void {
  if (!warnings || warnings.length === 0) return
  for (const w of warnings) {
    const key = `${w.code}:${w.file}:${w.line ?? ''}:${w.message}`
    if (emitted.has(key)) continue
    emitted.add(key)
    const loc = w.line !== undefined ? `:${w.line}` : ''
    resolvedConfig.logger.warn(`[vite-plugin-vue-static] [${w.code}] ${w.file}${loc}\n${w.message}`)
  }
}

function rewriteRelativeCssImports(code: string, sourceFile: string, root: string): string {
  const sourceDir = path.dirname(path.resolve(sourceFile))
  const resolvedRoot = path.resolve(root)
  try {
    const ast = postcss.parse(code, { from: sourceFile })
    ast.walkAtRules('import', (atRule) => {
      const parsed = parseCssImportParams(atRule.params)
      if (!parsed || (!parsed.url.startsWith('./') && !parsed.url.startsWith('../'))) return
      const rel = normalizeFsPath(path.relative(resolvedRoot, path.resolve(sourceDir, parsed.url)))
      if (!rel.startsWith('..')) {
        const cond = parsed.conditions ? ` ${parsed.conditions}` : ''
        atRule.params = `${JSON.stringify(`/${rel}`)}${cond}`
      }
    })
    return ast.toString()
  } catch {
    return code
  }
}

export async function processDevVirtualCss(
  code: string,
  fileName: string,
  sourceFile: string | undefined,
  resolvedConfig: ResolvedConfig,
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl'],
  devCssDeps?: Set<string>,
  devServer?: ViteDevServer,
  resolveImport?: StaticDataResolver['resolveImport'],
): Promise<string> {
  if (code.trim().length === 0) return ''
  const absFile = resolveCssPreprocessFile(resolvedConfig.root, fileName, sourceFile)
  try {
    const processed = await preprocessCssWithUrlRewrite(code, absFile, resolvedConfig, {
      outputFileName: fileName,
      fallbackSourceFile: absFile,
      isDev: true,
      resolveAssetUrl,
      resolveImport,
    })
    if (devCssDeps) {
      const resolvedRoot = path.resolve(resolvedConfig.root)
      for (const dep of processed.deps) {
        const absDep = path.resolve(dep)
        devCssDeps.add(normalizeFsPath(absDep))
        const rel = normalizeFsPath(path.relative(resolvedRoot, absDep))
        if (devServer && (rel.startsWith('..') || path.isAbsolute(rel))) {
          devServer.watcher.add(absDep)
        }
      }
    }
    return processed.code
  } catch {
    return sourceFile ? rewriteRelativeCssImports(code, sourceFile, resolvedConfig.root) : code
  }
}

function isPageAffectedByFile(page: CachedPageCompilation, normalizedFile: string): boolean {
  const target = normalizeFsPath(path.resolve(normalizedFile))
  return (
    normalizeFsPath(path.resolve(page.route.entryFile)) === target ||
    page.route.layouts.some((layout) => normalizeFsPath(path.resolve(layout)) === target) ||
    page.result.usedFiles.some((used) => normalizeFsPath(path.resolve(used)) === target)
  )
}

function isTrackedInSsrEnvironment(server: ViteDevServer, rawFile: string): boolean {
  const ssrEnv = server.environments?.ssr
  if (!ssrEnv) return false
  const resolved = path.resolve(rawFile)
  const posix = resolved.replace(/\\/g, '/')
  const upperPosix = /^[a-z]:\//.test(posix) ? `${posix[0]!.toUpperCase()}${posix.slice(1)}` : posix
  const lowerPosix = normalizeFsPath(resolved)
  for (const candidate of new Set([rawFile, posix, upperPosix, lowerPosix, resolved])) {
    const graphMods = ssrEnv.moduleGraph.getModulesByFile(candidate)
    if (graphMods && graphMods.size > 0) return true
    if (isRunnableDevEnvironment(ssrEnv)) {
      const evalMods = ssrEnv.runner.evaluatedModules.getModulesByFile(candidate)
      if (evalMods && evalMods.size > 0) return true
    }
  }
  return false
}

function nonEmptyStyleFileNames(page: CachedPageCompilation): string[] {
  return page.result.styles.filter((s) => s.code.trim().length > 0).map((s) => s.fileName)
}

function isPureCssChange(prev: CachedPageCompilation, next: CachedPageCompilation): boolean {
  if (prev.result.html !== next.result.html) return false
  if (JSON.stringify(prev.result.meta ?? null) !== JSON.stringify(next.result.meta ?? null)) {
    return false
  }
  if (prev.result.scripts.length !== next.result.scripts.length) return false
  for (let i = 0; i < prev.result.scripts.length; i++) {
    const a = prev.result.scripts[i]!
    const b = next.result.scripts[i]!
    if (a.fileName !== b.fileName || a.code !== b.code) return false
  }
  const prevStyles = nonEmptyStyleFileNames(prev)
  const nextStyles = nonEmptyStyleFileNames(next)
  return prevStyles.length === nextStyles.length && prevStyles.every((n, i) => n === nextStyles[i])
}

export interface HmrStagingContext {
  pages: Map<string, CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
}

export async function handleDevHotUpdate(params: {
  ctx: HmrContext
  resolvedConfig: ResolvedConfig
  pagesRoot: string
  devPrefix: string
  session: SiteCompileSession
  compileRoute: (route: PageRoute, staging?: HmrStagingContext) => Promise<CachedPageCompilation>
}): Promise<[] | undefined> {
  const { ctx, resolvedConfig, pagesRoot, devPrefix, session, compileRoute } = params
  const normalizedFile = normalizeFsPath(path.resolve(ctx.file))
  const isSsrTracked = isTrackedInSsrEnvironment(ctx.server, ctx.file)
  if (
    !isSsrTracked &&
    !isTrackedDevFile(
      normalizedFile,
      resolvedConfig.root,
      pagesRoot,
      session.cachedPages.values(),
      session.devCssDeps,
    )
  ) {
    return undefined
  }

  const isVueOrCss = normalizedFile.endsWith('.vue') || normalizedFile.endsWith('.css')
  if (!isVueOrCss) {
    session.invalidateDev(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  if (session.cachedPages.size === 0) {
    session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const wasCssDep = Array.from(session.devCssDeps).some(
    (dep) => normalizeFsPath(path.resolve(dep)) === normalizedFile,
  )
  const previousPages = Array.from(session.cachedPages.values())
  const affectedRoutes = new Set(
    previousPages
      .filter((page) => wasCssDep || isPageAffectedByFile(page, normalizedFile))
      .map((page) => page.route.htmlFileName),
  )
  if (affectedRoutes.size === 0) {
    session.resetResolver()
    session.compileCache.clear()
    return []
  }

  const prevCssDeps = Array.from(session.devCssDeps)
  session.resetResolver()
  session.compileCache.clear()
  const stagedPages = new Map<string, CachedPageCompilation>()
  const stagedRegistry = session.identityRegistry
    ? createComponentIdentityRegistry({ rootDir: resolvedConfig.root })
    : undefined

  let recompiled: CachedPageCompilation[]
  try {
    recompiled = []
    for (const prev of previousPages) {
      recompiled.push(
        await compileRoute(prev.route, { pages: stagedPages, identityRegistry: stagedRegistry }),
      )
    }
  } catch {
    session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const pureCssOnly = previousPages.every((prev, i) => isPureCssChange(prev, recompiled[i]!))
  if (!pureCssOnly) {
    session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  session.cachedPages.clear()
  for (const item of recompiled) {
    session.cachedPages.set(item.route.htmlFileName, item)
  }
  if (stagedRegistry) session.identityRegistry = stagedRegistry
  for (const dep of prevCssDeps) session.devCssDeps.add(dep)

  const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
  const devPrefixHref = `${devBase}${devPrefix.slice(1)}`
  const changedPaths = new Set<string>()
  for (let i = 0; i < previousPages.length; i++) {
    const prev = previousPages[i]!
    const next = recompiled[i]!
    if (!affectedRoutes.has(prev.route.htmlFileName)) continue
    const prevCodeByName = new Map(prev.result.styles.map((s) => [s.fileName, s.code]))
    for (const style of next.result.styles) {
      if (style.code.trim().length === 0) continue
      if (wasCssDep || prevCodeByName.get(style.fileName) !== style.code) {
        changedPaths.add(`${devPrefixHref}${style.fileName}`)
      }
    }
  }
  if (changedPaths.size === 0) {
    for (const next of recompiled) {
      if (!affectedRoutes.has(next.route.htmlFileName)) continue
      for (const fileName of nonEmptyStyleFileNames(next)) {
        changedPaths.add(`${devPrefixHref}${fileName}`)
      }
    }
  }
  if (findUnoContext(resolvedConfig)) {
    changedPaths.add(`${devPrefixHref}${UNO_CSS_FILE}`)
  }

  ctx.server.ws.send({
    type: 'custom',
    event: DEV_CSS_HMR_EVENT,
    data: { paths: Array.from(changedPaths), t: Date.now() },
  })
  return []
}
