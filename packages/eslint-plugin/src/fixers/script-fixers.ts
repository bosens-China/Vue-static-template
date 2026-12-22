import {
  findMatchingDelimiter,
  getLineIndent,
  hasJsComment,
  skipBlockComment,
  skipJsString,
  skipLineComment,
  type TextRange,
} from './text-utils.js'

export interface MultiDeclaratorFix {
  range: TextRange
  stmtKey: string
  replacement: string | null
}

function findEnclosingScriptBodyStart(source: string, offset: number): number {
  const before = source.slice(0, offset)
  const openIdx = before.lastIndexOf('<script')
  if (openIdx === -1) return 0
  const gtIdx = source.indexOf('>', openIdx)
  return gtIdx !== -1 && gtIdx < offset ? gtIdx + 1 : 0
}

function findStatementStartForDeclarator(source: string, declOffset: number): number | null {
  let i = findEnclosingScriptBodyStart(source, declOffset)
  let parenDepth = 0
  let bracketDepth = 0
  let braceDepth = 0
  let atStmtBoundary = true
  let lastDeclStart: number | null = null

  while (i < declOffset) {
    const ch = source[i]!
    if (ch === "'" || ch === '"' || ch === '`') {
      atStmtBoundary = false
      i = skipJsString(source, i)
      continue
    }
    if (ch === '/' && source[i + 1] === '/') {
      i = skipLineComment(source, i)
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      i = skipBlockComment(source, i)
      continue
    }
    if (/\s/.test(ch)) {
      if (
        (ch === '\n' || ch === '\r') &&
        parenDepth === 0 &&
        bracketDepth === 0 &&
        braceDepth === 0
      ) {
        atStmtBoundary = true
      }
      i++
      continue
    }
    if (atStmtBoundary && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      const kwStart = matchDeclKeyword(source, i, declOffset)
      if (kwStart !== null) lastDeclStart = kwStart
      atStmtBoundary = false
    }
    if (ch === '(') parenDepth++
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1)
    else if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (ch === '{') braceDepth++
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1)
    else if (ch === ';' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      atStmtBoundary = true
    }
    i++
  }

  return lastDeclStart
}

function matchDeclKeyword(source: string, i: number, limit: number): number | null {
  for (const kw of ['const', 'let', 'var']) {
    if (i + kw.length < limit && source.startsWith(kw, i) && /\s/.test(source[i + kw.length]!)) {
      return i
    }
  }
  return null
}

function splitDeclarators(
  source: string,
  declListStart: number,
  stmtLimit: number,
): { parts: string[]; end: number; hasSemicolon: boolean } | null {
  const parts: string[] = []
  let partStart = declListStart
  let parenDepth = 0
  let bracketDepth = 0
  let braceDepth = 0
  let angleDepth = 0
  let i = declListStart

  while (i < stmtLimit) {
    const ch = source[i]!
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipJsString(source, i)
      continue
    }
    if (ch === '/' && source[i + 1] === '/') {
      i = skipLineComment(source, i)
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      i = skipBlockComment(source, i)
      continue
    }
    if (ch === '(') parenDepth++
    else if (ch === ')') parenDepth--
    else if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth--
    else if (ch === '{') braceDepth++
    else if (ch === '}') braceDepth--
    else if (ch === '<' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      angleDepth++
    } else if (
      ch === '>' &&
      angleDepth > 0 &&
      source[i - 1] !== '=' &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      angleDepth--
    } else if (
      ch === ',' &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0 &&
      angleDepth === 0
    ) {
      parts.push(source.slice(partStart, i).trim())
      partStart = i + 1
    } else if (ch === ';' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      if (angleDepth > 0) return null
      parts.push(source.slice(partStart, i).trim())
      return { parts, end: i + 1, hasSemicolon: true }
    } else if (
      (ch === '\n' || ch === '\r') &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      if (angleDepth > 0) return null
      const next = source.slice(i + 1).trimStart()
      const currentTrimmed = source.slice(partStart, i).trimEnd()
      const continues =
        currentTrimmed.endsWith(',') ||
        currentTrimmed.endsWith('=') ||
        next.startsWith(',') ||
        next.startsWith('?') ||
        next.startsWith(':')
      if (!continues) {
        parts.push(source.slice(partStart, i).trim())
        return { parts, end: i, hasSemicolon: false }
      }
    }
    if (parenDepth < 0 || bracketDepth < 0 || braceDepth < 0) return null
    i++
  }

  if (angleDepth > 0) return null
  parts.push(source.slice(partStart, stmtLimit).trim())
  return { parts, end: stmtLimit, hasSemicolon: false }
}

