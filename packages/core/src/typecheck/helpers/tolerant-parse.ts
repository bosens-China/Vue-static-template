import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Expression, Program } from 'oxc-parser'
import {
  NODE_TYPES,
  extractScriptGeneric,
  parseSfc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateRootNode,
} from '../../sfc/parse.js'
import { analyzeAstScope, parseJsExpression, parseScriptAst } from '../../utils/ast.js'
export { emitRawScriptBodyFallback, emitRawScriptImportsFallback } from './raw-script.js'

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

function hasVPreAttr(source: string): boolean {
  let i = 1
  const len = source.length
  while (i < len && !/[\s/>]/.test(source[i]!)) i++
  while (i < len) {
    while (i < len && /\s/.test(source[i]!)) i++
    const ch = source[i]
    if (ch === '>' || (ch === '/' && source[i + 1] === '>')) return false
    const start = i
    while (i < len && !/[\s=/>]/.test(source[i]!)) i++
    if (i === start) {
      i++
      continue
    }
    if (source.slice(start, i) === 'v-pre') return true
    while (i < len && /\s/.test(source[i]!)) i++
    if (source[i] === '=') {
      i++
      while (i < len && /\s/.test(source[i]!)) i++
      const quote = source[i]
      if (quote === '"' || quote === "'") {
        i++
        while (i < len && source[i] !== quote) i++
        if (i < len) i++
      } else {
        while (i < len && !/[\s/>]/.test(source[i]!)) i++
      }
    }
  }
  return false
}

function markVPreNodes(nodes: TemplateChildNode[]): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (hasVPreAttr(node.loc.source)) {
      node.isVPre = true
      continue
    }
    markVPreNodes(node.children)
  }
}

/**
 * Parse an SFC for virtual TS emission. In strict mode (`tolerant = false`),
 * delegates directly to `parseSfc()`. In editor tolerance mode (`tolerant = true`),
 * recovers `<script setup>` and any parsed template AST without throwing on
 * incomplete expressions or malformed template markup.
 */
export function parseSfcForTypecheck(
  source: string,
  filePath: string,
  tolerant: boolean,
): ParsedSfc {
  if (!tolerant) return parseSfc(source, filePath)

  let descriptor: ReturnType<typeof parseSfcRaw>['descriptor']
  try {
    descriptor = parseSfcRaw(source, { filename: filePath, pad: false }).descriptor
  } catch {
    return {
      filePath,
      source,
      templateAst: null,
      templateLineOffset: 0,
      scriptContent: null,
      scriptAst: null,
      scriptLineOffset: 0,
      styles: [],
    }
  }

  const scriptBlock = descriptor.scriptSetup
  let scriptContent: string | null = null
  let scriptAst: Program | null = null
  let scriptLineOffset = 0
  let scriptStartOffset: number | undefined
  let scriptGeneric: string | undefined

  if (scriptBlock) {
    scriptContent = scriptBlock.content
    scriptLineOffset = scriptBlock.loc.start.line - 1
    scriptStartOffset = scriptBlock.loc.start.offset
    scriptGeneric = extractScriptGeneric(scriptBlock.attrs)

    const tsParsed = parseScriptAst(scriptContent, false)
    if (!tsParsed.error) {
      scriptAst = tsParsed.program
    } else {
      const tsxParsed = parseScriptAst(scriptContent, true)
      if (!tsxParsed.error) scriptAst = tsxParsed.program
    }
  }

  const templateAst = descriptor.template?.ast
    ? (descriptor.template.ast as unknown as TemplateRootNode)
    : null
  if (templateAst) markVPreNodes(templateAst.children)
  const templateLineOffset = descriptor.template ? descriptor.template.loc.start.line - 1 : 0

  return {
    filePath,
    source,
    templateAst,
    templateLineOffset,
    scriptContent,
    scriptAst,
    scriptLineOffset,
    ...(scriptStartOffset !== undefined ? { scriptStartOffset } : {}),
    ...(scriptGeneric ? { scriptGeneric } : {}),
    styles: [],
  }
}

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

function scanTemplateChunk(text: string, startIdx: number, stack: DelimiterEntry[]): number {
  let i = startIdx
  const len = text.length
  while (i < len) {
    const ch = text[i]!
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '`') {
      return i + 1
    }
    if (ch === '$' && text[i + 1] === '{') {
      stack.push('tpl-expr')
      return i + 2
    }
    i++
  }
  return -1
}

/**
 * Checks whether an incomplete expression (one that already failed normal
 * `tryParseTemplateExpr`) is safe to embed verbatim inside a generated TS
 * wrapper (`void (...)`, `if (...)`, object prop). Tracks nested `${...}`
 * template literal depth and trailing `//` comments, returning any missing
 * closing delimiters to append unmapped, or `'skip'` for unclosed strings,
 * unclosed block comments, or unmatched closing delimiters.
 */
export function analyzeTolerantExpr(text: string): TolerantExprAnalysis {
  const stack: DelimiterEntry[] = []
  let needsTrailingNewline = false
  let i = 0
  const len = text.length

  while (i < len) {
    const ch = text[i]!
    const next = text[i + 1]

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
      continue
    }

    if (ch === '`') {
      const nextIdx = scanTemplateChunk(text, i + 1, stack)
      if (nextIdx === -1) return { status: 'skip' }
      i = nextIdx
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

    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(MATCHING_CLOSE[ch]!)
    } else if (ch === ')' || ch === ']') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return { status: 'skip' }
      }
      stack.pop()
    } else if (ch === '}') {
      const top = stack[stack.length - 1]
      if (top === '}') {
        stack.pop()
      } else if (top === 'tpl-expr') {
        stack.pop()
        const nextIdx = scanTemplateChunk(text, i + 1, stack)
        if (nextIdx === -1) return { status: 'skip' }
        i = nextIdx
        continue
      } else {
        return { status: 'skip' }
      }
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
