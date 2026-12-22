import { COMPILE_TIME_ONLY_SYMBOLS } from '@vue-static-template/core'
import {
  expandToWholeLineIfAlone,
  getLineIndent,
  hasJsComment,
  skipJsString,
  type TextRange,
} from './text-utils.js'

const REACTIVITY_RUNTIME_SYMBOLS: ReadonlySet<string> = new Set([
  'ref',
  'shallowRef',
  'computed',
  'effect',
  'nextTick',
  'watch',
  'watchEffect',
  'isRef',
  'unref',
  'toValue',
])

const GLOBAL_ONLY_MACROS: ReadonlySet<string> = new Set([
  'defineProps',
  'defineEmits',
  'defineSlots',
])

export const FRAMEWORK_SUPPORTED_SYMBOLS: ReadonlySet<string> = new Set([
  ...REACTIVITY_RUNTIME_SYMBOLS,
  ...[...COMPILE_TIME_ONLY_SYMBOLS].filter((sym) => !GLOBAL_ONLY_MACROS.has(sym)),
])

interface ParsedNamedSpecifier {
  isType: boolean
  imported: string
  local: string
  raw: string
  start: number
  end: number
}

interface ParsedImportStatement {
  range: TextRange
  defaultBinding: string | null
  namespaceBinding: string | null
  named: ParsedNamedSpecifier[]
  quote: "'" | '"'
  source: string
  hasSemicolon: boolean
}

function splitTopLevelCommas(
  text: string,
  baseOffset: number,
): Array<{ text: string; start: number; end: number }> {
  const parts: Array<{ text: string; start: number; end: number }> = []
  let start = 0
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === "'" || ch === '"') {
      i = skipJsString(text, i)
      continue
    }
    if (ch === ',') {
      parts.push({ text: text.slice(start, i), start: baseOffset + start, end: baseOffset + i })
      start = i + 1
    }
    i++
  }
  parts.push({ text: text.slice(start), start: baseOffset + start, end: baseOffset + text.length })
  return parts
}

