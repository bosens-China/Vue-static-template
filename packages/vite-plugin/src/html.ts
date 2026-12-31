import type { PageMeta } from '@vue-static-template/core'
import MagicString from 'magic-string'
import { analyzeHtmlShell, type HtmlShellAnalysis } from './dev/html-analyzer.js'

export const TRANSITIONS_CSS = `@view-transition {
  navigation: auto;
}
::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 120ms;
}
`

const SPECULATION_RULES_PAYLOAD = {
  prefetch: [{ where: { selector_matches: 'a[data-prefetch="eager"]' }, eagerness: 'eager' }],
  prerender: [
    {
      where: {
        and: [
          { href_matches: '/*' },
          ...'txt,md,json,xml,pdf,zip'
            .split(',')
            .map((ext) => ({ not: { href_matches: `/*.${ext}` } })),
          { not: { selector_matches: '[data-no-prerender], [download], [target]' } },
        ],
      },
      eagerness: 'moderate',
    },
    { where: { selector_matches: 'a[data-prerender="eager"]' }, eagerness: 'eager' },
  ],
}

export const SPECULATION_RULES_SCRIPT = `<script type="speculationrules">\n${JSON.stringify(
  SPECULATION_RULES_PAYLOAD,
  null,
  2,
)
  .split('\n')
  .map((line) => `  ${line}`)
  .join('\n')}\n</script>`

export const SPECULATION_RULES_COMPACT_SCRIPT = `<script type="speculationrules">${JSON.stringify(SPECULATION_RULES_PAYLOAD)}</script>`

