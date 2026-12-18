import type { PageMeta } from '@vue-static-template/core'
import type {
  HtmlInjectionItem,
  HtmlShellInjectOptions,
  HtmlSlotInjection,
  HtmlTagDescriptor,
} from './types.js'
import {
  escapeAttr,
  findOpeningTag,
  mergeTagAttrs,
  scanTagAttributes,
  type AttrRecord,
} from './utils/html-scan.js'

const VUE_STATIC_SCRIPT_RE =
  /<script\b(?=[^>]*\btype\s*=\s*["']vue-static["'])[^>]*>[\s\S]*?<\/script>\s*/gi
const OUTLET_COMMENT_RE = /<!--\s*(?:vue-static-outlet|app-html)\s*-->/i
const EMPTY_APP_DIV_RE = /<div\b[^>]*\bid\s*=\s*["']app["'][^>]*>\s*<\/div>/i
const TITLE_TAG_RE = /<title\b[^>]*>[\s\S]*?<\/title>/i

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

function serializeAttrs(attrs?: AttrRecord): string {
  if (!attrs) return ''
  const parts: string[] = []
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue
    if (value === true) {
      parts.push(name)
    } else {
      parts.push(`${name}="${escapeAttr(value)}"`)
    }
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : ''
}

function renderTagDescriptor(desc: HtmlTagDescriptor): string {
  const tag = desc.tag.trim()
  const lower = tag.toLowerCase()
  const attrsStr = serializeAttrs(desc.attrs)
  if (VOID_HTML_TAGS.has(lower)) {
    return `<${tag}${attrsStr} />`
  }
  let children = desc.children ?? ''
  if (lower === 'style') {
    children = escapeStyleContent(children)
  } else if (lower === 'script') {
    children = escapeScriptContent(children)
  }
  return `<${tag}${attrsStr}>${children}</${tag}>`
}

function isScriptSrcString(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || /[\s;({]/.test(trimmed)) {
    return false
  }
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
  if (!slot) {
    return { prepend, append }
  }

  const pushItem = (item: HtmlInjectionItem): void => {
    if (typeof item === 'string') {
      const trimmed = item.trim()
      if (trimmed) append.push(trimmed)
      return
    }
    const rendered = renderTagDescriptor(item)
    if (item.position === 'prepend') {
      prepend.push(rendered)
    } else {
      append.push(rendered)
    }
  }

  if (Array.isArray(slot)) {
    for (const item of slot) pushItem(item)
    return { prepend, append }
  }

  for (const meta of slot.metas ?? []) {
    append.push(`<meta${serializeAttrs(meta)} />`)
  }
  for (const link of slot.links ?? []) {
    append.push(`<link${serializeAttrs(link)} />`)
  }
  for (const style of slot.styles ?? []) {
    if (typeof style === 'string') {
      append.push(`<style>\n${escapeStyleContent(style)}\n</style>`)
    } else {
      append.push(
        `<style${serializeAttrs(style.attrs)}>\n${escapeStyleContent(style.content)}\n</style>`,
      )
    }
  }
  for (const script of slot.scripts ?? []) {
    if (typeof script === 'string') {
      if (isScriptSrcString(script)) {
        append.push(`<script src="${escapeAttr(script.trim())}"></script>`)
      } else {
        append.push(`<script>\n${escapeScriptContent(script)}\n</script>`)
      }
    } else {
      const mergedAttrs: AttrRecord = {
        ...script.attrs,
        ...(script.type !== undefined ? { type: script.type } : {}),
        ...(script.src !== undefined ? { src: script.src } : {}),
        ...(script.defer !== undefined ? { defer: script.defer } : {}),
        ...(script.async !== undefined ? { async: script.async } : {}),
      }
      if (script.content !== undefined) {
        append.push(
          `<script${serializeAttrs(mergedAttrs)}>\n${escapeScriptContent(script.content)}\n</script>`,
        )
      } else {
        append.push(`<script${serializeAttrs(mergedAttrs)}></script>`)
      }
    }
  }
  for (const tag of slot.tags ?? []) {
    pushItem(tag)
  }

  return { attrs: slot.attrs, prepend, append }
}

function upsertMetaTag(
  html: string,
  attrName: 'name' | 'property',
  key: string,
  value: string,
): string {
  const tag = `<meta ${attrName}="${escapeAttr(key)}" content="${escapeAttr(value)}" />`
  const escapedKey = escapeAttr(key)
  let cursor = 0
  while (cursor < html.length) {
    const metaTag = findOpeningTag(html, 'meta', cursor)
    if (!metaTag) break
    const { attrs } = scanTagAttributes(metaTag.rawAttrs)
    const matched = attrs.some(
      (attr) =>
        attr.rawName.toLowerCase() === attrName &&
        typeof attr.value === 'string' &&
        (attr.value === key || attr.value === escapedKey),
    )
    if (matched) {
      return `${html.slice(0, metaTag.start)}${tag}${html.slice(metaTag.end)}`
    }
    cursor = metaTag.end
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, () => `  ${tag}\n</head>`)
  }
  return `${tag}\n${html}`
}

function applyMeta(html: string, meta?: PageMeta, fallbackTitle?: string): string {
  let out = html
  const finalTitle = meta?.title ?? fallbackTitle
  if (finalTitle !== undefined) {
    const titleTag = `<title>${escapeText(finalTitle)}</title>`
    if (TITLE_TAG_RE.test(out)) {
      out = out.replace(TITLE_TAG_RE, () => titleTag)
    } else if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, () => `  ${titleTag}\n</head>`)
    } else {
      out = `${titleTag}\n${out}`
    }
  }
  if (meta?.description) {
    out = upsertMetaTag(out, 'name', 'description', meta.description)
  }
  if (meta?.meta) {
    for (const [key, value] of Object.entries(meta.meta)) {
      const attrName = key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name'
      out = upsertMetaTag(out, attrName, key, value)
    }
  }
  return out
}

function insertAfterOpenTag(html: string, tagName: string, lines: string[]): string {
  if (lines.length === 0) return html
  const block = lines.join('\n')
  const tag = findOpeningTag(html, tagName)
  if (tag) {
    return `${html.slice(0, tag.end)}\n${block}${html.slice(tag.end)}`
  }
  return `${block}\n${html}`
}

function insertBeforeCloseTag(html: string, tagName: string, lines: string[]): string {
  if (lines.length === 0) return html
  const block = lines.join('\n')
  const closeRe = new RegExp(`<\\/${tagName}>`, 'i')
  if (closeRe.test(html)) {
    return html.replace(closeRe, (match) => `${block}\n${match}`)
  }
  return `${html}\n${block}`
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
  let html = shellHtml.replace(VUE_STATIC_SCRIPT_RE, '')

  const effectiveLang = params.meta?.lang ?? params.lang
  if (effectiveLang !== undefined) {
    html = mergeTagAttrs(html, 'html', { lang: effectiveLang })
  }
  if (params.htmlAttrs) {
    html = mergeTagAttrs(html, 'html', params.htmlAttrs)
  }

  html = applyMeta(html, params.meta, params.title)

  const headSlot = normalizeSlot(params.head)
  const bodySlot = normalizeSlot(params.body)

  if (headSlot.attrs) {
    html = mergeTagAttrs(html, 'head', headSlot.attrs)
  }
  if (bodySlot.attrs) {
    html = mergeTagAttrs(html, 'body', bodySlot.attrs)
  }

  html = insertAfterOpenTag(html, 'head', headSlot.prepend)

  const headAppendLines: string[] = []
  for (const href of dedupeNonEmpty(params.styleHrefs)) {
    headAppendLines.push(`<link rel="stylesheet" href="${escapeAttr(href)}" />`)
  }
  for (const css of params.inlineStyles ?? []) {
    if (css.trim()) {
      headAppendLines.push(`<style>\n${escapeStyleContent(css)}\n</style>`)
    }
  }
  for (const href of dedupeNonEmpty(params.modulePreloadHrefs)) {
    headAppendLines.push(`<link rel="modulepreload" href="${escapeAttr(href)}" />`)
  }
  headAppendLines.push(...headSlot.append)
  html = insertBeforeCloseTag(html, 'head', headAppendLines)

  const trimmedBody = params.bodyHtml.trim()
  if (OUTLET_COMMENT_RE.test(html)) {
    html = html.replace(OUTLET_COMMENT_RE, () => trimmedBody)
  } else if (EMPTY_APP_DIV_RE.test(html)) {
    html = html.replace(EMPTY_APP_DIV_RE, (match) =>
      match.replace(/<\/div>$/i, () => `\n${trimmedBody}\n</div>`),
    )
  } else if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, () => `${trimmedBody}\n</body>`)
  } else {
    html = `${html}\n${trimmedBody}`
  }

  html = insertAfterOpenTag(html, 'body', bodySlot.prepend)

  const bodyAppendLines: string[] = []
  for (const src of dedupeNonEmpty(params.scriptSrcs)) {
    bodyAppendLines.push(`<script type="module" src="${escapeAttr(src)}"></script>`)
  }
  bodyAppendLines.push(...bodySlot.append)
  html = insertBeforeCloseTag(html, 'body', bodyAppendLines)

  return html
}
