import MagicString from 'magic-string'
import type { PageMeta } from '@vue-static-template/core'
import type {
  HtmlInjectionItem,
  HtmlShellInjectOptions,
  HtmlSlotInjection,
  HtmlTagDescriptor,
} from './types.js'
import {
  escapeAttr,
  rebuildOpenTagWithAttrs,
  scanHtmlShell,
  type AttrRecord,
  type ScannedElementTag,
} from './utils/html-scan.js'

const VOID_HTML_TAGS = new Set(
  'area base br col embed hr img input link meta param source track wbr'.split(' '),
)

interface NormalizedSlot {
  attrs?: AttrRecord
  prepend: string[]
  append: string[]
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeStyleContent(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style')
}

function escapeScriptContent(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script')
}

const VALID_HTML_ATTR_NAME_RE = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/

function serializeAttrs(attrs?: AttrRecord): string {
  if (!attrs) return ''
  const parts: string[] = []
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue
    if (!VALID_HTML_ATTR_NAME_RE.test(name)) {
      throw new Error(`Invalid HTML attribute name "${name}".`)
    }
    if (value === true) {
      parts.push(name)
      continue
    }
    if (typeof value !== 'string') {
      throw new TypeError(`Expected string or boolean value for HTML attribute "${name}".`)
    }
    parts.push(`${name}="${escapeAttr(value)}"`)
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : ''
}

function renderTagDescriptor(desc: HtmlTagDescriptor): string {
  const tag = desc.tag.trim()
  const lower = tag.toLowerCase()
  const attrsStr = serializeAttrs(desc.attrs)
  if (VOID_HTML_TAGS.has(lower)) return `<${tag}${attrsStr} />`
  let children = desc.children ?? ''
  if (lower === 'style') children = escapeStyleContent(children)
  else if (lower === 'script') children = escapeScriptContent(children)
  return `<${tag}${attrsStr}>${children}</${tag}>`
}

function isScriptSrcString(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || /[\s;({]/.test(trimmed)) return false
  return (
    /^https?:\/\//i.test(trimmed) ||
    /^\/\/[^\s/]+/.test(trimmed) ||
    /^\.{0,2}\//.test(trimmed) ||
    /\.(?:m|c)?js(?:[?#].*)?$/i.test(trimmed)
  )
}

function normalizeSlot(slot?: HtmlSlotInjection | HtmlInjectionItem[]): NormalizedSlot {
  const prepend: string[] = []
  const append: string[] = []
  if (!slot) return { prepend, append }

  const pushItem = (item: HtmlInjectionItem): void => {
    if (typeof item === 'string') {
      const trimmed = item.trim()
      if (trimmed) append.push(trimmed)
      return
    }
    const rendered = renderTagDescriptor(item)
    ;(item.position === 'prepend' ? prepend : append).push(rendered)
  }

  if (Array.isArray(slot)) {
    for (const item of slot) pushItem(item)
    return { prepend, append }
  }

  for (const meta of slot.metas ?? []) append.push(`<meta${serializeAttrs(meta)} />`)
  for (const link of slot.links ?? []) append.push(`<link${serializeAttrs(link)} />`)
  for (const style of slot.styles ?? []) {
    append.push(
      typeof style === 'string'
        ? `<style>\n${escapeStyleContent(style)}\n</style>`
        : `<style${serializeAttrs(style.attrs)}>\n${escapeStyleContent(style.content)}\n</style>`,
    )
  }
  for (const script of slot.scripts ?? []) {
    if (typeof script === 'string') {
      append.push(
        isScriptSrcString(script)
          ? `<script src="${escapeAttr(script.trim())}"></script>`
          : `<script>\n${escapeScriptContent(script)}\n</script>`,
      )
    } else {
      const mergedAttrs: AttrRecord = {
        ...script.attrs,
        ...(script.type !== undefined ? { type: script.type } : {}),
        ...(script.src !== undefined ? { src: script.src } : {}),
        ...(script.defer !== undefined ? { defer: script.defer } : {}),
        ...(script.async !== undefined ? { async: script.async } : {}),
      }
      append.push(
        script.content !== undefined
          ? `<script${serializeAttrs(mergedAttrs)}>\n${escapeScriptContent(script.content)}\n</script>`
          : `<script${serializeAttrs(mergedAttrs)}></script>`,
      )
    }
  }
  for (const tag of slot.tags ?? []) pushItem(tag)
  return { attrs: slot.attrs, prepend, append }
}

function collectMetaEntries(
  meta?: PageMeta,
): Array<{ attrName: 'name' | 'property'; key: string; value: string }> {
  const entries: Array<{ attrName: 'name' | 'property'; key: string; value: string }> = []
  if (meta?.description) {
    entries.push({ attrName: 'name', key: 'description', value: meta.description })
  }
  for (const [key, value] of Object.entries(meta?.meta ?? {})) {
    const attrName = key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name'
    entries.push({ attrName, key, value })
  }
  return entries
}

function findMatchingMetaTag(
  metaTags: readonly ScannedElementTag[],
  attrName: 'name' | 'property',
  key: string,
): ScannedElementTag | undefined {
  const escapedKey = escapeAttr(key)
  return metaTags.find((metaTag) =>
    metaTag.attrs.some(
      (attr) =>
        attr.lowerName === attrName &&
        typeof attr.value === 'string' &&
        (attr.value === key || attr.value === escapedKey),
    ),
  )
}

function dedupeNonEmpty(items?: string[]): string[] {
  if (!items) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    if (item && !seen.has(item)) {
      seen.add(item)
      out.push(item)
    }
  }
  return out
}

function applySlotInsertions(
  s: MagicString,
  tag: ScannedElementTag | null,
  afterOpenLines: string[],
  beforeCloseLines: string[],
  fallbackPrefix: string[],
  fallbackSuffix: string[],
): void {
  const hasOpen = tag !== null
  const hasClose = tag?.closeStart !== undefined
  if (hasOpen && hasClose && tag.openEnd === tag.closeStart) {
    const combined: string[] = []
    if (afterOpenLines.length > 0) combined.push(`\n${afterOpenLines.join('\n')}`)
    if (beforeCloseLines.length > 0) combined.push(`${beforeCloseLines.join('\n')}\n`)
    if (combined.length > 0) s.appendLeft(tag.openEnd, combined.join('\n'))
    return
  }
  if (afterOpenLines.length > 0) {
    if (hasOpen) s.appendLeft(tag.openEnd, `\n${afterOpenLines.join('\n')}`)
    else fallbackPrefix.push(...afterOpenLines)
  }
  if (beforeCloseLines.length > 0) {
    if (hasClose) s.appendLeft(tag.closeStart!, `${beforeCloseLines.join('\n')}\n`)
    else fallbackSuffix.push(...beforeCloseLines)
  }
}

export function createDefaultHtmlShell(): string {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '  </head>',
    '  <body>',
    '  </body>',
    '</html>',
    '',
  ].join('\n')
}

export function injectHtmlShell(shellHtml: string, params: HtmlShellInjectOptions): string {
  const scanned = scanHtmlShell(shellHtml)
  const s = new MagicString(shellHtml)
  const headSlot = normalizeSlot(params.head)
  const bodySlot = normalizeSlot(params.body)

  const effectiveLang = params.meta?.lang ?? params.lang
  if (scanned.htmlTag && (effectiveLang !== undefined || params.htmlAttrs)) {
    const layers: Array<AttrRecord | undefined> = []
    if (effectiveLang !== undefined) layers.push({ lang: effectiveLang })
    if (params.htmlAttrs) layers.push(params.htmlAttrs)
    s.overwrite(
      scanned.htmlTag.openStart,
      scanned.htmlTag.openEnd,
      rebuildOpenTagWithAttrs(scanned.htmlTag, layers),
    )
  }
  if (scanned.headTag && headSlot.attrs && Object.keys(headSlot.attrs).length > 0) {
    s.overwrite(
      scanned.headTag.openStart,
      scanned.headTag.openEnd,
      rebuildOpenTagWithAttrs(scanned.headTag, [headSlot.attrs]),
    )
  }
  if (scanned.bodyTag && bodySlot.attrs && Object.keys(bodySlot.attrs).length > 0) {
    s.overwrite(
      scanned.bodyTag.openStart,
      scanned.bodyTag.openEnd,
      rebuildOpenTagWithAttrs(scanned.bodyTag, [bodySlot.attrs]),
    )
  }

  const documentPrefix: string[] = []
  const documentSuffix: string[] = []
  const beforeHeadClose: string[] = []

  const finalTitle = params.meta?.title ?? params.title
  if (finalTitle !== undefined) {
    const titleTag = `<title>${escapeText(finalTitle)}</title>`
    if (scanned.titleTag) s.overwrite(scanned.titleTag.start, scanned.titleTag.end, titleTag)
    else if (scanned.headTag?.closeStart !== undefined) beforeHeadClose.push(`  ${titleTag}`)
    else documentPrefix.push(titleTag)
  }

  const metaOverwrites = new Map<ScannedElementTag, string>()
  const newMetaTags = new Map<string, string>()
  for (const entry of collectMetaEntries(params.meta)) {
    const rendered = `<meta ${entry.attrName}="${escapeAttr(entry.key)}" content="${escapeAttr(entry.value)}" />`
    const existing = findMatchingMetaTag(scanned.metaTags, entry.attrName, entry.key)
    if (existing) metaOverwrites.set(existing, rendered)
    else newMetaTags.set(`${entry.attrName}\0${entry.key}`, rendered)
  }
  for (const [metaTag, rendered] of metaOverwrites) {
    s.overwrite(metaTag.openStart, metaTag.openEnd, rendered)
  }
  for (const rendered of newMetaTags.values()) {
    if (scanned.headTag?.closeStart !== undefined) beforeHeadClose.push(`  ${rendered}`)
    else documentPrefix.push(rendered)
  }

  if (params.meta?.canonical) {
    const canonicalTag = `<link rel="canonical" href="${escapeAttr(params.meta.canonical)}" />`
    if (scanned.canonicalLinkTag) {
      s.overwrite(
        scanned.canonicalLinkTag.openStart,
        scanned.canonicalLinkTag.openEnd,
        canonicalTag,
      )
    } else if (scanned.headTag?.closeStart !== undefined) {
      beforeHeadClose.push(`  ${canonicalTag}`)
    } else {
      documentPrefix.push(canonicalTag)
    }
  }

  for (const link of params.meta?.links ?? []) {
    const attrs = serializeAttrs(link)
    if (!attrs) continue
    const linkTag = `<link${attrs} />`
    if (scanned.headTag?.closeStart !== undefined) beforeHeadClose.push(`  ${linkTag}`)
    else documentPrefix.push(linkTag)
  }

  for (const href of dedupeNonEmpty(params.styleHrefs)) {
    beforeHeadClose.push(`<link rel="stylesheet" href="${escapeAttr(href)}" />`)
  }
  for (const css of params.inlineStyles ?? []) {
    if (css.trim()) beforeHeadClose.push(`<style>\n${escapeStyleContent(css)}\n</style>`)
  }
  for (const href of dedupeNonEmpty(params.modulePreloadHrefs)) {
    beforeHeadClose.push(`<link rel="modulepreload" href="${escapeAttr(href)}" />`)
  }
  beforeHeadClose.push(...headSlot.append)

  const trimmedBody = params.bodyHtml.trim()
  const beforeBodyClose: string[] = []
  let replacedAppDivInner: { start: number; end: number } | null = null

  if (scanned.outletComment) {
    s.overwrite(scanned.outletComment.start, scanned.outletComment.end, trimmedBody)
  } else if (scanned.emptyAppDiv) {
    const { openEnd, closeStart } = scanned.emptyAppDiv
    replacedAppDivInner = { start: openEnd, end: closeStart }
    const inner = `\n${trimmedBody}\n`
    if (openEnd === closeStart) s.appendLeft(openEnd, inner)
    else s.overwrite(openEnd, closeStart, inner)
  } else if (scanned.bodyTag?.closeStart !== undefined) {
    beforeBodyClose.push(trimmedBody)
  } else {
    documentSuffix.push(trimmedBody)
  }

  for (const span of scanned.vueStaticScripts) {
    if (
      replacedAppDivInner &&
      span.start >= replacedAppDivInner.start &&
      span.end <= replacedAppDivInner.end
    ) {
      continue
    }
    const clampedEnd =
      replacedAppDivInner &&
      span.start >= replacedAppDivInner.start &&
      span.start < replacedAppDivInner.end
        ? replacedAppDivInner.end
        : span.end
    if (span.start < clampedEnd) s.remove(span.start, clampedEnd)
  }

  for (const src of dedupeNonEmpty(params.scriptSrcs)) {
    beforeBodyClose.push(`<script type="module" src="${escapeAttr(src)}"></script>`)
  }
  beforeBodyClose.push(...bodySlot.append)

  applySlotInsertions(
    s,
    scanned.headTag,
    headSlot.prepend,
    beforeHeadClose,
    documentPrefix,
    documentSuffix,
  )
  applySlotInsertions(
    s,
    scanned.bodyTag,
    bodySlot.prepend,
    beforeBodyClose,
    documentPrefix,
    documentSuffix,
  )

  if (documentPrefix.length > 0) s.prepend(`${documentPrefix.join('\n')}\n`)
  if (documentSuffix.length > 0) s.append(`\n${documentSuffix.join('\n')}`)
  return s.toString()
}
