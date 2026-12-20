import postcss, { type ChildNode } from 'postcss'

/**
 * Top-level CSS at-rule and URL token scanners for bundle concatenation & URL rewriting.
 * Strips `@charset` statements, hoists uninlined external `@import` rules, and parses
 * CSS `url(...)` / `@import` tokens without fragile regexes.
 */

export function skipWsAndComments(text: string, start: number): number {
  let i = start
  while (i < text.length) {
    if (/\s/.test(text[i]!)) {
      i++
    } else if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end === -1 ? text.length : end + 2
    } else {
      break
    }
  }
  return i
}

function decodeCssEscape(text: string, backslashIdx: number): { value: string; next: number } {
  const after = backslashIdx + 1
  if (after >= text.length) return { value: '', next: text.length }
  if (text[after] === '\r' && text[after + 1] === '\n') return { value: '', next: after + 2 }
  if (text[after] === '\n' || text[after] === '\r' || text[after] === '\f') {
    return { value: '', next: after + 1 }
  }
  const hexMatch = /^[0-9a-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?/.exec(text.slice(after))
  if (hexMatch) {
    const cp = Number.parseInt(hexMatch[0].trim(), 16)
    return {
      value: cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '\uFFFD',
      next: after + hexMatch[0].length,
    }
  }
  return { value: text[after]!, next: after + 1 }
}

export function readCssQuotedString(
  text: string,
  quoteIdx: number,
): { value: string; next: number } | null {
  const quote = text[quoteIdx]!
  let out = ''
  let i = quoteIdx + 1
  while (i < text.length) {
    const ch = text[i]!
    if (ch === '\\') {
      const esc = decodeCssEscape(text, i)
      out += esc.value
      i = esc.next
      continue
    }
    if (ch === quote) return { value: out, next: i + 1 }
    out += ch
    i++
  }
  return null
}

export function readCssUrlFunction(
  text: string,
  urlStart: number,
): { url: string; end: number } | null {
  let i = skipWsAndComments(text, urlStart + 4)
  if (i >= text.length) return null
  if (text[i] === '"' || text[i] === "'") {
    const quoted = readCssQuotedString(text, i)
    if (!quoted) return null
    const closeIdx = skipWsAndComments(text, quoted.next)
    return text[closeIdx] === ')' ? { url: quoted.value, end: closeIdx + 1 } : null
  }

  let out = ''
  while (i < text.length) {
    const ch = text[i]!
    if (ch === '\\') {
      const esc = decodeCssEscape(text, i)
      out += esc.value
      i = esc.next
      continue
    }
    if (ch === ')') return { url: out, end: i + 1 }
    if (/\s/.test(ch) || (ch === '/' && text[i + 1] === '*')) {
      const closeIdx = skipWsAndComments(text, i)
      return text[closeIdx] === ')' ? { url: out, end: closeIdx + 1 } : null
    }
    if (ch === '"' || ch === "'" || ch === '(') return null
    out += ch
    i++
  }
  return null
}

export function parseCssImportParams(params: string): { url: string; conditions: string } | null {
  const start = skipWsAndComments(params, 0)
  if (start >= params.length) return null
  if (params[start] === '"' || params[start] === "'") {
    const quoted = readCssQuotedString(params, start)
    return quoted ? { url: quoted.value, conditions: params.slice(quoted.next).trim() } : null
  }
  if (params.slice(start, start + 4).toLowerCase() === 'url(') {
    const fn = readCssUrlFunction(params, start)
    return fn ? { url: fn.url, conditions: params.slice(fn.end).trim() } : null
  }
  return null
}

function readBalancedParenArg(
  text: string,
  openParenIdx: number,
): { arg: string; next: number } | null {
  let depth = 0
  for (let i = openParenIdx; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') {
      depth--
      if (depth === 0) return { arg: text.slice(openParenIdx + 1, i).trim(), next: i + 1 }
    }
  }
  return null
}

