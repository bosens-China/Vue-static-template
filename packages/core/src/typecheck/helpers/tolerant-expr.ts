import type { Expression } from 'oxc-parser'
import { analyzeAstScope, parseJsExpression } from '../../utils/ast.js'

const JS_KEYWORDS = new Set([
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'with',
  'yield',
])

/** Keywords after which a `/` token begins a regex literal rather than division. */
const REGEX_BEFORE_KEYWORDS = new Set([
  'await',
  'case',
  'delete',
  'do',
  'else',
  'in',
  'instanceof',
  'new',
  'of',
  'return',
  'throw',
  'typeof',
  'void',
  'yield',
])

const IDENT_START_RE = /[A-Za-z_$]/
const IDENT_CONT_RE = /[A-Za-z0-9_$]/
const NUMBER_CONT_RE = /[0-9A-Fa-fXxBbOo_.eEn]/

export interface ParsedTemplateExpr {
  expr: Expression
  offsetShift: number
  needsTrailingNewline: boolean
}

/**
 * Fast-path JS/TS expression validation via the active Oxc/Babel parser.
 * Also handles valid multiline expressions ending with a `//` single-line
 * comment by retrying with a trailing `\n` inside `(...)`.
 */
export function tryParseTemplateExpr(text: string): ParsedTemplateExpr | null {
  try {
    const parsed = parseJsExpression(text)
    return { ...parsed, needsTrailingNewline: false }
  } catch {
    if (!text.includes('//')) return null
    try {
      const parsed = parseJsExpression(`${text}\n`)
      return { ...parsed, needsTrailingNewline: true }
    } catch {
      return null
    }
  }
}

export type TolerantExprAnalysis =
  | { status: 'ok'; closingSuffix: string; needsTrailingNewline: boolean }
  | { status: 'skip' }

type DelimiterEntry = ')' | ']' | '}' | 'tpl-expr'

const MATCHING_CLOSE: Record<string, ')' | ']' | '}'> = { '(': ')', '[': ']', '{': '}' }

function scanTemplateChunk(
  text: string,
  startIdx: number,
  stack: DelimiterEntry[],
): { nextIdx: number; enteredExpr: boolean } | null {
  let i = startIdx
  const len = text.length
  while (i < len) {
    const ch = text[i]!
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '`') {
      return { nextIdx: i + 1, enteredExpr: false }
    }
    if (ch === '$' && text[i + 1] === '{') {
      stack.push('tpl-expr')
      return { nextIdx: i + 2, enteredExpr: true }
    }
    i++
  }
  return null
}

function scanRegexLiteral(text: string, startIdx: number): number {
  let i = startIdx
  const len = text.length
  let inCharClass = false
  while (i < len) {
    const c = text[i]!
    if (c === '\\') {
      if (i + 1 >= len || text[i + 1] === '\n' || text[i + 1] === '\r') return -1
      i += 2
      continue
    }
    if (c === '\n' || c === '\r') return -1
    if (c === '[') {
      inCharClass = true
      i++
      continue
    }
    if (c === ']' && inCharClass) {
      inCharClass = false
      i++
      continue
    }
    if (c === '/' && !inCharClass) {
      i++
      while (i < len && /[a-zA-Z]/.test(text[i]!)) i++
      return i
    }
    i++
  }
  return -1
}

/**
 * Checks whether an incomplete expression (one that already failed normal
 * `tryParseTemplateExpr`) is safe to embed verbatim inside a generated TS
 * wrapper (`void (...)`, `if (...)`, object prop). Tracks nested `${...}`
 * template literal depth, regex literals (including `[...]` character classes
 * and `\/` escapes), and trailing `//` comments, returning any missing closing
 * delimiters to append unmapped, or `'skip'` for unclosed strings/regexes,
 * unclosed block comments, or unmatched closing delimiters.
 */