function parseNamedSpecifier(rawPart: string, start: number): ParsedNamedSpecifier | null {
  const leadingWs = rawPart.length - rawPart.trimStart().length
  const trimmed = rawPart.trim()
  if (!trimmed) return null
  const specStart = start + leadingWs
  const specEnd = specStart + trimmed.length

  const match =
    /^(type\s+)?(?:([A-Za-z_$][\w$]*)|(['"])([^'"]+)\3)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(
      trimmed,
    )
  if (!match) return null

  const isType = Boolean(match[1])
  const imported = match[2] ?? match[4] ?? ''
  const local = match[5] ?? imported
  if (!imported) return null

  return {
    isType,
    imported,
    local,
    raw: trimmed,
    start: specStart,
    end: specEnd,
  }
}

export function parseImportStatementAt(
  source: string,
  start: number,
): ParsedImportStatement | null {
  if (!source.startsWith('import', start)) return null
  const afterKw = source[start + 6]
  if (afterKw !== ' ' && afterKw !== '\t' && afterKw !== '{' && afterKw !== '*') return null

  let i = start + 6
  while (i < source.length && /\s/.test(source[i]!)) i++
  // Bail on `import type ...` or side-effect `import 'vue'`
  if (source.startsWith('type', i) && /\s|\{/.test(source[i + 4] ?? '')) return null
  if (source[i] === "'" || source[i] === '"') return null

  // Parse clause up to top-level `from`
  let braceDepth = 0
  let clauseEnd = -1
  let scan = i
  while (scan < source.length) {
    const ch = source[scan]
    if (ch === "'" || ch === '"') {
      scan = skipJsString(source, scan)
      continue
    }
    if (ch === '/' && (source[scan + 1] === '/' || source[scan + 1] === '*')) return null
    if (ch === '{') braceDepth++
    else if (ch === '}') braceDepth--
    else if (
      braceDepth === 0 &&
      source.startsWith('from', scan) &&
      (scan === 0 || /[\s}]/.test(source[scan - 1]!)) &&
      /[\s'"]/.test(source[scan + 4] ?? '')
    ) {
      clauseEnd = scan
      break
    }
    scan++
  }
  if (clauseEnd === -1) return null

  const clause = source.slice(i, clauseEnd).trim()
  if (!clause || hasJsComment(clause)) return null

  let quotePos = clauseEnd + 4
  while (quotePos < source.length && /\s/.test(source[quotePos]!)) quotePos++
  const quote = source[quotePos]
  if (quote !== "'" && quote !== '"') return null
  const srcEndQuote = skipJsString(source, quotePos) - 1
  if (srcEndQuote <= quotePos || source[srcEndQuote] !== quote) return null

  const moduleSource = source.slice(quotePos + 1, srcEndQuote)
  let end = srcEndQuote + 1
  let hasSemicolon = false
  let semiPos = end
  while (semiPos < source.length && (source[semiPos] === ' ' || source[semiPos] === '\t')) {
    semiPos++
  }
  if (source[semiPos] === ';') {
    hasSemicolon = true
    end = semiPos + 1
  }

  let defaultBinding: string | null = null
  let namespaceBinding: string | null = null
  const named: ParsedNamedSpecifier[] = []

  const clauseAbsStart = source.indexOf(clause, i)
  const braceStart = clause.indexOf('{')
  const beforeBrace = braceStart >= 0 ? clause.slice(0, braceStart).trim() : clause
  if (beforeBrace) {
    const cleaned = beforeBrace.replace(/,\s*$/, '').trim()
    if (cleaned.startsWith('*')) {
      const nsMatch = /^\*\s+as\s+([A-Za-z_$][\w$]*)$/.exec(cleaned)
      if (!nsMatch) return null
      namespaceBinding = nsMatch[1]!
    } else if (/^[A-Za-z_$][\w$]*$/.test(cleaned)) {
      defaultBinding = cleaned
    } else {
      return null
    }
  }

  if (braceStart >= 0) {
    const braceEnd = clause.lastIndexOf('}')
    if (braceEnd <= braceStart) return null
    const inner = clause.slice(braceStart + 1, braceEnd)
    const parts = splitTopLevelCommas(inner, clauseAbsStart + braceStart + 1)
    for (const part of parts) {
      if (!part.text.trim()) continue
      const spec = parseNamedSpecifier(part.text, part.start)
      if (!spec) return null
      named.push(spec)
    }
  }

  return {
    range: { start, end },
    defaultBinding,
    namespaceBinding,
    named,
    quote,
    source: moduleSource,
    hasSemicolon,
  }
}

export function buildVueImportFix(
  source: string,
  offset: number,
  targetPackage: string,
): { range: TextRange; replacement: string | null } {
  const parsed = parseImportStatementAt(source, offset)
  if (!parsed || parsed.source !== 'vue') {
    return { range: { start: offset, end: offset + 1 }, replacement: null }
  }

  const moveToFramework: ParsedNamedSpecifier[] = []
  const keepInVue: ParsedNamedSpecifier[] = []

  for (const spec of parsed.named) {
    const isSupportedNonAliased =
      !spec.isType && spec.imported === spec.local && FRAMEWORK_SUPPORTED_SYMBOLS.has(spec.imported)
    if (isSupportedNonAliased) {
      moveToFramework.push(spec)
    } else {
      keepInVue.push(spec)
    }
  }

  if (moveToFramework.length === 0) {
    return { range: parsed.range, replacement: null }
  }

  const semi = parsed.hasSemicolon ? ';' : ''
  const indent = getLineIndent(source, parsed.range.start)
  const lines: string[] = []
  const q = parsed.quote

  lines.push(
    `import { ${moveToFramework.map((s) => s.raw).join(', ')} } from ${q}${targetPackage}${q}${semi}`,
  )

  const hasVueRuntimeLeft =
    parsed.defaultBinding !== null ||
    parsed.namespaceBinding !== null ||
    keepInVue.some((s) => !s.isType)

  if (hasVueRuntimeLeft) {
    const parts: string[] = []
    if (parsed.defaultBinding) parts.push(parsed.defaultBinding)
    if (parsed.namespaceBinding) parts.push(`* as ${parsed.namespaceBinding}`)
    if (keepInVue.length > 0) parts.push(`{ ${keepInVue.map((s) => s.raw).join(', ')} }`)
    lines.push(`import ${parts.join(', ')} from ${q}vue${q}${semi}`)
  } else if (keepInVue.length > 0) {
    const typeNames = keepInVue.map((s) => s.raw.replace(/^type\s+/, ''))
    lines.push(`import type { ${typeNames.join(', ')} } from ${q}vue${q}${semi}`)
  }

  return {
    range: parsed.range,
    replacement: lines.join(`\n${indent}`),
  }
}

export function buildRemoveNamedImportFix(
  source: string,
  importStart: number,
  importEnd: number,
  symbol: string,
): { range: TextRange; replacement: string; specRange: TextRange } | null {
  const parsed = parseImportStatementAt(source, importStart)
  if (!parsed) {
    return null
  }
  const idx = parsed.named.findIndex((s) => !s.isType && s.imported === symbol)
  if (idx === -1) return null

  const target = parsed.named[idx]!
  const specRange: TextRange = { start: target.start, end: target.end }
  const remaining = parsed.named.filter((_, i) => i !== idx)

  if (
    parsed.defaultBinding === null &&
    parsed.namespaceBinding === null &&
    remaining.length === 0
  ) {
    return {
      range: expandToWholeLineIfAlone(source, {
        start: importStart,
        end: Math.max(importEnd, parsed.range.end),
      }),
      replacement: '',
      specRange,
    }
  }

  const semi = parsed.hasSemicolon ? ';' : ''
  const q = parsed.quote
  const parts: string[] = []
  if (parsed.defaultBinding) parts.push(parsed.defaultBinding)
  if (parsed.namespaceBinding) parts.push(`* as ${parsed.namespaceBinding}`)
  if (remaining.length > 0) parts.push(`{ ${remaining.map((s) => s.raw).join(', ')} }`)

  return {
    range: parsed.range,
    replacement: `import ${parts.join(', ')} from ${q}${parsed.source}${q}${semi}`,
    specRange,
  }
}
