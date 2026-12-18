import { Tokenizer } from 'htmlparser2'
import { VOID_HTML_TAGS } from '../utils/html.js'
import type { FormatParser } from './adapter.js'

const INLINE_HTML_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'bdi',
  'bdo',
  'br',
  'cite',
  'code',
  'data',
  'dfn',
  'em',
  'i',
  'img',
  'kbd',
  'label',
  'mark',
  'q',
  's',
  'samp',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'time',
  'u',
  'var',
  'wbr',
])

const RAW_HTML_TAGS = new Set(['pre', 'textarea', 'script', 'style'])

function sliceCommentToken(code: string, start: number, endIndex: number, offset: number): string {
  const end = endIndex < code.length && code[endIndex] === '>' ? endIndex + 1 : endIndex
  if (start >= 4 && code.startsWith('<!--', start - 4)) {
    return code.slice(start - 4, end).trim()
  }
  if (start >= 2 && code.startsWith('<!', start - 2)) {
    return code.slice(start - 2, end).trim()
  }
  if (start >= 1 && code[start - 1] === '<') {
    return code.slice(start - 1, end).trim()
  }
  return `<!--${code.slice(start, endIndex - offset)}-->`
}

function formatHtmlLight(code: string): string {
  const lines: string[] = []
  let depth = 0
  let inlineBuffer = ''
  let lastLineOpenTag: string | null = null
  let pendingOpen: { start: number; tag: string } | null = null
  let rawBlock: { tag: string; start: number; depth: number } | null = null

  const pushLine = (line: string, openTag: string | null = null): void => {
    lines.push(line)
    lastLineOpenTag = openTag
  }

  const flushInline = (): void => {
    const trimmed = inlineBuffer.replace(/\s+/g, ' ').trim()
    if (trimmed) {
      pushLine(`${'  '.repeat(depth)}${trimmed}`)
    }
    inlineBuffer = ''
  }

  const finishOpenTag = (endIndex: number, explicitSelfClosing: boolean): void => {
    if (!pendingOpen) return
    const { start, tag } = pendingOpen
    pendingOpen = null
    const isSelfClosing = explicitSelfClosing || VOID_HTML_TAGS.has(tag)

    if (rawBlock) {
      if (tag === rawBlock.tag && !isSelfClosing) {
        rawBlock.depth++
      }
      return
    }

    if (RAW_HTML_TAGS.has(tag) && !isSelfClosing) {
      flushInline()
      rawBlock = { tag, start, depth: 1 }
      return
    }

    const token = code.slice(start, endIndex + 1)
    if (INLINE_HTML_TAGS.has(tag)) {
      inlineBuffer += token
      return
    }

    flushInline()
    pushLine(`${'  '.repeat(depth)}${token}`, isSelfClosing ? null : tag)
    if (!isSelfClosing) {
      depth++
    }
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
          inlineBuffer += closeToken
          return
        }

        const inlineText = inlineBuffer.replace(/\s+/g, ' ').trim()
        inlineBuffer = ''
        depth = Math.max(0, depth - 1)
        const prevLine = lines[lines.length - 1]
        const indent = '  '.repeat(depth)
        if (
          lastLineOpenTag === tag &&
          prevLine &&
          !prevLine.includes('\n') &&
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
        if (rawBlock) return
        const text = code.slice(start, endIndex)
        if (text.trim()) {
          inlineBuffer += text
        } else if (inlineBuffer.length > 0 && /\s/.test(text)) {
          inlineBuffer += ' '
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
          inlineBuffer += code.slice(pendingOpen.start)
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

function formatCssLight(code: string): string {
  const out: string[] = []
  let depth = 0
  let parenDepth = 0
  let buf = ''
  let quote: string | null = null
  let inComment = false

  const pushLine = (text: string, indent: number): void => {
    const clean = text.trim()
    if (clean) {
      out.push(`${'  '.repeat(indent)}${clean}`)
    }
  }

  for (let i = 0; i < code.length; i++) {
    const ch = code.charAt(i)
    const next = code.charAt(i + 1)

    if (inComment) {
      buf += ch
      if (ch === '*' && next === '/') {
        buf += '/'
        i++
        inComment = false
        pushLine(buf, depth)
        buf = ''
      }
      continue
    }

    if (quote) {
      buf += ch
      if (ch === '\\' && next) {
        buf += next
        i++
      } else if (ch === quote) {
        quote = null
      }
      continue
    }

    if (ch === '/' && next === '*') {
      pushLine(buf, depth)
      buf = '/*'
      i++
      inComment = true
      continue
    }

    if (ch === '"' || ch === "'") {
      quote = ch
      buf += ch
      continue
    }

    if (ch === '(') {
      parenDepth++
      buf += ch
      continue
    }

    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1)
      buf += ch
      continue
    }

    if (parenDepth > 0) {
      buf += ch
      continue
    }

    if (ch === '{') {
      const selector = buf.replace(/\s+/g, ' ').trim()
      if (selector) {
        if (depth === 0 && out.length > 0) out.push('')
        out.push(`${'  '.repeat(depth)}${selector} {`)
      }
      buf = ''
      depth++
      continue
    }

    if (ch === ';') {
      pushLine(`${buf.replace(/\s+/g, ' ').trim()};`, depth)
      buf = ''
      continue
    }

    if (ch === '}') {
      const trailing = buf.replace(/\s+/g, ' ').trim()
      if (trailing) pushLine(`${trailing};`, depth)
      buf = ''
      depth = Math.max(0, depth - 1)
      out.push(`${'  '.repeat(depth)}}`)
      continue
    }

    buf += ch
  }

  pushLine(buf, depth)
  return `${out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`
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
