import fs from 'node:fs'
import path from 'node:path'
import { formatCode } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import type { UnoContextLike, UnoPluginApiLike } from '../types.js'

export interface UnoSourceInput {
  id: string
  code: string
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

export async function generateUnoCss(
  unoCtx: UnoContextLike,
  sources: UnoSourceInput[],
  shouldFormat: boolean,
): Promise<string> {
  await unoCtx.ready

  for (const source of sources) {
    await unoCtx.extract(source.code, source.id)
  }
  await unoCtx.flushTasks()

  const combinedCode = sources.map((source) => source.code).join('\n')
  const generated = await unoCtx.uno.generate(combinedCode, {
    preflights: true,
    minify: false,
  })

  if (generated.matched.size === 0 && unoCtx.tokens.size > 0) {
    const fromTokens = await unoCtx.uno.generate(unoCtx.tokens, {
      preflights: true,
      minify: false,
    })
    if (fromTokens.matched.size === 0 || fromTokens.css.trim().length === 0) {
      return ''
    }
    return shouldFormat ? formatCode(fromTokens.css, 'css') : fromTokens.css
  }

  if (generated.matched.size === 0 || generated.css.trim().length === 0) {
    return ''
  }

  return shouldFormat ? formatCode(generated.css, 'css') : generated.css
}
