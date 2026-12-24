import { Parser } from 'htmlparser2'
import MagicString from 'magic-string'
import { Marked, type Tokens } from 'marked'
import type { ContentHeading } from 'vite-plugin-vue-static'
import type { MarkdownExtensionOptions, MarkdownHtmlPolicy } from './types.js'

const DANGEROUS_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'style',
  'noscript',
  'base',
  'meta',
  'link',
  'applet',
  'frame',
  'frameset',
  'xmp',
  'noembed',
  'noframes',
  'plaintext',
  'animate',
  'set',
  'animatemotion',
  'animatetransform',
])
const MAX_FILTER_PASSES = 10
const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'poster', 'data', 'xlink:href'])
const BLOCKED_ATTRS = new Set(['srcdoc'])
const DANGEROUS_SCHEME_RE =
  /^(?:javascript|vbscript)\s*:|^data\s*:\s*(?:text\/html|image\/svg\+xml|application\/xhtml\+xml|text\/xml|application\/xml|(?:text|application)\/javascript)/i

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  colon: ':',
  tab: '\t',
  newline: '\n',
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

const HTML_ENTITY_RE =
  /&(?:#(\d+);?|#[xX]([0-9a-fA-F]+);?|(colon|tab|newline|lt|gt|amp|quot|apos|nbsp);)/gi

export function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function escapeHtmlAttr(value: string): string {
  return escapeHtmlText(value).replace(/"/g, '&quot;')
}

export function decodeHtmlEntities(html: string): string {
  return html.replace(
    HTML_ENTITY_RE,
    (match, dec: string | undefined, hex: string | undefined, named: string | undefined) => {
      if (dec !== undefined) {
        const cp = Number.parseInt(dec, 10)
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match
      }
      if (hex !== undefined) {
        const cp = Number.parseInt(hex, 16)
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match
      }
      if (named !== undefined) {
        return NAMED_ENTITIES[named.toLowerCase()] ?? match
      }
      return match
    },
  )
}

function decodeEntitiesRepeated(value: string, maxPasses = 5): string {
  let current = value
  for (let i = 0; i < maxPasses; i++) {
    const next = decodeHtmlEntities(current)
    if (next === current) break
    current = next
  }
  return current
}

export function stripTagsToPlainText(html: string): string {
  let text = ''
  const parser = new Parser({
    ontext(chunk) {
      text += chunk
    },
  })
  parser.end(html)
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim()
}

/** @internal */
export function slugifyHeading(text: string, seen: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const normalized = base || 'section'
  const count = seen.get(normalized) ?? 0
  seen.set(normalized, count + 1)
  return count === 0 ? normalized : `${normalized}-${count}`
}

function stripControlAndSpaces(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) > 0x20) out += value[i]
  }
  return out
}

export function isDangerousUrlValue(value: string): boolean {
  return DANGEROUS_SCHEME_RE.test(stripControlAndSpaces(decodeEntitiesRepeated(value)))
}

