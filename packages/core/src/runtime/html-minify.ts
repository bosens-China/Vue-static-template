import { Tokenizer } from 'htmlparser2'
import { VOID_HTML_TAGS } from '../utils/html.js'

/**
 * Structural/block/metadata HTML elements whose boundaries safely allow
 * inter-tag whitespace stripping. All phrasing/inline/inline-block tags
 * (`span`, `a`, `code`, `button`, `input`, `img`, `svg`, custom elements, etc.)
 * are excluded so separating spaces between inline siblings are never lost.
 */
const BLOCK_HTML_TAGS = new Set(
  (
    'html head body meta link base title style script noscript template ' +
    'header footer main nav section article aside div p ' +
    'h1 h2 h3 h4 h5 h6 hgroup address search menu ' +
    'ul ol li dl dt dd ' +
    'table thead tbody tfoot tr th td caption colgroup col ' +
    'form fieldset legend details summary dialog ' +
    'figure figcaption blockquote hr pre'
  ).split(' '),
)

const BLOCK_RAW_TAGS = new Set(['pre', 'script', 'style'])
const INLINE_RAW_TAGS = new Set(['code', 'textarea', 'text', 'tspan'])

type InlineSegment = { kind: 'tag'; raw: string } | { kind: 'text'; raw: string }

function serializeInlineSegments(segments: readonly InlineSegment[]): string {
  if (segments.length === 0) return ''
  let out = ''
  let prevEndedWithSpace = true
  for (const seg of segments) {
    if (seg.kind === 'tag') {
      out += seg.raw
      prevEndedWithSpace = false
    } else {
      let normalized = seg.raw.replace(/\s+/g, ' ')
      if (prevEndedWithSpace && normalized.startsWith(' ')) normalized = normalized.slice(1)
      if (normalized) {
        out += normalized
        prevEndedWithSpace = normalized.endsWith(' ')
      }
    }
  }
  return prevEndedWithSpace && out.endsWith(' ') ? out.slice(0, -1) : out
}

/**
 * Collapse unquoted inter-attribute whitespace/newlines inside an opening tag
 * without ever modifying quoted attribute values or unquoted URLs before `/>`.
 */
function compactOpenTag(rawTag: string): string {
  if (rawTag.length < 4 || !/[\r\n\t]| {2,}| \/?>/.test(rawTag)) return rawTag
  let out = ''
  let quote = 0
  let inSpace = false
  for (let i = 0; i < rawTag.length; i++) {
    const ch = rawTag.charCodeAt(i)
    if (quote !== 0) {
      out += rawTag[i]!
      if (ch === quote) quote = 0
      continue
    }
    if (ch === 34 || ch === 39) {
      if (inSpace) {
        out += ' '
        inSpace = false
      }
      quote = ch
      out += rawTag[i]!
      continue
    }
    if (ch === 32 || ch === 9 || ch === 10 || ch === 13 || ch === 12) {
      if (out.length > 1) inSpace = true
      continue
    }
    if (inSpace) {
      // Strip trailing whitespace directly before `>`, but keep space before `/>`
      // unless preceded by a quote (so unquoted `src=foo.png />` is never corrupted).
      if (ch === 62) {
        inSpace = false
      } else if (ch === 47 && rawTag.charCodeAt(i + 1) === 62) {
        const last = out.charCodeAt(out.length - 1)
        if (last !== 34 && last !== 39) out += ' '
        inSpace = false
      } else {
        out += ' '
        inSpace = false
      }
    }
    out += rawTag[i]!
  }
  return out
}

function sliceCommentToken(code: string, start: number, endIndex: number, offset: number): string {
  const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
  if (start >= 4 && code.startsWith('<!--', start - 4)) return code.slice(start - 4, end)
  if (start >= 2 && code.startsWith('<!', start - 2)) return code.slice(start - 2, end)
  if (start >= 1 && code[start - 1] === '<') return code.slice(start - 1, end)
  return `<!--${code.slice(start, endIndex - offset)}-->`
}

