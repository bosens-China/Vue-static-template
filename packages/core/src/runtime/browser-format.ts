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

function formatHtmlBrowser(code: string): string {
  const tokens = code.match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g)
  if (!tokens) return code.trim()

  const lines: string[] = []
  let depth = 0
  let rawTag: string | null = null
  let inlineBuffer = ''

  const flushInline = (): void => {
    const trimmed = inlineBuffer.replace(/\s+/g, ' ').trim()
    if (trimmed) {
      lines.push(`${'  '.repeat(depth)}${trimmed}`)
    }
    inlineBuffer = ''
  }

  for (const token of tokens) {
    if (rawTag) {
      inlineBuffer += token
      const closeMatch = /^<\/([a-zA-Z0-9-]+)\s*>$/.exec(token)
      if (closeMatch && closeMatch[1]!.toLowerCase() === rawTag) {
        lines.push(`${'  '.repeat(depth)}${inlineBuffer.trim()}`)
        inlineBuffer = ''
        rawTag = null
      }
      continue
    }

    if (token.startsWith('<!--')) {
      flushInline()
      lines.push(`${'  '.repeat(depth)}${token.trim()}`)
      continue
    }

    if (token.startsWith('</')) {
      const match = /^<\/([a-zA-Z0-9-]+)\s*>$/.exec(token)
      const tag = match ? match[1]!.toLowerCase() : ''
      if (INLINE_HTML_TAGS.has(tag)) {
        inlineBuffer += token
      } else {
        const inlineText = inlineBuffer.replace(/\s+/g, ' ').trim()
        inlineBuffer = ''
        depth = Math.max(0, depth - 1)
        const prevLine = lines[lines.length - 1]
        const indent = '  '.repeat(depth)
        const expectedPrefix = `${indent}<${tag}`
        if (
          prevLine &&
          prevLine.startsWith(expectedPrefix) &&
          !prevLine.includes('\n') &&
          prevLine.length + inlineText.length + token.length <= 100
        ) {
          lines[lines.length - 1] = `${prevLine}${inlineText}${token}`
        } else {
          if (inlineText) {
            lines.push(`${'  '.repeat(depth + 1)}${inlineText}`)
          }
          lines.push(`${indent}${token}`)
        }
      }
      continue
    }

    if (token.startsWith('<')) {
      const match = /^<([a-zA-Z0-9-]+)/.exec(token)
      const tag = match ? match[1]!.toLowerCase() : ''
      const isSelfClosing = token.endsWith('/>') || VOID_HTML_TAGS.has(tag)

      if (RAW_HTML_TAGS.has(tag) && !isSelfClosing) {
        flushInline()
        rawTag = tag
        inlineBuffer = token
        continue
      }

      if (INLINE_HTML_TAGS.has(tag)) {
        inlineBuffer += token
        continue
      }

      flushInline()
      lines.push(`${'  '.repeat(depth)}${token}`)
      if (!isSelfClosing) {
        depth++
      }
      continue
    }

    if (token.trim()) {
      inlineBuffer += token
    }
  }

  flushInline()
  return `${lines.join('\n')}\n`
}

function formatCssBrowser(code: string): string {
  const out: string[] = []
  let depth = 0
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

function formatJsBrowser(code: string): string {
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

export async function formatCodeBrowser(code: string, parser: FormatParser): Promise<string> {
  const trimmed = code.trim()
  if (!trimmed) return ''
  if (parser === 'html') return formatHtmlBrowser(trimmed)
  if (parser === 'css') return formatCssBrowser(trimmed)
  return formatJsBrowser(trimmed)
}