export function buildMultiDeclaratorFix(source: string, declOffset: number): MultiDeclaratorFix {
  const scriptClose = source.indexOf('</script', declOffset)
  const stmtLimit = scriptClose === -1 ? source.length : scriptClose
  const stmtStart = findStatementStartForDeclarator(source, declOffset)
  if (stmtStart === null) {
    return {
      range: { start: declOffset, end: declOffset + 1 },
      stmtKey: `${declOffset}`,
      replacement: null,
    }
  }

  const kwMatch = /^(const|let|var)\s+/.exec(source.slice(stmtStart))
  if (!kwMatch) {
    return {
      range: { start: declOffset, end: declOffset + 1 },
      stmtKey: `${stmtStart}`,
      replacement: null,
    }
  }

  const kind = kwMatch[1]!
  const declListStart = stmtStart + kwMatch[0].length
  const split = splitDeclarators(source, declListStart, stmtLimit)
  if (!split || split.parts.length < 2 || split.parts.some((p) => !p)) {
    return {
      range: { start: declOffset, end: declOffset + 1 },
      stmtKey: `${stmtStart}`,
      replacement: null,
    }
  }

  const stmtText = source.slice(stmtStart, split.end)
  if (hasJsComment(stmtText)) {
    return {
      range: { start: stmtStart, end: split.end },
      stmtKey: `${stmtStart}`,
      replacement: null,
    }
  }

  const indent = getLineIndent(source, stmtStart)
  const semi = split.hasSemicolon ? ';' : ''
  const replacement = split.parts.map((part) => `${kind} ${part}${semi}`).join(`\n${indent}`)

  return {
    range: { start: stmtStart, end: split.end },
    stmtKey: `${stmtStart}:${split.end}`,
    replacement,
  }
}

export interface WatchFlushSuggestion {
  desc: string
  range: TextRange
  replacement: string
}

