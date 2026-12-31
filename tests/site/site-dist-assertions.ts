import fs from 'node:fs'
import path from 'node:path'
import { expect } from 'vitest'

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x60;|&#96;/gi, '`')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
}

function stripNonVisibleBlocks(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
}

export function assertSiteDistAssetsAndBackticks(
  outDir: string,
  files: readonly string[],
  read: (rel: string) => string,
): void {
  const htmlFiles = files.filter((file) => file.endsWith('.html'))
  expect(htmlFiles.length).toBeGreaterThan(20)

  const imgFailures: string[] = []
  const backtickViolations: string[] = []
  let imgCount = 0

  for (const relHtml of htmlFiles) {
    const htmlFile = path.join(outDir, relHtml)
    const cleaned = stripNonVisibleBlocks(read(relHtml))

    for (const match of cleaned.matchAll(/<img\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
      imgCount += 1
      const attrs = match[1] ?? ''
      const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
      const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim()

      if (!src) {
        imgFailures.push(`${relHtml}: <img> missing or empty src attribute`)
        continue
      }
      if (src.startsWith('data:')) {
        if (!/^data:image\/[a-z0-9.+-]+(?:;[^,]+)?,.+/i.test(src)) {
          imgFailures.push(`${relHtml}: malformed data URI in <img> (${src.slice(0, 60)})`)
        }
        continue
      }
      if (/^https?:\/\//i.test(src)) {
        continue
      }

      const cleanPath = src.split(/[?#]/)[0] ?? ''
      const resolved = cleanPath.startsWith('/')
        ? path.join(outDir, cleanPath.slice(1))
        : path.resolve(path.dirname(htmlFile), cleanPath)

      if (!fs.existsSync(resolved)) {
        imgFailures.push(`${relHtml}: missing local image asset "${src}"`)
      }
    }

    for (const match of cleaned.matchAll(/<(h[1-4]|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const tag = match[1]!.toLowerCase()
      const text = decodeHtmlEntities((match[2] ?? '').replace(/<[^>]+>/g, '')).trim()
      if (text.includes('`')) {
        backtickViolations.push(`${relHtml} <${tag}>: ${text}`)
      }
    }

    for (const match of cleaned.matchAll(
      /<a\b[^>]*class=(["'])[^"']*\b(?:lu|ed)-toc-link\b[^"']*\1[^>]*>([\s\S]*?)<\/a>/gi,
    )) {
      const text = decodeHtmlEntities((match[2] ?? '').replace(/<[^>]+>/g, '')).trim()
      if (text.includes('`')) {
        backtickViolations.push(`${relHtml} .toc-link: ${text}`)
      }
    }
  }

  expect(imgCount).toBeGreaterThanOrEqual(5)
  expect(imgFailures).toEqual([])
  expect(backtickViolations).toEqual([])
}