function shouldKeepComment(token: string): boolean {
  return /^<!--!|^<!--\[if\b|^<!\[endif\]-->$/i.test(token.trim())
}

const DISPLAY_CONTENTS_DIV_RE =
  /\bstyle\s*=\s*(?:"[^"]*\bdisplay\s*:\s*contents\b[^"]*"|'[^']*\bdisplay\s*:\s*contents\b[^']*')/i

/**
 * Dependency-free (via existing `htmlparser2` Tokenizer) safe HTML whitespace minifier.
 * Strictly preserves `<pre>`, `<code>`, `<textarea>`, `<script>`, `<style>`, SVG `<text>`/`<tspan>`,
 * attribute values, inline spacing between phrasing elements, and bang/conditional comments.
 */
export function minifyHtmlLight(code: string): string {
  const trimmed = code.trim()
  if (!trimmed) return ''

  const chunks: string[] = []
  let inlineSegments: InlineSegment[] = []
  const divIsDisplayContents: boolean[] = []
  let pendingOpen: { start: number; tag: string } | null = null
  let rawBlock: { tag: string; start: number; depth: number; inline: boolean } | null = null

  const flushInline = (): void => {
    const rendered = serializeInlineSegments(inlineSegments)
    inlineSegments = []
    if (rendered) chunks.push(rendered)
  }

  const finishOpenTag = (endIndex: number, explicitSelfClosing: boolean): void => {
    if (!pendingOpen) return
    const { start, tag } = pendingOpen
    pendingOpen = null
    const isSelfClosing = explicitSelfClosing || VOID_HTML_TAGS.has(tag)

    if (rawBlock) {
      if (tag === rawBlock.tag && !isSelfClosing) rawBlock.depth++
      return
    }
    if (BLOCK_RAW_TAGS.has(tag) && !isSelfClosing) {
      flushInline()
      rawBlock = { tag, start, depth: 1, inline: false }
      return
    }
    if (INLINE_RAW_TAGS.has(tag) && !isSelfClosing) {
      rawBlock = { tag, start, depth: 1, inline: true }
      return
    }

    const token = compactOpenTag(trimmed.slice(start, endIndex + 1))
    if (tag === 'div' && !isSelfClosing) {
      const isContents = DISPLAY_CONTENTS_DIV_RE.test(token)
      divIsDisplayContents.push(isContents)
      if (isContents) {
        inlineSegments.push({ kind: 'tag', raw: token })
        return
      }
    }
    if (BLOCK_HTML_TAGS.has(tag)) {
      flushInline()
      chunks.push(token)
    } else {
      inlineSegments.push({ kind: 'tag', raw: token })
    }
  }

  const tokenizer = new Tokenizer(
    { decodeEntities: false, recognizeSelfClosing: true },
    {
      onopentagname(start, endIndex) {
        pendingOpen = {
          start: Math.max(0, start - 1),
          tag: trimmed.slice(start, endIndex).toLowerCase(),
        }
      },
      onopentagend(endIndex) {
        finishOpenTag(endIndex, false)
      },
      onselfclosingtag(endIndex) {
        finishOpenTag(endIndex, true)
      },
      onclosetag(start, endIndex) {
        const tag = trimmed.slice(start, endIndex).toLowerCase()
        const closeGt = trimmed.indexOf('>', endIndex)
        const closeEnd = closeGt === -1 ? trimmed.length : closeGt + 1

        if (rawBlock) {
          if (tag === rawBlock.tag) {
            rawBlock.depth--
            if (rawBlock.depth === 0) {
              const rawSlice = trimmed.slice(rawBlock.start, closeEnd)
              if (rawBlock.inline) {
                inlineSegments.push({ kind: 'tag', raw: rawSlice })
              } else {
                chunks.push(rawSlice)
              }
              rawBlock = null
            }
          }
          return
        }

        const closeToken = `</${trimmed.slice(start, endIndex)}>`
        if (tag === 'div' && divIsDisplayContents.pop()) {
          inlineSegments.push({ kind: 'tag', raw: closeToken })
          return
        }
        if (BLOCK_HTML_TAGS.has(tag)) {
          flushInline()
          chunks.push(closeToken)
        } else {
          inlineSegments.push({ kind: 'tag', raw: closeToken })
        }
      },
      ontext(start, endIndex) {
        if (!rawBlock && endIndex > start) {
          inlineSegments.push({ kind: 'text', raw: trimmed.slice(start, endIndex) })
        }
      },
      oncomment(start, endIndex, offset) {
        if (rawBlock) return
        const token = sliceCommentToken(trimmed, start, endIndex, offset)
        if (!shouldKeepComment(token)) return
        const hasInlineContent = inlineSegments.some(
          (s) => s.kind === 'tag' || s.raw.trim().length > 0,
        )
        if (hasInlineContent) {
          inlineSegments.push({ kind: 'tag', raw: token })
        } else {
          inlineSegments = []
          chunks.push(token)
        }
      },
      ondeclaration(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < trimmed.length && trimmed[endIndex] === '>' ? endIndex + 1 : endIndex
        chunks.push(trimmed.slice(Math.max(0, start - 2), end).trim())
      },
      oncdata(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < trimmed.length && trimmed[endIndex] === '>' ? endIndex + 1 : endIndex
        chunks.push(trimmed.slice(Math.max(0, start - 9), end))
      },
      onprocessinginstruction(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < trimmed.length && trimmed[endIndex] === '>' ? endIndex + 1 : endIndex
        chunks.push(trimmed.slice(Math.max(0, start - 1), end).trim())
      },
      onattribname() {},
      onattribdata() {},
      onattribentity() {},
      onattribend() {},
      ontextentity() {},
      onend() {
        if (rawBlock) {
          const rawTail = trimmed.slice(rawBlock.start)
          if (rawBlock.inline) inlineSegments.push({ kind: 'tag', raw: rawTail })
          else chunks.push(rawTail)
          rawBlock = null
          pendingOpen = null
        } else if (pendingOpen) {
          inlineSegments.push({ kind: 'tag', raw: trimmed.slice(pendingOpen.start) })
          pendingOpen = null
        }
        flushInline()
      },
    },
  )

  tokenizer.write(trimmed)
  tokenizer.end()
  return chunks.join('')
}
