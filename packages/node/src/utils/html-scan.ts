export type AttrRecord = Record<string, string | boolean | undefined>

export interface OpeningTagMatch {
  start: number
  end: number
  rawTagName: string
  rawAttrs: string
}

export interface ScannedAttr {
  rawName: string
  value: string | true
  quote: '"' | "'" | null
}

interface ParsedAttrEntry {
  rawName: string
  value: string | true
  raw: boolean
  quote: '"' | "'" | null
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function isHtmlWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f'
}

function isTagNameBoundary(ch: string | undefined): boolean {
  return ch === undefined || isHtmlWhitespace(ch) || ch === '/' || ch === '>'
}

function scanTagEnd(html: string, startAfterName: number): number {
  let quote: '"' | "'" | null = null
  for (let i = startAfterName; i < html.length; i++) {
    const ch = html[i]!
    if (quote !== null) {
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function matchAsciiTagAt(html: string, ltIndex: number, lowerTag: string): boolean {
  const nameStart = ltIndex + 1
  const nameEnd = nameStart + lowerTag.length
  if (nameEnd > html.length) return false
  if (html.slice(nameStart, nameEnd).toLowerCase() !== lowerTag) return false
  return isTagNameBoundary(html[nameEnd])
}

function findRawBlockEnd(html: string, fromIndex: number, lowerTag: string): number {
  const closePrefix = `</${lowerTag}`
  let cursor = fromIndex
  while (cursor < html.length) {
    const idx = html.indexOf('<', cursor)
    if (idx === -1) return html.length
    if (html.slice(idx, idx + closePrefix.length).toLowerCase() === closePrefix) {
      let j = idx + closePrefix.length
      while (j < html.length && isHtmlWhitespace(html[j]!)) j++
      if (html[j] === '>') {
        return j + 1
      }
    }
    cursor = idx + 1
  }
  return html.length
}

export function findOpeningTag(
  html: string,
  tagName: string,
  fromIndex = 0,
): OpeningTagMatch | null {
  const lowerTarget = tagName.toLowerCase()
  const skipRawBlocks = lowerTarget !== 'script' && lowerTarget !== 'style'
  let i = fromIndex

  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) return null

    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4)
      i = endComment === -1 ? html.length : endComment + 3
      continue
    }

    const next = html[lt + 1]
    if (next === '!' || next === '?') {
      const endDecl = scanTagEnd(html, lt + 2)
      i = endDecl === -1 ? html.length : endDecl + 1
      continue
    }

    if (skipRawBlocks) {
      const rawTag = matchAsciiTagAt(html, lt, 'script')
        ? 'script'
        : matchAsciiTagAt(html, lt, 'style')
          ? 'style'
          : null
      if (rawTag) {
        const openEnd = scanTagEnd(html, lt + 1 + rawTag.length)
        if (openEnd === -1) return null
        const rawAttrs = html.slice(lt + 1 + rawTag.length, openEnd)
        const { selfClosing } = scanTagAttributes(rawAttrs)
        i = selfClosing ? openEnd + 1 : findRawBlockEnd(html, openEnd + 1, rawTag)
        continue
      }
    }

    if (matchAsciiTagAt(html, lt, lowerTarget)) {
      const nameEnd = lt + 1 + lowerTarget.length
      const gt = scanTagEnd(html, nameEnd)
      if (gt === -1) return null
      return {
        start: lt,
        end: gt + 1,
        rawTagName: html.slice(lt + 1, nameEnd),
        rawAttrs: html.slice(nameEnd, gt),
      }
    }

    i = lt + 1
  }

  return null
}

