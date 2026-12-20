import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic, StaticDataResolver } from '@vue-static-template/core'
import type { HmrContext, ResolvedConfig, ViteDevServer } from 'vite'
import { createFallbackHtmlShell, TRANSITIONS_CSS } from '../../html.js'
import { isTrackedDevFile } from '../../pages.js'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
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
    `      if (!set.has(next.pathname)) continue;`,
    `      next.searchParams.set('t', String(t));`,
    `      link.setAttribute('href', next.pathname + next.search);`,
    `    }`,
    `  });`,
    `}`,
    `</script>`,
  ].join('\n')
  return /<\/body>/i.test(html)
    ? html.replace(/<\/body>/i, () => `  ${snippet}\n</body>`)
    : `${html}\n${snippet}`
}

export async function warmDevVueGraph(
  usedFiles: readonly string[],
  root: string,
  server: ViteDevServer,
): Promise<void> {
  const resolvedRoot = path.resolve(root)
  for (const file of usedFiles) {
    const absFile = path.resolve(file)
    const rel = path.relative(resolvedRoot, absFile).split(path.sep).join('/')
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
): Promise<{ statusCode: number; html: string }> {
  const shellPath = path.resolve(root, 'index.html')
  const rawShell = fs.existsSync(shellPath)
    ? fs.readFileSync(shellPath, 'utf-8')
    : createFallbackHtmlShell()
  const html = await server.transformIndexHtml(url, rawShell)
  return { statusCode: matched.pagePrefix === '404' ? 404 : 200, html }
}

export async function findAndProcessDevVirtualCss(
  relName: string,
  cachedPages: Iterable<CachedPageCompilation>,
  resolvedConfig: ResolvedConfig,
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl'],
  devCssDeps?: Set<string>,
  devServer?: ViteDevServer,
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
  devCssDeps?: Set<string>
  devServer?: ViteDevServer
}): Promise<string | null> {
  const {
    url,
    devPrefix,
    devUnoPath,
    devTransitionsPath,
    cachedPages,
    resolvedConfig,
    resolveAssetUrl,
    devCssDeps,
    devServer,
  } = params
  if (url === devTransitionsPath) return TRANSITIONS_CSS
  if (url === devUnoPath) {
    const unoCtx = findUnoContext(resolvedConfig)
    if (!unoCtx || cachedPages.size === 0) return ''
    return generateSiteUnoCss(unoCtx, cachedPages.values(), resolvedConfig.root)
  }
  if (url.startsWith(devPrefix) && url.endsWith('.css')) {
    return findAndProcessDevVirtualCss(
      url.slice(devPrefix.length),
      cachedPages.values(),
      resolvedConfig,
      resolveAssetUrl,
      devCssDeps,
      devServer,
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

const RELATIVE_CSS_IMPORT_RE = /@import\s+(?:url\(\s*)?(['"])(\.\.?\/[^'"]+)\1\s*\)?([^;]*;)/g

/**
 * Rewrite relative `@import` paths to Vite root-relative `/...` URLs as a fallback
 * when `preprocessCSS` cannot inline them directly.
 */
function rewriteRelativeCssImports(code: string, sourceFile: string, root: string): string {
  const sourceDir = path.dirname(path.resolve(sourceFile))
  const resolvedRoot = path.resolve(root)
  return code.replace(RELATIVE_CSS_IMPORT_RE, (full, quote: string, spec: string, tail: string) => {
    const targetAbs = path.resolve(sourceDir, spec)
    const relFromRoot = path.relative(resolvedRoot, targetAbs).split(path.sep).join('/')
    if (!relFromRoot.startsWith('..')) {
      return `@import ${quote}/${relFromRoot}${quote}${tail}`
    }
    return full
  })
}

/**
 * Process a virtual dev CSS asset against its real `.vue` source file path so
 * relative `@import` rules (e.g. `@import '../../../packages/ui/tokens.css'`) resolve
 * identically in `vite dev` and `vite build` (DF-11).
 */
export async function processDevVirtualCss(
  code: string,
  fileName: string,
  sourceFile: string | undefined,
  resolvedConfig: ResolvedConfig,
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl'],
  devCssDeps?: Set<string>,
  devServer?: ViteDevServer,
): Promise<string> {
  if (code.trim().length === 0) return ''
  const absFile = resolveCssPreprocessFile(resolvedConfig.root, fileName, sourceFile)
  try {
    const processed = await preprocessCssWithUrlRewrite(code, absFile, resolvedConfig, {
      outputFileName: fileName,
      fallbackSourceFile: absFile,
      isDev: true,
      resolveAssetUrl,
    })
    if (devCssDeps) {
      const resolvedRoot = path.resolve(resolvedConfig.root)
      for (const dep of processed.deps) {
        const absDep = path.resolve(dep)
        devCssDeps.add(absDep)
        const rel = path.relative(resolvedRoot, absDep).split(path.sep).join('/')
        if (devServer && (rel.startsWith('..') || path.isAbsolute(rel))) {
          devServer.watcher.add(absDep)
        }
      }
    }
    return processed.code
  } catch {
    if (sourceFile) {
      return rewriteRelativeCssImports(code, sourceFile, resolvedConfig.root)
    }
    return code
  }
}

function isPageAffectedByFile(page: CachedPageCompilation, normalizedFile: string): boolean {
  return (
    path.resolve(page.route.entryFile) === normalizedFile ||
    page.route.layouts.some((layout) => path.resolve(layout) === normalizedFile) ||
    page.result.usedFiles.some((used) => path.resolve(used) === normalizedFile)
  )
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
  if (prevStyles.length !== nextStyles.length) return false
  return prevStyles.every((name, i) => name === nextStyles[i])
}

export async function handleDevHotUpdate(params: {
  ctx: HmrContext
  resolvedConfig: ResolvedConfig
  pagesRoot: string
  devPrefix: string
  session: SiteCompileSession
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
}): Promise<[] | undefined> {
  const { ctx, resolvedConfig, pagesRoot, devPrefix, session, compileRoute } = params
  const normalizedFile = path.resolve(ctx.file)
  if (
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

  const wasCssDep = session.devCssDeps.has(normalizedFile)
  const previousPages = Array.from(session.cachedPages.values())
  const affectedRoutes = new Set(
    previousPages
      .filter((page) => wasCssDep || isPageAffectedByFile(page, normalizedFile))
      .map((page) => page.route.htmlFileName),
  )
  if (affectedRoutes.size === 0) {
    session.compileCache.clear()
    return []
  }

  const prevCssDeps = Array.from(session.devCssDeps)
  session.resetResolver()
  session.compileCache.clear()
  session.emittedWarnings.clear()
  session.emittedStaticAssets.clear()
  session.identityRegistry?.clear()
  session.cachedPages.clear()

  let recompiled: CachedPageCompilation[]
  try {
    recompiled = []
    for (const prev of previousPages) {
      recompiled.push(await compileRoute(prev.route))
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

  ctx.server.ws.send({
    type: 'custom',
    event: DEV_CSS_HMR_EVENT,
    data: { paths: Array.from(changedPaths), t: Date.now() },
  })
  return []
}
