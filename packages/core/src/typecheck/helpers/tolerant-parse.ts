import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Program } from 'oxc-parser'
import {
  NODE_TYPES,
  extractScriptGeneric,
  parseSfc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateRootNode,
} from '../../sfc/parse.js'
import { analyzeAstScope, parseJsExpression, parseScriptAst } from '../../utils/ast.js'
import type { VirtualTsBuilder } from '../types.js'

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

export type TolerantExprAnalysis = { status: 'ok'; closingSuffix: string } | { status: 'skip' }

const MATCHING_CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}' }

/**
 * Checks whether an incomplete expression is safe to embed verbatim inside a
 * generated TS wrapper (`void (...)`, `if (...)`, object prop). Returns any
 * missing closing delimiters to append unmapped, or `'skip'` for unclosed
 * strings/comments or excess closing delimiters that would corrupt surrounding code.
 */
export function analyzeTolerantExpr(text: string): TolerantExprAnalysis {
  const stack: string[] = []
  let i = 0
  const len = text.length

  while (i < len) {
    const ch = text[i]!
    const next = text[i + 1]

    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      i++
      let closed = false
      while (i < len) {
        const c = text[i]!
        if (c === '\\') {
          i += 2
          continue
        }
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

    if (ch === '/' && next === '/') {
      i += 2
      while (i < len && text[i] !== '\n') i++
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
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return { status: 'skip' }
      }
      stack.pop()
    }
    i++
  }

  let closingSuffix = ''
  for (let k = stack.length - 1; k >= 0; k--) {
    closingSuffix += stack[k]!
  }
  return { status: 'ok', closingSuffix }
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
    const candidate =
      analysis.status === 'ok' && analysis.closingSuffix
        ? `${stripped}${analysis.closingSuffix}`
        : stripped
    try {
      const parsed = parseJsExpression(candidate)
      for (const id of analyzeAstScope(parsed.expr).globals) out.add(id)
      return
    } catch {
      // Fall through to lightweight identifier token scan.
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

/**
 * Fallback emitter used only in `tolerant: true` mode when `<script setup>`
 * itself has a transient syntax error (e.g. user is typing `const x = user.`).
 * Hoists leading single-line `import` statements to module scope and keeps the
 * rest inside `function __vstSetup()` with exact 1:1 source mappings.
 */
export function emitRawScriptImportsFallback(
  scriptContent: string,
  baseOffset: number,
  topBuilder: VirtualTsBuilder,
): Set<number> {
  const hoistedLines = new Set<number>()
  let offset = 0
  let lineIdx = 0
  const lines = scriptContent.split('\n')
  for (const line of lines) {
    const lineLen = line.length
    if (/^\s*import\b/.test(line) && /\bfrom\s*['"][^'"]+['"]/.test(line)) {
      hoistedLines.add(lineIdx)
      if (lineLen > 0) {
        topBuilder.appendMapped(line, baseOffset + offset, baseOffset + offset + lineLen, 'script')
      }
      topBuilder.appendLine()
    }
    offset += lineLen + 1
    lineIdx++
  }
  return hoistedLines
}

export function emitRawScriptBodyFallback(
  scriptContent: string,
  baseOffset: number,
  hoistedLines: ReadonlySet<number>,
  bodyBuilder: VirtualTsBuilder,
): void {
  let offset = 0
  let lineIdx = 0
  const lines = scriptContent.split('\n')
  for (const line of lines) {
    const lineLen = line.length
    if (!hoistedLines.has(lineIdx)) {
      bodyBuilder.append('  ')
      if (lineLen > 0) {
        bodyBuilder.appendMapped(line, baseOffset + offset, baseOffset + offset + lineLen, 'script')
      }
      bodyBuilder.appendLine()
    }
    offset += lineLen + 1
    lineIdx++
  }
}
