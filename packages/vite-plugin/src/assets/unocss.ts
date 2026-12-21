import fs from 'node:fs'
import path from 'node:path'
import { formatCode, type FormatOption } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import type { ResolvedConfig } from 'vite'
import type { CachedPageCompilation, UnoContextLike, UnoPluginApiLike } from '../types.js'
import { isExternalPackageModulePath } from './helpers/static-assets.js'

export interface UnoSourceInput {
  id: string
  code: string
}

const RUNTIME_SCRIPT_EXT_RE = /\.[cm]?[jt]s$/i

/**
 * Strip inner text and example markup inside `<pre>` and `<code>` elements using a streaming
 * HTML parser so nested `<pre>` / `<code>` code examples never leak false utility tokens into
 * `uno.css`, while preserving utility attributes on `<pre class="...">` and `<code class="...">`.
 */
export function stripCodeBodiesForHtml(html: string): string {
  let out = ''
  let cursor = 0
  const stack: Array<'pre' | 'code'> = []
  let atEof = false
  const parser: Parser = new Parser(
    {
      onopentag(name) {
        if (name !== 'pre' && name !== 'code') return
        const end = parser.endIndex + 1
        if (stack.length === 0) {
          out += html.slice(cursor, end)
          cursor = end
        } else if (stack.length === 1 && stack[0] === 'pre' && name === 'code') {
          out += html.slice(parser.startIndex, end)
        }
        stack.push(name)
      },
      onclosetag(name, isImplied) {
        if (name !== 'pre' && name !== 'code') return
        const idx = stack.lastIndexOf(name)
        if (idx === -1) return
        const wasDirectCodeInPre =
          stack.length === 2 && stack[0] === 'pre' && stack[1] === 'code' && name === 'code'
        stack.splice(idx, 1)
        if (isImplied) {
          if (stack.length === 0) cursor = atEof ? html.length : parser.startIndex
          return
        }
        const end = parser.endIndex + 1
        if (stack.length === 0) {
          out += html.slice(parser.startIndex, end)
          cursor = end
        } else if (wasDirectCodeInPre) {
          out += html.slice(parser.startIndex, end)
        }
      },
    },
    { lowerCaseTags: true },
  )
  parser.write(html)
  atEof = true
  parser.end()
  if (stack.length === 0) {
    out += html.slice(cursor)
  }
  return out
}

function prepareSourceForUnoExtraction(source: UnoSourceInput): string {
  if (!source.id.endsWith('.html')) {
    return source.code
  }
  return stripCodeBodiesForHtml(source.code)
}

export function collectUnoSources(
  runtimeLocalFiles: Iterable<string>,
  htmlPages: { fileName: string; html: string }[],
  scripts: { fileName: string; code: string }[],
  root: string,
): UnoSourceInput[] {
  const sources: UnoSourceInput[] = []

  for (const file of runtimeLocalFiles) {
    if (!RUNTIME_SCRIPT_EXT_RE.test(file)) continue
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
    const scanCode = prepareSourceForUnoExtraction(source)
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
  const runtimeLocalFiles = new Set<string>()
  const htmlPages: { fileName: string; html: string }[] = []
  const scripts: { fileName: string; code: string }[] = []

  for (const entry of pages) {
    htmlPages.push({ fileName: entry.route.htmlFileName, html: entry.result.html })
    if (!extraScripts) {
      scripts.push(...entry.result.scripts)
      for (const mod of entry.result.localModules ?? []) {
        if (!isExternalPackageModulePath(mod.sourcePath, root)) {
          runtimeLocalFiles.add(mod.sourcePath)
        }
      }
    }
  }
  if (extraScripts) {
    for (const script of extraScripts) scripts.push(script)
  }

  const sources = collectUnoSources(runtimeLocalFiles, htmlPages, scripts, root)
  return generateUnoCss(unoCtx, sources, false)
}