export function scanTagAttributes(rawAttrs: string): {
  attrs: ScannedAttr[]
  selfClosing: boolean
} {
  const attrs: ScannedAttr[] = []
  let selfClosing = false
  const len = rawAttrs.length
  let i = 0

  while (i < len) {
    while (i < len && isHtmlWhitespace(rawAttrs[i]!)) i++
    if (i >= len) break

    if (rawAttrs[i] === '/') {
      let rest = i + 1
      while (rest < len && isHtmlWhitespace(rawAttrs[rest]!)) rest++
      if (rest >= len) {
        selfClosing = true
        break
      }
      i++
      continue
    }

    const nameStart = i
    while (
      i < len &&
      !isHtmlWhitespace(rawAttrs[i]!) &&
      rawAttrs[i] !== '=' &&
      rawAttrs[i] !== '/' &&
      rawAttrs[i] !== '>'
    ) {
      i++
    }
    const rawName = rawAttrs.slice(nameStart, i)
    if (!rawName) {
      i++
      continue
    }

    let j = i
    while (j < len && isHtmlWhitespace(rawAttrs[j]!)) j++

    if (j >= len || rawAttrs[j] !== '=') {
      attrs.push({ rawName, value: true, quote: null })
      i = j
      continue
    }

    i = j + 1
    while (i < len && isHtmlWhitespace(rawAttrs[i]!)) i++
    if (i >= len) {
      attrs.push({ rawName, value: '', quote: '"' })
      break
    }

    const quoteChar = rawAttrs[i]
    if (quoteChar === '"' || quoteChar === "'") {
      i++
      const valStart = i
      while (i < len && rawAttrs[i] !== quoteChar) i++
      const value = rawAttrs.slice(valStart, i)
      if (i < len && rawAttrs[i] === quoteChar) i++
      attrs.push({ rawName, value, quote: quoteChar })
    } else {
      const valStart = i
      while (i < len && !isHtmlWhitespace(rawAttrs[i]!) && rawAttrs[i] !== '>') i++
      let value = rawAttrs.slice(valStart, i)
      if (i === len && value.endsWith('/')) {
        value = value.slice(0, -1)
        selfClosing = true
      }
      attrs.push({ rawName, value, quote: null })
    }
  }

  return { attrs, selfClosing }
}

function mergeClassLists(existing: string, incoming: string): string {
  const tokens: string[] = []
  const seen = new Set<string>()
  for (const raw of `${existing} ${incoming}`.split(/\s+/)) {
    const token = raw.trim()
    if (token && !seen.has(token)) {
      seen.add(token)
      tokens.push(token)
    }
  }
  return tokens.join(' ')
}

export function mergeTagAttrs(html: string, tagName: string, attrs?: AttrRecord): string {
  if (!attrs || Object.keys(attrs).length === 0) {
    return html
  }
  const tag = findOpeningTag(html, tagName)
  if (!tag) {
    return html
  }

  const { attrs: existingAttrs, selfClosing } = scanTagAttributes(tag.rawAttrs)
  const parsed = new Map<string, ParsedAttrEntry>()
  for (const attr of existingAttrs) {
    parsed.set(attr.rawName.toLowerCase(), {
      rawName: attr.rawName,
      value: attr.value,
      raw: true,
      quote: attr.quote,
    })
  }

  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined) continue
    const lower = key.toLowerCase()
    if (val === false) {
      parsed.delete(lower)
      continue
    }
    if (lower === 'class' && typeof val === 'string') {
      const existing = parsed.get('class')
      const prevClass =
        existing && typeof existing.value === 'string'
          ? existing.raw
            ? existing.value.replace(/"/g, '&quot;')
            : escapeAttr(existing.value)
          : ''
      const incomingClass = val
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => escapeAttr(token))
        .join(' ')
      const merged = mergeClassLists(prevClass, incomingClass)
      if (merged) {
        parsed.set('class', {
          rawName: existing?.rawName ?? key,
          value: merged,
          raw: true,
          quote: '"',
        })
      }
      continue
    }
    parsed.set(lower, {
      rawName: parsed.get(lower)?.rawName ?? key,
      value: val,
      raw: false,
      quote: '"',
    })
  }

  const parts: string[] = []
  for (const entry of parsed.values()) {
    if (entry.value === true) {
      parts.push(entry.rawName)
    } else if (entry.raw) {
      if (entry.quote === "'") {
        parts.push(`${entry.rawName}='${entry.value}'`)
      } else if (entry.quote === '"') {
        parts.push(`${entry.rawName}="${entry.value}"`)
      } else {
        parts.push(`${entry.rawName}="${entry.value.replace(/"/g, '&quot;')}"`)
      }
    } else {
      parts.push(`${entry.rawName}="${escapeAttr(entry.value)}"`)
    }
  }
  const serialized = parts.length > 0 ? ` ${parts.join(' ')}` : ''
  const rebuilt = `<${tag.rawTagName}${serialized}${selfClosing ? '/' : ''}>`
  return `${html.slice(0, tag.start)}${rebuilt}${html.slice(tag.end)}`
}
