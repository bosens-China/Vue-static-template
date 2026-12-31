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

function normalizeSiteBase(siteBase?: string): string {
  if (!siteBase || siteBase === '/') return '/'
  const withLead = siteBase.startsWith('/') ? siteBase : `/${siteBase}`
  return withLead.endsWith('/') ? withLead : `${withLead}/`
}

function resolveDistPath(
  outDir: string,
  relHtml: string,
  rawTarget: string,
  siteBase = '/',
): string | null {
  const clean = rawTarget.split(/[?#]/)[0] ?? ''
  if (!clean) return null

  let candidate: string
  if (clean.startsWith('/')) {
    const base = normalizeSiteBase(siteBase)
    let stripped: string
    if (base === '/') {
      stripped = clean.slice(1)
    } else if (clean.startsWith(base)) {
      stripped = clean.slice(base.length)
    } else if (clean === base.slice(0, -1)) {
      stripped = ''
    } else {
      return path.join(outDir, '__missing_site_base__', clean.slice(1))
    }
    candidate = path.join(outDir, stripped)
  } else {
    candidate = path.resolve(path.dirname(path.join(outDir, relHtml)), clean)
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
    return path.join(candidate, 'index.html')
  }
  if (clean.endsWith('/')) {
    return path.join(candidate, 'index.html')
  }
  return candidate
}

export function listFilesRecursive(rootDir: string, base = ''): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(path.join(rootDir, entry.name), rel))
    } else if (entry.isFile()) {
      out.push(rel)
    }
  }
  return out.sort()
}

export function assertAllAssembledLinksValid(
  outDir: string,
  files: readonly string[],
  read: (rel: string) => string,
  siteBase = '/',
): void {
  const missing: string[] = []
  const htmlFiles = files.filter((file) => file.endsWith('.html'))
  expect(htmlFiles.length).toBeGreaterThan(0)
  const idCache = new Map<string, Set<string>>()
  const getHtmlIds = (absPath: string): Set<string> => {
    let ids = idCache.get(absPath)
    if (!ids) {
      ids = new Set<string>()
      const raw = fs.readFileSync(absPath, 'utf-8')
      for (const idMatch of raw.matchAll(/\bid="([^"]+)"/g)) {
        if (idMatch[1]) ids.add(idMatch[1])
      }
      idCache.set(absPath, ids)
    }
    return ids
  }

  for (const relHtml of htmlFiles) {
    const cleaned = stripNonVisibleBlocks(read(relHtml))
    for (const match of cleaned.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const href = (match[1] ?? '').trim()
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http://') ||
        href.startsWith('https://') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('javascript:')
      ) {
        continue
      }
      const target = resolveDistPath(outDir, relHtml, href, siteBase)
      if (!target) continue
      if (!fs.existsSync(target)) {
        missing.push(`${relHtml} -> ${href}`)
        continue
      }
      const hashIdx = href.indexOf('#')
      if (hashIdx !== -1 && target.endsWith('.html')) {
        const rawHash = href.slice(hashIdx + 1)
        const decodedHash = rawHash ? decodeURIComponent(rawHash) : ''
        if (decodedHash && !getHtmlIds(target).has(decodedHash)) {
          missing.push(`${relHtml} -> ${href} (missing #${decodedHash})`)
        }
      }
    }
  }

  expect(missing).toEqual([])
}

export function assertSiteDistAssetsAndBackticks(
  outDir: string,
  files: readonly string[],
  read: (rel: string) => string,
  siteBase = '/',
): void {
  const htmlFiles = files.filter((file) => file.endsWith('.html'))
  expect(htmlFiles.length).toBeGreaterThan(20)

  const imgFailures: string[] = []
  const backtickViolations: string[] = []

  for (const relHtml of htmlFiles) {
    const cleaned = stripNonVisibleBlocks(read(relHtml))

    for (const match of cleaned.matchAll(/<img\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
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

      const resolved = resolveDistPath(outDir, relHtml, src, siteBase)
      if (!resolved || !fs.existsSync(resolved)) {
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
      /<a\b[^>]*class=(["'])[^"']*\b(?:lu|ed|fw|hk)-toc-link\b[^"']*\1[^>]*>([\s\S]*?)<\/a>/gi,
    )) {
      const text = decodeHtmlEntities((match[2] ?? '').replace(/<[^>]+>/g, '')).trim()
      if (text.includes('`')) {
        backtickViolations.push(`${relHtml} .toc-link: ${text}`)
      }
    }
  }

  expect(imgFailures).toEqual([])
  expect(backtickViolations).toEqual([])
}

export function assertMinifiedHtmlAndHashedJs(
  htmlFiles: readonly string[],
  jsFiles: readonly string[],
  read: (rel: string) => string,
): void {
  expect(htmlFiles.length).toBeGreaterThan(0)
  for (const relHtml of htmlFiles) {
    const html = read(relHtml)
    expect(html, `${relHtml} should have zero VDOM hydration markers`).not.toContain('<!--[-->')
    expect(html, `${relHtml} should be minified without leading tag indentation`).not.toMatch(
      /\n {4}<(?:div|section|main|header|footer)\b/,
    )
  }

  expect(jsFiles.length).toBeGreaterThan(0)
  for (const relJs of jsFiles) {
    expect(relJs, `${relJs} should include a content hash`).toMatch(/-[\w-]{6,}\.js$/)
  }
}