export function analyzeTolerantExpr(text: string): TolerantExprAnalysis {
  const stack: DelimiterEntry[] = []
  let needsTrailingNewline = false
  let canStartRegex = true
  let prevWasDot = false
  let i = 0
  const len = text.length

  while (i < len) {
    const ch = text[i]!
    const next = text[i + 1]

    if (/\s/.test(ch)) {
      i++
      continue
    }

    if (ch === "'" || ch === '"') {
      const quote = ch
      i++
      let closed = false
      while (i < len) {
        const c = text[i]!
        if (c === '\\') {
          i += 2
          continue
        }
        if (c === '\n' || c === '\r') return { status: 'skip' }
        if (c === quote) {
          i++
          closed = true
          break
        }
        i++
      }
      if (!closed) return { status: 'skip' }
      canStartRegex = false
      prevWasDot = false
      continue
    }

    if (ch === '`') {
      const chunk = scanTemplateChunk(text, i + 1, stack)
      if (!chunk) return { status: 'skip' }
      i = chunk.nextIdx
      canStartRegex = chunk.enteredExpr
      prevWasDot = false
      continue
    }

    if (ch === '/' && next === '/') {
      i += 2
      while (i < len && text[i] !== '\n') i++
      if (i === len) needsTrailingNewline = true
      continue
    }

    if (ch === '/' && next === '*') {
      i += 2
      let closed = false
      while (i < len - 1) {
        if (text[i] === '*' && text[i + 1] === '/') {
          i += 2
          closed = true
          break
        }
        i++
      }
      if (!closed) return { status: 'skip' }
      continue
    }

    if (ch === '/') {
      if (canStartRegex) {
        const nextIdx = scanRegexLiteral(text, i + 1)
        if (nextIdx === -1) return { status: 'skip' }
        i = nextIdx
        canStartRegex = false
      } else {
        i += next === '=' ? 2 : 1
        canStartRegex = true
      }
      prevWasDot = false
      continue
    }

    if (IDENT_START_RE.test(ch)) {
      const start = i
      i++
      while (i < len && IDENT_CONT_RE.test(text[i]!)) i++
      const word = text.slice(start, i)
      canStartRegex = !prevWasDot && REGEX_BEFORE_KEYWORDS.has(word)
      prevWasDot = false
      continue
    }

    if (/[0-9]/.test(ch) || (ch === '.' && next !== undefined && /[0-9]/.test(next))) {
      i++
      while (i < len && NUMBER_CONT_RE.test(text[i]!)) {
        if ((text[i] === 'e' || text[i] === 'E') && (text[i + 1] === '+' || text[i + 1] === '-')) {
          i += 2
          continue
        }
        i++
      }
      canStartRegex = false
      prevWasDot = false
      continue
    }

    if (ch === '.' && next === '.' && text[i + 2] === '.') {
      i += 3
      canStartRegex = true
      prevWasDot = false
      continue
    }

    if (ch === '.') {
      i++
      canStartRegex = false
      prevWasDot = true
      continue
    }

    if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      i += 2
      prevWasDot = false
      continue
    }

    prevWasDot = false
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(MATCHING_CLOSE[ch]!)
      canStartRegex = true
    } else if (ch === ')' || ch === ']') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return { status: 'skip' }
      }
      stack.pop()
      canStartRegex = false
    } else if (ch === '}') {
      const top = stack[stack.length - 1]
      if (top === '}') {
        stack.pop()
        canStartRegex = false
      } else if (top === 'tpl-expr') {
        stack.pop()
        const chunk = scanTemplateChunk(text, i + 1, stack)
        if (!chunk) return { status: 'skip' }
        i = chunk.nextIdx
        canStartRegex = chunk.enteredExpr
        continue
      } else {
        return { status: 'skip' }
      }
    } else {
      canStartRegex = true
    }
    i++
  }

  let closingSuffix = ''
  for (let k = stack.length - 1; k >= 0; k--) {
    const entry = stack[k]!
    closingSuffix += entry === 'tpl-expr' ? '}`' : entry
  }
  return { status: 'ok', closingSuffix, needsTrailingNewline }
}

/**
 * Extracts free identifier names from an incomplete template expression (such as
 * `user.`, `cfg?.`, or `fn(item.`) so refs and props remain unwrapped/exposed
 * in the generated template block for accurate editor completions.
 */
export function extractTolerantExprGlobals(raw: string, out: Set<string>): void {
  const trimmed = raw.trim()
  if (!trimmed) return

  const stripped = trimmed.replace(/(?:\?\.|\.)\s*$/, '').trim()
  if (stripped) {
    const analysis = analyzeTolerantExpr(stripped)
    const nl = analysis.status === 'ok' && analysis.needsTrailingNewline ? '\n' : ''
    const suffix = analysis.status === 'ok' ? analysis.closingSuffix : ''
    const candidate = `${stripped}${nl}${suffix}`
    const parsed = tryParseTemplateExpr(candidate)
    if (parsed) {
      for (const id of analyzeAstScope(parsed.expr).globals) out.add(id)
      return
    }
  }

  // Strip string literals before scanning so quoted words are not mistaken for refs.
  const withoutStrings = trimmed.replace(
    /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g,
    ' ',
  )
  const re = /(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)/g
  let match = re.exec(withoutStrings)
  while (match) {
    const ident = match[1]!
    if (!JS_KEYWORDS.has(ident)) out.add(ident)
    match = re.exec(withoutStrings)
  }
}