function filterHtmlOnce(html: string, stripDangerousTagsAndEvents: boolean): string {
  const s = new MagicString(html)
  let parserRef!: Parser
  const skipStack: string[] = []
  let skipStart = -1

  let pendingAttrs: Array<{
    name: string
    value: string
    start: number
    end: number
  }> = []

  const parser = new Parser(
    {
      onparserinit(instance) {
        parserRef = instance
      },
      onopentagname() {
        pendingAttrs = []
      },
      onattribute(name, value) {
        pendingAttrs.push({
          name: name.toLowerCase(),
          value,
          start: parserRef.startIndex,
          end: parserRef.endIndex,
        })
      },
      onopentag(name) {
        const lower = name.toLowerCase()
        if (stripDangerousTagsAndEvents) {
          if (skipStack.length > 0) {
            if (DANGEROUS_TAGS.has(lower)) skipStack.push(lower)
            return
          }
          if (DANGEROUS_TAGS.has(lower)) {
            skipStack.push(lower)
            skipStart = parserRef.startIndex
            return
          }
        }
        for (const attr of pendingAttrs) {
          const isEvent = stripDangerousTagsAndEvents && attr.name.startsWith('on')
          const isBlocked = stripDangerousTagsAndEvents && BLOCKED_ATTRS.has(attr.name)
          const isBadUrl = URL_ATTRS.has(attr.name) && isDangerousUrlValue(attr.value)
          if (isEvent || isBlocked || isBadUrl) {
            s.remove(attr.start, attr.end)
          }
        }
      },
      onclosetag(name, isImplied) {
        if (!stripDangerousTagsAndEvents || skipStack.length === 0) return
        const lower = name.toLowerCase()
        const idx = skipStack.lastIndexOf(lower)
        if (idx === -1) return
        skipStack.length = idx
        if (skipStack.length === 0 && skipStart !== -1) {
          const removeEnd =
            isImplied && parserRef.startIndex > skipStart
              ? parserRef.startIndex
              : Math.min(html.length, parserRef.endIndex + 1)
          s.remove(skipStart, removeEnd)
          skipStart = -1
        }
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: false, decodeEntities: false },
  )
  parser.end(html)
  if (stripDangerousTagsAndEvents && skipStack.length > 0 && skipStart !== -1) {
    s.remove(skipStart, html.length)
  }
  return s.toString()
}

export function filterHtml(html: string, stripDangerousTagsAndEvents: boolean): string {
  let current = html
  for (let pass = 0; pass < MAX_FILTER_PASSES; pass++) {
    const next = filterHtmlOnce(current, stripDangerousTagsAndEvents)
    if (next === current) return current
    current = next
  }
  const finalPass = filterHtmlOnce(current, stripDangerousTagsAndEvents)
  return finalPass === current ? current : escapeHtmlText(finalPass)
}

/** @internal */
export function sanitizeRawHtml(html: string): string {
  return filterHtml(html, true)
}

export function normalizeHtmlPolicy(
  policy: MarkdownHtmlPolicy | undefined,
): 'sanitize' | 'escape' | 'allow' {
  if (policy === false || policy === 'escape') return 'escape'
  if (policy === true || policy === 'allow') return 'allow'
  return 'sanitize'
}

/** @internal */
export async function renderMarkdownBody(
  body: string,
  options: MarkdownExtensionOptions = {},
): Promise<{ html: string; headings: ContentHeading[]; firstH1Title?: string }> {
  const gfm = options.gfm ?? true
  const headingIds = options.headingIds ?? true
  const htmlPolicy = normalizeHtmlPolicy(options.html)
  const highlightFn =
    options.highlight && typeof options.highlight === 'function' ? options.highlight : null

  const headings: ContentHeading[] = []
  const slugCounts = new Map<string, number>()
  let firstH1Title: string | undefined

  const marked = new Marked({ gfm, breaks: false })

  const codePlaceholders = new Map<string, Promise<string>>()
  let placeholderPrefix = 'VST_MD_CODE_'
  while (body.includes(placeholderPrefix)) placeholderPrefix += 'X_'
  let placeholderSeq = 0

  marked.use({
    renderer: {
      heading(token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens)
        const plain = stripTagsToPlainText(inner)
        if (token.depth === 1 && firstH1Title === undefined && plain) {
          firstH1Title = plain
        }
        const id = slugifyHeading(plain, slugCounts)
        headings.push({ depth: token.depth, text: plain, id })
        const idAttr = headingIds ? ` id="${escapeHtmlAttr(id)}"` : ''
        return `<h${token.depth}${idAttr}>${inner}</h${token.depth}>\n`
      },
      code(token: Tokens.Code) {
        const lang = (token.lang ?? '').trim().split(/\s+/)[0] ?? ''
        if (highlightFn) {
          const key = `<!--${placeholderPrefix}${++placeholderSeq}-->`
          codePlaceholders.set(key, Promise.resolve(highlightFn(token.text, lang)))
          return `${key}\n`
        }
        const classAttr = lang ? ` class="language-${escapeHtmlAttr(lang)}"` : ''
        return `<pre><code${classAttr}>${escapeHtmlText(token.text)}\n</code></pre>\n`
      },
      html(token: Tokens.HTML | Tokens.Tag) {
        if (htmlPolicy === 'escape') return escapeHtmlText(token.text)
        return token.text
      },
    },
  })

  let html = await marked.parse(body)
  if (htmlPolicy === 'sanitize') {
    html = sanitizeRawHtml(html)
  } else if (htmlPolicy === 'escape') {
    html = filterHtml(html, false)
  }
  if (codePlaceholders.size > 0) {
    for (const [key, promise] of codePlaceholders) {
      const rendered = await promise
      html = html.replace(key, () => rendered)
    }
  }
  return { html, headings, ...(firstH1Title ? { firstH1Title } : {}) }
}