const VALID_HTML_ATTR_NAME_RE = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/
const escapeHtmlText = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeHtmlAttr = (v: string) => escapeHtmlText(v).replace(/"/g, '&quot;')
const escapeHtmlUrlAttr = (v: string) => escapeHtmlAttr(v).replace(/'/g, '&#39;')
const uniqueNonEmpty = (items?: readonly string[]) =>
  items ? items.filter((item, idx, arr) => item.length > 0 && arr.indexOf(item) === idx) : []

function applyMetaEdits(
  info: HtmlShellAnalysis,
  s: MagicString,
  meta: PageMeta | undefined,
  headAdditions: string[],
  prependAdditions: string[],
): Array<{ start: number; end: number }> {
  const overwrittenAlternateSpans: Array<{ start: number; end: number }> = []
  if (!meta) return overwrittenAlternateSpans

  if (meta.lang && info.htmlTag) {
    const escapedLang = escapeHtmlAttr(meta.lang)
    if (info.htmlTag.langAttr) {
      s.overwrite(info.htmlTag.langAttr.start, info.htmlTag.langAttr.end, `lang="${escapedLang}"`)
    } else {
      s.appendLeft(info.htmlTag.attrInsertPos, ` lang="${escapedLang}"`)
    }
  }

  if (meta.title) {
    const titleTag = `<title>${escapeHtmlText(meta.title)}</title>`
    if (info.titleSpan) s.overwrite(info.titleSpan.start, info.titleSpan.end, titleTag)
    else if (info.headCloseStart !== null) headAdditions.push(`  ${titleTag}`)
    else prependAdditions.push(titleTag)
  }

  const metaOverwrites = new Map<number, string>()
  const newMetaTags = new Map<string, string>()
  const recordMeta = (attrName: 'name' | 'property', key: string, value: string): void => {
    const tag = `<meta ${attrName}="${escapeHtmlAttr(key)}" content="${escapeHtmlAttr(value)}" />`
    const lowerKey = key.toLowerCase()
    const idx = info.metaTags.findIndex(
      (m) => (attrName === 'name' ? m.nameAttr : m.propertyAttr)?.toLowerCase() === lowerKey,
    )
    if (idx !== -1) metaOverwrites.set(idx, tag)
    else newMetaTags.set(`${attrName}:${lowerKey}`, tag)
  }

  if (meta.description) recordMeta('name', 'description', meta.description)
  if (meta.meta) {
    for (const [key, value] of Object.entries(meta.meta)) {
      const attrName = key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name'
      recordMeta(attrName, key, value)
    }
  }

  for (const [idx, tag] of metaOverwrites) {
    const target = info.metaTags[idx]!
    s.overwrite(target.start, target.end, tag)
  }
  for (const tag of newMetaTags.values()) {
    if (info.headCloseStart !== null) headAdditions.push(`  ${tag}`)
    else prependAdditions.push(tag)
  }

  if (meta.canonical) {
    const canonicalTag = `<link rel="canonical" href="${escapeHtmlUrlAttr(meta.canonical)}" />`
    if (info.canonicalLinkSpan) {
      s.overwrite(info.canonicalLinkSpan.start, info.canonicalLinkSpan.end, canonicalTag)
    } else if (info.headCloseStart !== null) {
      headAdditions.push(`  ${canonicalTag}`)
    } else {
      prependAdditions.push(canonicalTag)
    }
  }

  const seenAlternateHreflangs = new Set<string>()
  const shellAlternateByLang = new Map(
    info.alternateHreflangLinks.map((item) => [item.hreflang, item]),
  )
  for (const link of meta.links ?? []) {
    const relTokens =
      typeof link.rel === 'string' ? link.rel.toLowerCase().split(/\s+/).filter(Boolean) : []
    const hreflangKey =
      relTokens.includes('alternate') && typeof link.hreflang === 'string' && link.hreflang.trim()
        ? link.hreflang.trim().toLowerCase()
        : null
    if (hreflangKey !== null) {
      if (seenAlternateHreflangs.has(hreflangKey)) continue
      seenAlternateHreflangs.add(hreflangKey)
    }

    const attrs = Object.entries(link)
      .filter(([, val]) => val !== undefined)
      .map(([k, val]) => {
        if (!VALID_HTML_ATTR_NAME_RE.test(k)) {
          throw new Error(`Invalid attribute name "${k}" in meta.links.`)
        }
        if (typeof val !== 'string') {
          throw new TypeError(`Expected string value for attribute "${k}" in meta.links.`)
        }
        return `${k}="${escapeHtmlAttr(val)}"`
      })
      .join(' ')
    if (!attrs) continue
    const linkTag = `<link ${attrs} />`
    const shellMatch = hreflangKey ? shellAlternateByLang.get(hreflangKey) : undefined
    if (shellMatch) {
      s.overwrite(shellMatch.start, shellMatch.end, linkTag)
      overwrittenAlternateSpans.push({ start: shellMatch.start, end: shellMatch.end })
      continue
    }
    if (info.headCloseStart !== null) headAdditions.push(`  ${linkTag}`)
    else prependAdditions.push(linkTag)
  }
  return overwrittenAlternateSpans
}

export function applyPageMeta(shellHtml: string, meta?: PageMeta): string {
  if (!meta) return shellHtml
  const info = analyzeHtmlShell(shellHtml)
  const s = new MagicString(shellHtml)
  const headAdditions: string[] = []
  const prependAdditions: string[] = []
  applyMetaEdits(info, s, meta, headAdditions, prependAdditions)
  if (headAdditions.length > 0 && info.headCloseStart !== null) {
    s.appendLeft(info.headCloseStart, `${headAdditions.join('\n')}\n`)
  }
  if (prependAdditions.length > 0) s.prepend(`${prependAdditions.join('\n')}\n`)
  return s.toString()
}

export interface InjectHtmlParams {
  bodyHtml: string
  styleHrefs: string[]
  modulePreloadHrefs?: string[]
  scriptSrcs: string[]
  headScripts?: string[]
  speculationRules?: boolean
  /** Emit compact single-line JSON for framework-generated speculation rules. */
  compact?: boolean
  meta?: PageMeta
  resolveHeadHref?: (assetPath: string) => string
}

function isRewritableShellHref(href: string): boolean {
  if (!href || href.startsWith('#') || href.startsWith('//')) return false
  return !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href) && (href.startsWith('./') || href.startsWith('/'))
}

export function collectShellStylesheetHrefs(html: string): string[] {
  return analyzeHtmlShell(html).stylesheetHrefs
}

export function appendBeforeBodyClose(html: string, snippet: string): string {
  const info = analyzeHtmlShell(html)
  if (info.bodyCloseStart === null) return `${html}\n${snippet}`
  const s = new MagicString(html)
  s.appendLeft(info.bodyCloseStart, `  ${snippet}\n`)
  return s.toString()
}

export function stripVueStaticScript(html: string): string {
  const { vueStaticScripts } = analyzeHtmlShell(html)
  if (vueStaticScripts.length === 0) return html
  const s = new MagicString(html)
  for (const span of vueStaticScripts) s.remove(span.start, span.end)
  return s.toString()
}

export function injectIntoHtmlShell(shellHtml: string, params: InjectHtmlParams): string {
  const info = analyzeHtmlShell(shellHtml)
  const s = new MagicString(shellHtml)
  const appDivTarget = !info.outletComment ? info.emptyAppDiv : null

  for (const span of info.vueStaticScripts) {
    if (
      appDivTarget &&
      span.start >= appDivTarget.openEnd &&
      span.start < appDivTarget.closeStart
    ) {
      if (span.end > appDivTarget.closeStart) s.remove(appDivTarget.closeStart, span.end)
      continue
    }
    if (appDivTarget && span.start < appDivTarget.openEnd && span.end > appDivTarget.openEnd) {
      s.remove(span.start, appDivTarget.openEnd)
      continue
    }
    s.remove(span.start, span.end)
  }

  const headAdditions: string[] = []
  const prependAdditions: string[] = []
  const overwrittenAlternateSpans = applyMetaEdits(
    info,
    s,
    params.meta,
    headAdditions,
    prependAdditions,
  )

  if (params.resolveHeadHref) {
    const canonicalSpan = info.canonicalLinkSpan
    for (const span of info.headLinkHrefs) {
      if (canonicalSpan && span.start >= canonicalSpan.start && span.end <= canonicalSpan.end) {
        continue
      }
      if (overwrittenAlternateSpans.some((alt) => span.start >= alt.start && span.end <= alt.end)) {
        continue
      }
      if (!isRewritableShellHref(span.value)) continue
      const cleanPath = span.value.replace(/^(?:\.\/|\/)+/, '')
      if (!cleanPath) continue
      const q = span.quote === "'" ? "'" : '"'
      s.overwrite(
        span.start,
        span.end,
        `href=${q}${escapeHtmlUrlAttr(params.resolveHeadHref(cleanPath))}${q}`,
      )
    }
  }

  for (const script of uniqueNonEmpty(params.headScripts)) {
    headAdditions.push(`  ${script}`)
  }
  for (const href of uniqueNonEmpty(params.styleHrefs)) {
    headAdditions.push(`  <link rel="stylesheet" href="${escapeHtmlUrlAttr(href)}" />`)
  }
  for (const href of uniqueNonEmpty(params.modulePreloadHrefs)) {
    headAdditions.push(`  <link rel="modulepreload" href="${escapeHtmlUrlAttr(href)}" />`)
  }
  if (params.speculationRules && !info.hasSpeculationRules) {
    if (params.compact) {
      headAdditions.push(SPECULATION_RULES_COMPACT_SCRIPT)
    } else {
      headAdditions.push(
        SPECULATION_RULES_SCRIPT.split('\n')
          .map((l) => `  ${l}`)
          .join('\n'),
      )
    }
  }

  if (headAdditions.length > 0) {
    if (info.headCloseStart !== null)
      s.appendLeft(info.headCloseStart, `${headAdditions.join('\n')}\n`)
    else prependAdditions.push(...headAdditions)
  }
  if (prependAdditions.length > 0) s.prepend(`${prependAdditions.join('\n')}\n`)

  const trimmedBody = params.bodyHtml.trim()
  if (info.outletComment) {
    s.overwrite(info.outletComment.start, info.outletComment.end, trimmedBody)
  } else if (info.emptyAppDiv) {
    if (info.emptyAppDiv.openEnd < info.emptyAppDiv.closeStart) {
      s.overwrite(info.emptyAppDiv.openEnd, info.emptyAppDiv.closeStart, `\n${trimmedBody}\n`)
    } else {
      s.appendLeft(info.emptyAppDiv.closeStart, `\n${trimmedBody}\n`)
    }
  } else if (info.bodyCloseStart !== null) {
    s.appendLeft(info.bodyCloseStart, `${trimmedBody}\n`)
  } else {
    s.append(`\n${trimmedBody}`)
  }

  const scriptTags = uniqueNonEmpty(params.scriptSrcs)
    .map((src) => `  <script type="module" src="${escapeHtmlUrlAttr(src)}"></script>`)
    .join('\n')
  if (scriptTags.length > 0) {
    if (info.bodyCloseStart !== null) s.appendLeft(info.bodyCloseStart, `${scriptTags}\n`)
    else s.append(`\n${scriptTags}`)
  }

  return s.toString()
}

export function createFallbackHtmlShell(title = 'Vue Static App'): string {
  return `<!doctype html>\n<html lang="zh-CN">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>${escapeHtmlText(title)}</title>\n  </head>\n  <body>\n  </body>\n</html>\n`
}
