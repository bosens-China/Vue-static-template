import fs from 'node:fs'
import path from 'node:path'
import { formatCode, type FormatOption } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import type { CachedPageCompilation, UnoContextLike, UnoPluginApiLike } from '../types.js'

export interface UnoSourceInput {
  id: string
  code: string
}

const PRE_BLOCK_RE = /(<pre\b[^>]*>)[\s\S]*?(<\/pre>)/gi
const UNO_SOURCE_EXT_RE = /\.(?:vue|[cm]?[jt]s|html?)$/i

function stripPreBodiesForHtml(source: UnoSourceInput): string {
  if (!source.id.endsWith('.html')) {
    return source.code
  }
  return source.code.replace(PRE_BLOCK_RE, '$1$2')
}

export function collectUnoSources(
  usedFiles: Iterable<string>,
  htmlPages: { fileName: string; html: string }[],
  scripts: { fileName: string; code: string }[],
  root: string,
): UnoSourceInput[] {
  const sources: UnoSourceInput[] = []

  for (const file of usedFiles) {
    if (!UNO_SOURCE_EXT_RE.test(file)) continue
    try {
      sources.push({ id: file, code: fs.readFileSync(file, 'utf-8') })
    } catch {
      // Ignore transient missing files
    }
  }

  for (const page of htmlPages) {
    sources.push({ id: path.resolve(root, page.fileName), code: page.html })
  }

  for (const script of scripts) {
    sources.push({ id: path.resolve(root, script.fileName), code: script.code })
  }

  return sources
}

function isUnoPluginApi(value: unknown): value is UnoPluginApiLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'getContext' in value &&
    typeof (value as { getContext?: unknown }).getContext === 'function'
  )
}

export function findUnoContext(config: ResolvedConfig): UnoContextLike | null {
  for (const plugin of config.plugins) {
    if (plugin.name === 'unocss:api' && isUnoPluginApi(plugin.api)) {
      return plugin.api.getContext()
    }
  }
  return null
}

export async function generateUnoCss(
  unoCtx: UnoContextLike,
  sources: UnoSourceInput[],
  format: FormatOption = false,
): Promise<string> {
  await unoCtx.ready

  const tokens = new Set<string>()
  const applyExtractors = unoCtx.uno.applyExtractors?.bind(unoCtx.uno)

  for (const source of sources) {
    const scanCode = stripPreBodiesForHtml(source)
    if (applyExtractors) {
      await applyExtractors(scanCode, source.id, tokens)
    } else {
      await unoCtx.extract(scanCode, source.id)
    }
  }

  if (!applyExtractors) {
    await unoCtx.flushTasks()
  }

  for (const token of unoCtx.tokens) {
    tokens.add(token)
  }

  if (tokens.size === 0) {
    return ''
  }

  const generated = await unoCtx.uno.generate(tokens, {
    preflights: true,
    minify: false,
  })

  if (generated.matched.size === 0 || generated.css.trim().length === 0) {
    return ''
  }

  return formatCode(generated.css, 'css', format)
}

export async function generateSiteUnoCss(
  unoCtx: UnoContextLike,
  pages: Iterable<CachedPageCompilation>,
  root: string,
  extraScripts?: Iterable<{ fileName: string; code: string }>,
): Promise<string> {
  const usedFiles = new Set<string>()
  const htmlPages: { fileName: string; html: string }[] = []
  const scripts: { fileName: string; code: string }[] = []

  for (const entry of pages) {
    for (const f of entry.result.usedFiles) usedFiles.add(f)
    htmlPages.push({ fileName: entry.route.htmlFileName, html: entry.result.html })
    if (!extraScripts) {
      scripts.push(...entry.result.scripts)
    }
  }
  if (extraScripts) {
    for (const script of extraScripts) scripts.push(script)
  }

  const sources = collectUnoSources(usedFiles, htmlPages, scripts, root)
  return generateUnoCss(unoCtx, sources, false)
}
