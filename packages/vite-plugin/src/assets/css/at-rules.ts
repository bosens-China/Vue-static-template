/**
 * Top-level CSS at-rule scanner for bundle concatenation.
 * Strips `@charset` statements and hoists uninlined external `@import` rules
 * to the top of the merged stylesheet without using fragile regexes that break
 * on semicolons inside quoted URLs (e.g. Google Fonts) or comments.
 */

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
