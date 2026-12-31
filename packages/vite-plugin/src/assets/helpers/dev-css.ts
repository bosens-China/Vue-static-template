import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  type CompileDiagnostic,
  type StaticDataResolver,
} from '@vue-static-template/core'
import postcss from 'postcss'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import { appendBeforeBodyClose, createFallbackHtmlShell, TRANSITIONS_CSS } from '../../html.js'
import { decodeDevPathname, normalizeFsPath } from '../../path-utils.js'
import { isNotFoundRoute } from '../../routing/i18n.js'
import type { CachedPageCompilation, PageRoute, VueStaticPluginOptions } from '../../types.js'
import { parseCssImportParams } from '../css/at-rules.js'
import { findUnoContext, generateSiteUnoCss } from '../unocss.js'
import { preprocessCssWithUrlRewrite } from './css-urls.js'
import { resolveCssPreprocessFile } from './static-assets.js'

export { handleDevHotUpdate, type HmrStagingContext } from '../../dev/hmr.js'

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
  return { statusCode: isNotFoundRoute(matched) ? 404 : 200, html }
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
  pluginOptions?: VueStaticPluginOptions,
): void {
  if (!warnings || warnings.length === 0) return
  for (const w of warnings) {
    const severity = resolveDiagnosticSeverity(w.code, 'warn', pluginOptions)
    if (severity === 'off') continue
    const key = `${w.code}:${w.file}:${w.line ?? ''}:${w.message}`
    if (severity === 'warn' && emitted.has(key)) continue
    emitted.add(key)
    const enriched = enrichCompileDiagnostic({ ...w, severity })
    pluginOptions?.onDiagnostic?.(enriched)
    if (severity === 'error') {
      throw new VueStaticCompileError(enriched)
    }
    resolvedConfig.logger.warn(`[vite-plugin-vue-static] ${formatCompileDiagnostic(enriched)}`)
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
