import type { AST } from 'eslint'

export interface TextRange {
  start: number
  end: number
}

export interface TextPosition {
  line: number
  column: number
}

export function buildLineStartOffsets(source: string): number[] {
  const starts = [0]
  for (let i = 0; i < source.length; i++) {
    const ch = source.charCodeAt(i)
    if (ch === 10) {
      starts.push(i + 1)
    } else if (ch === 13) {
      if (source.charCodeAt(i + 1) === 10) i++
      starts.push(i + 1)
    }
  }
  return starts
}

export function lineColToOffset(
  source: string,
  line: number,
  column: number,
  lineStarts?: readonly number[],
): number {
  const starts = lineStarts ?? buildLineStartOffsets(source)
  const clampedLine = Math.min(Math.max(1, line), starts.length)
  const lineStart = starts[clampedLine - 1] ?? 0
  const nextLineStart =
    clampedLine < starts.length ? (starts[clampedLine] ?? source.length) : source.length
  let lineEnd = nextLineStart
  if (lineEnd > lineStart && source.charCodeAt(lineEnd - 1) === 10) lineEnd--
  if (lineEnd > lineStart && source.charCodeAt(lineEnd - 1) === 13) lineEnd--
  const maxCol = lineEnd - lineStart
  const colOffset = Math.min(Math.max(0, column - 1), maxCol)
  return lineStart + colOffset
}

export function offsetToPosition(source: string, offset: number): TextPosition {
  const clamped = Math.min(Math.max(0, offset), source.length)
  let line = 1
  let lineStart = 0

  for (let i = 0; i < clamped; i++) {
    const ch = source.charCodeAt(i)
    if (ch === 10) {
      line++
      lineStart = i + 1
    } else if (ch === 13) {
      if (source.charCodeAt(i + 1) === 10) i++
      line++
      lineStart = i + 1
    }
  }

  return { line, column: clamped - lineStart }
}

export function rangeToLoc(source: string, range: TextRange): AST.SourceLocation {
  const start = offsetToPosition(source, range.start)
  const end = offsetToPosition(source, range.end)
  return { start, end }
}

export function getLineIndent(source: string, offset: number): string {
  let start = offset
  while (start > 0 && source.charCodeAt(start - 1) !== 10 && source.charCodeAt(start - 1) !== 13) {
    start--
  }
  let end = start
  while (end < source.length && (source[end] === ' ' || source[end] === '\t')) {
    end++
  }
  return source.slice(start, end)
}

export function skipJsString(source: string, start: number): number {
  const quote = source[start]
  if (quote !== "'" && quote !== '"' && quote !== '`') return start
  let i = start + 1
  while (i < source.length) {
    const ch = source[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (quote === '`' && ch === '$' && source[i + 1] === '{') {
      i += 2
      let depth = 1
      while (i < source.length && depth > 0) {
        const inner = source[i]
        if (inner === "'" || inner === '"' || inner === '`') {
          i = skipJsString(source, i)
          continue
        }
        if (inner === '/' && source[i + 1] === '/') {
          i = skipLineComment(source, i)
          continue
        }
        if (inner === '/' && source[i + 1] === '*') {
          i = skipBlockComment(source, i)
          continue
        }
        if (inner === '{') depth++
        else if (inner === '}') depth--
        i++
      }
      continue
    }
    if (ch === quote) return i + 1
    i++
  }
  return source.length
}

export function skipLineComment(source: string, start: number): number {
  let i = start + 2
  while (i < source.length && source.charCodeAt(i) !== 10 && source.charCodeAt(i) !== 13) {
    i++
  }
  return i
}

export function skipBlockComment(source: string, start: number): number {
  const close = source.indexOf('*/', start + 2)
  return close === -1 ? source.length : close + 2
}

export function hasJsComment(text: string): boolean {
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipJsString(text, i)
      continue
    }
    if (ch === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {
      return true
    }
    i++
  }
  return false
}

export function findMatchingDelimiter(
  source: string,
  openIndex: number,
  openChar: string,
  closeChar: string,
): number {
  let depth = 0
  let i = openIndex
  while (i < source.length) {
    const ch = source[i]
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
    if (ch === openChar) depth++
    else if (ch === closeChar) {
      depth--
      if (depth === 0) return i
    }
    i++
  }
  return -1
}

export function expandToWholeLineIfAlone(source: string, range: TextRange): TextRange {
  let lineStart = range.start
  while (
    lineStart > 0 &&
    source.charCodeAt(lineStart - 1) !== 10 &&
    source.charCodeAt(lineStart - 1) !== 13
  ) {
    lineStart--
  }
  const before = source.slice(lineStart, range.start)
  if (!/^[ \t]*$/.test(before)) return range

  let lineEnd = range.end
  while (
    lineEnd < source.length &&
    source.charCodeAt(lineEnd) !== 10 &&
    source.charCodeAt(lineEnd) !== 13
  ) {
    lineEnd++
  }
  const after = source.slice(range.end, lineEnd)
  if (!/^[ \t]*$/.test(after)) return range

  if (source[lineEnd] === '\r' && source[lineEnd + 1] === '\n') lineEnd += 2
  else if (source[lineEnd] === '\n' || source[lineEnd] === '\r') lineEnd += 1

  return { start: lineStart, end: lineEnd }
}
