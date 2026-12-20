import { Tokenizer } from 'htmlparser2'
import postcss, { type ChildNode } from 'postcss'
import { VOID_HTML_TAGS } from '../utils/html.js'
import type { FormatParser } from './adapter.js'

const INLINE_HTML_TAGS = new Set(
  'a abbr b bdi bdo br cite code data dfn em i img kbd label mark q s samp small span strong sub sup time u var wbr'.split(
    ' ',
  ),
)

const RAW_HTML_TAGS = new Set(['pre', 'textarea', 'script', 'style'])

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

function sliceCommentToken(code: string, start: number, endIndex: number, offset: number): string {
  const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
  if (start >= 4 && code.startsWith('<!--', start - 4)) return code.slice(start - 4, end).trim()
  if (start >= 2 && code.startsWith('<!', start - 2)) return code.slice(start - 2, end).trim()
  if (start >= 1 && code[start - 1] === '<') return code.slice(start - 1, end).trim()
  return `<!--${code.slice(start, endIndex - offset)}-->`
}

function formatHtmlLight(code: string): string {
  const lines: string[] = []
  let depth = 0
  let inlineSegments: InlineSegment[] = []
  let lastLineOpenTag: string | null = null
  let pendingOpen: { start: number; tag: string } | null = null
  let rawBlock: { tag: string; start: number; depth: number } | null = null

  const pushLine = (line: string, openTag: string | null = null): void => {
    lines.push(line)
    lastLineOpenTag = openTag
  }

  const takeInlineText = (): string => {
    const rendered = serializeInlineSegments(inlineSegments)
    inlineSegments = []
    return rendered
  }

  const flushInline = (): void => {
    const rendered = takeInlineText()
    if (rendered) pushLine(`${'  '.repeat(depth)}${rendered}`)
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
    if (RAW_HTML_TAGS.has(tag) && !isSelfClosing) {
      flushInline()
      rawBlock = { tag, start, depth: 1 }
      return
    }

    const token = code.slice(start, endIndex + 1)
    if (INLINE_HTML_TAGS.has(tag)) {
      inlineSegments.push({ kind: 'tag', raw: token })
      return
    }

    flushInline()
    pushLine(`${'  '.repeat(depth)}${token}`, isSelfClosing ? null : tag)
    if (!isSelfClosing) depth++
  }

  const tokenizer = new Tokenizer(
    { decodeEntities: false, recognizeSelfClosing: true },
    {
      onopentagname(start, endIndex) {
        pendingOpen = {
          start: Math.max(0, start - 1),
          tag: code.slice(start, endIndex).toLowerCase(),
        }
      },
      onopentagend(endIndex) {
        finishOpenTag(endIndex, false)
      },
      onselfclosingtag(endIndex) {
        finishOpenTag(endIndex, true)
      },
      onclosetag(start, endIndex) {
        const tag = code.slice(start, endIndex).toLowerCase()
        const closeGt = code.indexOf('>', endIndex)
        const closeEnd = closeGt === -1 ? code.length : closeGt + 1

        if (rawBlock) {
          if (tag === rawBlock.tag) {
            rawBlock.depth--
            if (rawBlock.depth === 0) {
              pushLine(`${'  '.repeat(depth)}${code.slice(rawBlock.start, closeEnd).trim()}`)
              rawBlock = null
            }
          }
          return
        }

        const closeToken = code.slice(Math.max(0, start - 2), closeEnd)
        if (INLINE_HTML_TAGS.has(tag)) {
          inlineSegments.push({ kind: 'tag', raw: closeToken })
          return
        }

        const inlineText = takeInlineText()
        depth = Math.max(0, depth - 1)
        const prevLine = lines[lines.length - 1]
        const indent = '  '.repeat(depth)
        if (
          lastLineOpenTag === tag &&
          prevLine &&
          !prevLine.includes('\n') &&
          !inlineText.includes('\n') &&
          prevLine.length + inlineText.length + closeToken.length <= 100
        ) {
          lines[lines.length - 1] = `${prevLine}${inlineText}${closeToken}`
          lastLineOpenTag = null
        } else {
          if (inlineText) {
            pushLine(`${'  '.repeat(depth + 1)}${inlineText}`)
          }
          pushLine(`${indent}${closeToken}`)
        }
      },
      ontext(start, endIndex) {
        if (!rawBlock && endIndex > start) {
          inlineSegments.push({ kind: 'text', raw: code.slice(start, endIndex) })
        }
      },
      oncomment(start, endIndex, offset) {
        if (rawBlock) return
        flushInline()
        pushLine(`${'  '.repeat(depth)}${sliceCommentToken(code, start, endIndex, offset)}`)
      },
      ondeclaration(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
        pushLine(code.slice(Math.max(0, start - 2), end).trim())
      },
      oncdata(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
        pushLine(`${'  '.repeat(depth)}${code.slice(Math.max(0, start - 9), end).trim()}`)
      },
      onprocessinginstruction(start, endIndex) {
        if (rawBlock) return
        flushInline()
        const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
        pushLine(`${'  '.repeat(depth)}${code.slice(Math.max(0, start - 1), end).trim()}`)
      },
      onattribname() {},
      onattribdata() {},
      onattribentity() {},
      onattribend() {},
      ontextentity() {},
      onend() {
        if (rawBlock) {
          pushLine(`${'  '.repeat(depth)}${code.slice(rawBlock.start).trim()}`)
          rawBlock = null
          pendingOpen = null
        } else if (pendingOpen) {
          inlineSegments.push({ kind: 'tag', raw: code.slice(pendingOpen.start) })
          pendingOpen = null
        }
        flushInline()
      },
    },
  )

  tokenizer.write(code)
  tokenizer.end()
  return lines.length > 0 ? `${lines.join('\n')}\n` : ''
}

