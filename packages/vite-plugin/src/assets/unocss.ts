import fs from 'node:fs'
import path from 'node:path'
import { formatCode } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import type { CachedPageCompilation, UnoContextLike, UnoPluginApiLike } from '../types.js'

export interface UnoSourceInput {
  id: string
  code: string
}

export interface SplitUnoCssResult {
  sharedCss: string
  pageCss: Map<string, string>
}

export function collectUnoSources(
  usedFiles: Iterable<string>,
  htmlPages: { fileName: string; html: string }[],
  scripts: { fileName: string; code: string }[],
  root: string,
): UnoSourceInput[] {
  const sources: UnoSourceInput[] = []

  for (const file of usedFiles) {
    try {
      const code = fs.readFileSync(file, 'utf-8')
      sources.push({ id: file, code })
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
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as { getContext?: unknown }
  return typeof candidate.getContext === 'function'
}

export function findUnoContext(config: ResolvedConfig): UnoContextLike | null {
  for (const plugin of config.plugins) {
    if (plugin.name === 'unocss:api' && isUnoPluginApi(plugin.api)) {
      return plugin.api.getContext()
    }
  }
  return null
}

const PRE_BLOCK_RE = /(<pre\b[^>]*>)[\s\S]*?(<\/pre>)/gi

function stripPreBodiesForHtml(source: UnoSourceInput): string {
  if (!source.id.endsWith('.html')) {
    return source.code
  }
  return source.code.replace(PRE_BLOCK_RE, '$1$2')
}

export async function generateUnoCss(
  unoCtx: UnoContextLike,
  sources: UnoSourceInput[],
  shouldFormat: boolean,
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

  return shouldFormat ? formatCode(generated.css, 'css') : generated.css
}

export async function generateSplitUnoCss(
  unoCtx: UnoContextLike,
  compiledList: CachedPageCompilation[],
  allScripts: Map<string, string>,
  root: string,
  strategy: 'split' | 'shared',
  shouldFormat: boolean,
): Promise<SplitUnoCssResult> {
  await unoCtx.ready
  const applyExtractors = unoCtx.uno.applyExtractors?.bind(unoCtx.uno)

  if (strategy === 'shared' || compiledList.length <= 1 || !applyExtractors) {
    const usedFiles = new Set<string>()
    const htmlPages = compiledList.map((item) => {
      for (const f of item.result.usedFiles) usedFiles.add(f)
      return { fileName: item.route.htmlFileName, html: item.result.html }
    })
    const scriptList = Array.from(allScripts.entries()).map(([fileName, code]) => ({
      fileName,
      code,
    }))
    const sources = collectUnoSources(usedFiles, htmlPages, scriptList, root)
    const sharedCss = await generateUnoCss(unoCtx, sources, shouldFormat)
    return { sharedCss, pageCss: new Map() }
  }

  const fileTokenCache = new Map<string, Set<string>>()
  const scriptTokenCache = new Map<string, Set<string>>()
  const pageTokensMap = new Map<string, Set<string>>()

  const extractCached = async (
    cache: Map<string, Set<string>>,
    key: string,
    source: UnoSourceInput,
  ): Promise<Set<string>> => {
    const cached = cache.get(key)
    if (cached) return cached
    const extracted = new Set<string>()
    await applyExtractors(stripPreBodiesForHtml(source), source.id, extracted)
    cache.set(key, extracted)
    return extracted
  }

  for (const compiled of compiledList) {
    const pageTokens = new Set<string>()

    for (const file of compiled.result.usedFiles) {
      let cached = fileTokenCache.get(file)
      if (!cached) {
        cached = new Set<string>()
        try {
          const code = fs.readFileSync(file, 'utf-8')
          await applyExtractors(code, file, cached)
        } catch {
          // Ignore transient missing files
        }
        fileTokenCache.set(file, cached)
      }
      for (const token of cached) pageTokens.add(token)
    }

    const htmlSource: UnoSourceInput = {
      id: path.resolve(root, compiled.route.htmlFileName),
      code: compiled.result.html,
    }
    await applyExtractors(stripPreBodiesForHtml(htmlSource), htmlSource.id, pageTokens)

    for (const script of compiled.result.scripts) {
      if (script.code.trim().length === 0) continue
      const cached = await extractCached(scriptTokenCache, script.fileName, {
        id: path.resolve(root, script.fileName),
        code: script.code,
      })
      for (const token of cached) pageTokens.add(token)
    }

    pageTokensMap.set(compiled.route.htmlFileName, pageTokens)
  }

  const tokenPageCount = new Map<string, number>()
  for (const pageTokens of pageTokensMap.values()) {
    for (const token of pageTokens) {
      tokenPageCount.set(token, (tokenPageCount.get(token) ?? 0) + 1)
    }
  }

  const sharedTokens = new Set<string>()
  for (const [token, count] of tokenPageCount.entries()) {
    if (count >= 2) {
      sharedTokens.add(token)
    }
  }
  for (const token of unoCtx.tokens) {
    sharedTokens.add(token)
  }

  const pageCss = new Map<string, string>()
  for (const [htmlFileName, pageTokens] of pageTokensMap.entries()) {
    const exclusiveTokens = new Set<string>()
    for (const token of pageTokens) {
      if (tokenPageCount.get(token) === 1 && !sharedTokens.has(token)) {
        exclusiveTokens.add(token)
      }
    }
    if (exclusiveTokens.size === 0) continue

    const res = await unoCtx.uno.generate(exclusiveTokens, {
      preflights: false,
      safelist: false,
      minify: false,
    })
    if (res.matched.size > 0 && res.css.trim().length > 0) {
      pageCss.set(htmlFileName, res.css)
    }
  }

  const sharedRes = await unoCtx.uno.generate(sharedTokens, {
    preflights: true,
    minify: false,
  })
  const hasAnyMatched = sharedRes.matched.size > 0 || pageCss.size > 0
  const sharedCss =
    hasAnyMatched && sharedRes.css.trim().length > 0
      ? shouldFormat
        ? await formatCode(sharedRes.css, 'css')
        : sharedRes.css
      : ''

  return { sharedCss, pageCss }
}

export async function generateDevUnoCss(
  unoCtx: UnoContextLike,
  pages: Iterable<CachedPageCompilation>,
  root: string,
): Promise<string> {
  const usedFiles = new Set<string>()
  const htmlPages: { fileName: string; html: string }[] = []
  const scripts: { fileName: string; code: string }[] = []
  for (const entry of pages) {
    for (const f of entry.result.usedFiles) usedFiles.add(f)
    htmlPages.push({ fileName: entry.route.htmlFileName, html: entry.result.html })
    scripts.push(...entry.result.scripts)
  }
  const sources = collectUnoSources(usedFiles, htmlPages, scripts, root)
  return generateUnoCss(unoCtx, sources, false)
}
