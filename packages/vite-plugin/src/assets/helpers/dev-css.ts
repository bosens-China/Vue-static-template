import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic, StaticDataResolver } from '@vue-static-template/core'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import { createFallbackHtmlShell, TRANSITIONS_CSS } from '../../html.js'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
import { findUnoContext, generateSiteUnoCss } from '../unocss.js'
import { preprocessCssWithUrlRewrite } from './css-urls.js'
import { resolveCssPreprocessFile } from './static-assets.js'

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