function collapseCssFragmentWhitespace(raw: string): string {
  let out = ''
  let i = 0
  let quote: string | null = null
  let inUnquotedUrl = false
  let urlParenDepth = 0
  let pendingSpace = false

  while (i < raw.length) {
    const ch = raw[i]!
    const next = raw[i + 1]

    if (quote !== null || inUnquotedUrl) {
      out += ch
      if (ch === '\\' && next !== undefined) {
        out += next
        i += 2
        continue
      }
      if (quote !== null) {
        if (ch === quote) quote = null
      } else if (ch === '(') {
        urlParenDepth++
      } else if (ch === ')' && --urlParenDepth <= 0) {
        inUnquotedUrl = false
      }
      i++
      continue
    }

    if (ch === '/' && next === '*') {
      if (pendingSpace) {
        out += ' '
        pendingSpace = false
      }
      const end = raw.indexOf('*/', i + 2)
      const body = end === -1 ? raw.slice(i + 2) : raw.slice(i + 2, end)
      out += `/*${body.replace(/\s+/g, ' ')}*/`
      i = end === -1 ? raw.length : end + 2
      continue
    }

    if (/\s/.test(ch)) {
      if (out.length > 0) pendingSpace = true
      i++
      continue
    }

    if (pendingSpace) {
      out += ' '
      pendingSpace = false
    }

    if (ch === '"' || ch === "'") {
      quote = ch
      out += ch
      i++
      continue
    }

    if (
      (ch === 'u' || ch === 'U') &&
      raw.slice(i, i + 4).toLowerCase() === 'url(' &&
      (i === 0 || !/[a-zA-Z0-9_-]/.test(raw[i - 1]!))
    ) {
      out += raw.slice(i, i + 4)
      i += 4
      let lookahead = i
      while (lookahead < raw.length && /\s/.test(raw[lookahead]!)) lookahead++
      const firstArg = raw[lookahead]
      if (firstArg !== '"' && firstArg !== "'" && firstArg !== ')') {
        inUnquotedUrl = true
        urlParenDepth = 1
      }
      continue
    }

    out += ch
    i++
  }

  return out
}

function formatPostcssNodes(nodes: readonly ChildNode[], depth: number, out: string[]): void {
  const indent = '  '.repeat(depth)
  let prevWasComment = false

  for (const node of nodes) {
    if (node.type === 'comment') {
      const rawComment = node.toString().trim()
      if (rawComment) {
        if (depth === 0 && out.length > 0 && !prevWasComment) out.push('')
        out.push(`${indent}${rawComment}`)
        prevWasComment = true
      }
      continue
    }

    if (node.type === 'decl') {
      const rawBetween = node.raws.between ?? ':'
      const between = collapseCssFragmentWhitespace(rawBetween) || ':'
      const fmtBetween = `${/^\s/.test(rawBetween) ? ' ' : ''}${between}${
        /\s$/.test(rawBetween) && !between.endsWith(' ') ? ' ' : ''
      }`
      const rawVal = node.raws.value?.raw ?? node.value
      const val = collapseCssFragmentWhitespace(rawVal)
      const preservedVal =
        node.prop.startsWith('--') && val === '' && /\s/.test(rawVal) && !fmtBetween.endsWith(' ')
          ? ' '
          : val
      const imp = node.important
        ? node.raws.important
          ? ` ${collapseCssFragmentWhitespace(node.raws.important)}`
          : ' !important'
        : ''
      out.push(`${indent}${node.prop}${fmtBetween}${preservedVal}${imp};`)
      prevWasComment = false
      continue
    }

    if (node.type === 'atrule') {
      const params = collapseCssFragmentWhitespace(node.raws.params?.raw ?? node.params)
      const head = params ? `@${node.name} ${params}` : `@${node.name}`
      if (!node.nodes) {
        out.push(`${indent}${head};`)
        prevWasComment = false
        continue
      }
      if (depth === 0 && out.length > 0 && !prevWasComment) out.push('')
      out.push(`${indent}${head} {`)
      formatPostcssNodes(node.nodes, depth + 1, out)
      out.push(`${indent}}`)
      prevWasComment = false
      continue
    }

    if (node.type === 'rule') {
      const selector = collapseCssFragmentWhitespace(node.raws.selector?.raw ?? node.selector)
      if (depth === 0 && out.length > 0 && !prevWasComment) out.push('')
      out.push(`${indent}${selector} {`)
      formatPostcssNodes(node.nodes ?? [], depth + 1, out)
      out.push(`${indent}}`)
      prevWasComment = false
    }
  }
}

function formatCssLight(code: string): string {
  try {
    const root = postcss.parse(code)
    const out: string[] = []
    formatPostcssNodes(root.nodes, 0, out)
    const joined = out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    return joined ? `${joined}\n` : ''
  } catch {
    return `${code.trim()}\n`
  }
}

function formatJsLight(code: string): string {
  const normalized = code
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '  ')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return normalized ? `${normalized}\n` : ''
}

export async function formatCodeLight(code: string, parser: FormatParser): Promise<string> {
  const trimmed = code.trim()
  if (!trimmed) return ''
  if (parser === 'html') return formatHtmlLight(trimmed)
  if (parser === 'css') return formatCssLight(trimmed)
  return formatJsLight(trimmed)
}