export function wrapCssImportConditions(nodes: ChildNode[], conditions: string): ChildNode[] {
  if (!conditions) return nodes
  let rest = conditions.trim()
  let layerParam: string | null = null
  let supportsParam: string | null = null

  if (/^layer\s*\(/i.test(rest)) {
    const parsed = readBalancedParenArg(rest, rest.indexOf('('))
    if (parsed) {
      layerParam = parsed.arg
      rest = rest.slice(parsed.next).trim()
    }
  } else if (/^layer(?:\s|$)/i.test(rest)) {
    layerParam = ''
    rest = rest.slice(5).trim()
  }

  if (/^supports\s*\(/i.test(rest)) {
    const parsed = readBalancedParenArg(rest, rest.indexOf('('))
    if (parsed) {
      supportsParam = `(${parsed.arg})`
      rest = rest.slice(parsed.next).trim()
    }
  }

  let current = nodes
  if (rest.length > 0) current = [postcss.atRule({ name: 'media', params: rest, nodes: current })]
  if (supportsParam !== null) {
    current = [postcss.atRule({ name: 'supports', params: supportsParam, nodes: current })]
  }
  if (layerParam !== null) {
    current = [postcss.atRule({ name: 'layer', params: layerParam, nodes: current })]
  }
  return current
}

function skipComment(css: string, start: number): number {
  const end = css.indexOf('*/', start + 2)
  return end === -1 ? css.length : end + 2
}

function skipString(css: string, start: number): number {
  const quote = css[start]
  let i = start + 1
  while (i < css.length) {
    if (css[i] === '\\') {
      i += 2
      continue
    }
    if (css[i] === quote) return i + 1
    i++
  }
  return css.length
}

function readTopLevelStatementEnd(css: string, start: number): number {
  let i = start
  let parenDepth = 0
  while (i < css.length) {
    const ch = css[i]
    if (ch === '\\') {
      i = Math.min(i + 2, css.length)
      continue
    }
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i)
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipString(css, i)
      continue
    }
    if (ch === '(') {
      parenDepth++
      i++
      continue
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1)
      i++
      continue
    }
    if (parenDepth === 0) {
      if (ch === ';') return i + 1
      if (ch === '{') return -1
    }
    i++
  }
  return parenDepth === 0 ? css.length : -1
}

function matchAtKeyword(css: string, atIndex: number): 'charset' | 'import' | null {
  const rest = css.slice(atIndex + 1, atIndex + 9).toLowerCase()
  if (rest.startsWith('charset')) {
    const boundary = css[atIndex + 8]
    if (!boundary || /[\s'"]/.test(boundary)) return 'charset'
  }
  if (rest.startsWith('import')) {
    const boundary = css[atIndex + 7]
    if (!boundary || /[\s'"(]/.test(boundary)) return 'import'
  }
  return null
}

export function extractTopLevelAtRules(css: string): {
  imports: string[]
  body: string
} {
  if (!css.includes('@')) {
    return { imports: [], body: css }
  }

  const imports: string[] = []
  let body = ''
  let cursor = 0
  let braceDepth = 0
  let i = 0

  while (i < css.length) {
    const ch = css[i]
    if (ch === '\\') {
      i = Math.min(i + 2, css.length)
      continue
    }
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i)
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipString(css, i)
      continue
    }
    if (ch === '{') {
      braceDepth++
      i++
      continue
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1)
      i++
      continue
    }
    if (braceDepth === 0 && ch === '@') {
      const keyword = matchAtKeyword(css, i)
      if (keyword) {
        const stmtEnd = readTopLevelStatementEnd(css, i)
        if (stmtEnd !== -1) {
          body += css.slice(cursor, i)
          if (keyword === 'import') {
            const stmt = css.slice(i, stmtEnd).trim()
            if (stmt.length > 0) {
              imports.push(stmt.endsWith(';') ? stmt : `${stmt};`)
            }
          }
          i = stmtEnd
          cursor = stmtEnd
          continue
        }
      }
    }
    i++
  }

  body += css.slice(cursor)
  return { imports, body }
}