export function buildWatchFlushSuggestions(
  source: string,
  propOffset: number,
): { range: TextRange; suggestions: WatchFlushSuggestion[] } | null {
  const propMatch = /^(flush\s*:\s*)(['"])pre\2/.exec(source.slice(propOffset))
  if (!propMatch) return null

  const propStart = propOffset
  const propEnd = propStart + propMatch[0].length
  const quote = propMatch[2]!
  const valueStart = propStart + propMatch[1]!.length
  const valueEnd = propEnd

  const suggestions: WatchFlushSuggestion[] = []

  // Option 1: Remove `flush: 'pre'` (default `'post'`)
  const removeFix = computeRemoveObjectPropertyRange(source, propStart, propEnd)
  if (removeFix) {
    suggestions.push({
      desc: "Remove `flush: 'pre'` to use default `'post'` microtask batching.",
      range: removeFix.range,
      replacement: removeFix.replacement,
    })
  }

  // Option 2: Switch to `flush: 'sync'`
  suggestions.push({
    desc: "Switch to `flush: 'sync'` for synchronous updates.",
    range: { start: valueStart, end: valueEnd },
    replacement: `${quote}sync${quote}`,
  })

  return {
    range: { start: propStart, end: propEnd },
    suggestions,
  }
}

function computeRemoveObjectPropertyRange(
  source: string,
  propStart: number,
  propEnd: number,
): { range: TextRange; replacement: string } | null {
  let left = propStart - 1
  while (left >= 0 && /\s/.test(source[left]!)) left--
  let right = propEnd
  while (right < source.length && /\s/.test(source[right]!)) right++

  // If this is the sole property in the options object `{ flush: 'pre' }`, remove `, { ... }`
  if (
    source[left] === '{' &&
    (source[right] === '}' || (source[right] === ',' && isClosingBraceAfter(source, right + 1)))
  ) {
    const closeBrace = findMatchingDelimiter(source, left, '{', '}')
    if (closeBrace !== -1) {
      let argStart = left - 1
      while (argStart >= 0 && /\s/.test(source[argStart]!)) argStart--
      if (source[argStart] === ',') {
        return { range: { start: argStart, end: closeBrace + 1 }, replacement: '' }
      }
      return { range: { start: left, end: closeBrace + 1 }, replacement: '{}' }
    }
  }

  // Trailing comma after this property (e.g. `{ flush: 'pre', immediate: true }`)
  if (source[right] === ',') {
    let afterComma = right + 1
    while (
      afterComma < source.length &&
      (source[afterComma] === ' ' || source[afterComma] === '\t')
    ) {
      afterComma++
    }
    if (source[afterComma] === '\r' && source[afterComma + 1] === '\n') {
      afterComma += 2
      let lineStart = propStart
      while (lineStart > 0 && (source[lineStart - 1] === ' ' || source[lineStart - 1] === '\t')) {
        lineStart--
      }
      if (lineStart === 0 || source[lineStart - 1] === '\n' || source[lineStart - 1] === '\r') {
        return { range: { start: lineStart, end: afterComma }, replacement: '' }
      }
    } else if (source[afterComma] === '\n') {
      afterComma += 1
      let lineStart = propStart
      while (lineStart > 0 && (source[lineStart - 1] === ' ' || source[lineStart - 1] === '\t')) {
        lineStart--
      }
      if (lineStart === 0 || source[lineStart - 1] === '\n' || source[lineStart - 1] === '\r') {
        return { range: { start: lineStart, end: afterComma }, replacement: '' }
      }
    }
    return { range: { start: propStart, end: afterComma }, replacement: '' }
  }

  // Leading comma before this property (e.g. `{ immediate: true, flush: 'pre' }`)
  if (source[left] === ',') {
    return { range: { start: left, end: propEnd }, replacement: '' }
  }

  return null
}

function isClosingBraceAfter(source: string, index: number): boolean {
  let i = index
  while (i < source.length && /\s/.test(source[i]!)) i++
  return source[i] === '}'
}

export function findCallExpressionRange(source: string, offset: number): TextRange | null {
  const idMatch = /^[A-Za-z_$][\w$]*/.exec(source.slice(offset))
  if (!idMatch) return null
  const idEnd = offset + idMatch[0].length
  let i = idEnd
  while (i < source.length && /\s/.test(source[i]!)) i++
  if (source[i] === '(') {
    const close = findMatchingDelimiter(source, i, '(', ')')
    if (close !== -1) {
      return { start: offset, end: close + 1 }
    }
  }
  return { start: offset, end: idEnd }
}

export function findCssVBindRange(source: string, offset: number): TextRange | null {
  const match = /^v-bind\s*\(/.exec(source.slice(offset))
  if (!match) return null
  const openParen = offset + match[0].length - 1
  let depth = 0
  let i = openParen
  while (i < source.length) {
    const ch = source[i]!
    if (ch === "'" || ch === '"') {
      i++
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2
          continue
        }
        if (source[i] === ch) {
          i++
          break
        }
        i++
      }
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      i = skipBlockComment(source, i)
      continue
    }
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) return { start: offset, end: i + 1 }
    }
    i++
  }
  return { start: offset, end: openParen + 1 }
}
