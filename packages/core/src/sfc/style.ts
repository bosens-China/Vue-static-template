import type { ParsedStyleBlock } from './parse.js'
import { buildScopedCssMatcher, type ScopedCssMatcher } from '../utils/css-match.js'

const NON_SCOPED_AT_RULES = new Set(
  '@keyframes @-webkit-keyframes @-moz-keyframes @font-face @property @counter-style @page'.split(
    ' ',
  ),
)

const DEEP_LIKE_PSEUDOS = [':deep', ':slotted'] as const
const ALL_SCOPED_PSEUDOS = [':deep', ':slotted', ':global'] as const

type PseudoCall = { name: string; start: number; open: number; close: number }

export interface CompiledStyleResult {
  css: string
  scopedMatcher: ScopedCssMatcher | null
}

export function compileStyles(styles: ParsedStyleBlock[], scopeAttr: string): string {
  return compileStylesWithMatcher(styles, scopeAttr).css
}

export function compileStylesWithMatcher(
  styles: ParsedStyleBlock[],
  scopeAttr: string,
): CompiledStyleResult {
  const chunks: string[] = []
  const subjects: string[] = []
  let hasScoped = false
  for (const block of styles) {
    const trimmed = block.content.trim()
    if (!trimmed) continue
    if (!block.scoped) chunks.push(trimmed)
    else {
      hasScoped = true
      chunks.push(scopeCss(trimmed, scopeAttr, false, subjects))
    }
  }
  return {
    css: chunks.join('\n\n'),
    scopedMatcher: hasScoped ? buildScopedCssMatcher(subjects) : null,
  }
}

function skipStringOrComment(input: string, i: number): number {
  const ch = input[i]!
  if (ch === '\\') return Math.min(input.length, i + 2)
  if (ch === '"' || ch === "'") {
    let j = i + 1
    while (j < input.length) {
      if (input[j] === '\\') j += 2
      else if (input[j] === ch) return j + 1
      else j++
    }
    return input.length
  }
  if (ch === '/' && input[i + 1] === '*') {
    const end = input.indexOf('*/', i + 2)
    return end === -1 ? input.length : end + 2
  }
  return -1
}

function scanTopLevel(
  input: string,
  from: number,
  onTopLevel: (ch: string, index: number) => number | boolean | void,
): number {
  let parenDepth = 0
  let bracketDepth = 0
  let i = from
  while (i < input.length) {
    const skipped = skipStringOrComment(input, i)
    if (skipped !== -1) {
      i = skipped
      continue
    }
    const ch = input[i]!
    if (ch === '[') bracketDepth++
    else if (ch === ']' && bracketDepth > 0) bracketDepth--
    else if (bracketDepth === 0) {
      if (ch === '(') parenDepth++
      else if (ch === ')' && parenDepth > 0) parenDepth--
      else if (parenDepth === 0) {
        const res = onTopLevel(ch, i)
        if (res === true) return i
        if (typeof res === 'number') {
          i = res
          continue
        }
      }
    }
    i++
  }
  return input.length
}

function findMatchingParen(input: string, openIdx: number): number {
  const end = scanTopLevel(input, openIdx + 1, (ch) => ch === ')')
  return end < input.length ? end : -1
}

export function scopeCss(
  css: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  let out = ''
  let i = 0
  const len = css.length

  while (i < len) {
    if (/\s/.test(css[i]!)) {
      out += css[i++]
      continue
    }
    if (css[i] === '/' && css[i + 1] === '*') {
      const sliceEnd = skipStringOrComment(css, i)
      out += css.slice(i, sliceEnd)
      i = sliceEnd
      continue
    }

    const headerStart = i
    let delim = ''
    i = scanTopLevel(css, headerStart, (ch) => {
      if (ch === '{' || ch === ';') {
        delim = ch
        return true
      }
    })
    const header = css.slice(headerStart, i)
    if (delim !== '{') {
      out += delim ? `${header};` : header
      if (!delim) break
      i++
      continue
    }

    const blockStart = i + 1
    let depth = 1
    i = blockStart
    while (i < len && depth > 0) {
      const skipped = skipStringOrComment(css, i)
      if (skipped !== -1) {
        i = skipped
        continue
      }
      if (css[i] === '{') depth++
      else if (css[i] === '}') depth--
      i++
    }

    const blockBody = css.slice(blockStart, depth === 0 ? i - 1 : i)
    const trimmedHeader = header.trim()
    if (trimmedHeader.startsWith('@')) {
      const atName = trimmedHeader.split(/[\s(]/)[0]!.toLowerCase()
      const body = NON_SCOPED_AT_RULES.has(atName)
        ? blockBody
        : scopeCss(blockBody, scopeAttr, insideRule, subjectsOut)
      out += `${header}{${body}}`
    } else {
      const scopedSelector = splitTopLevelCommas(header)
        .map((sel) => transformSingleSelector(sel, scopeAttr, insideRule, subjectsOut))
        .join(', ')
      out += `${scopedSelector}{${scopeCss(blockBody, scopeAttr, true, subjectsOut)}}`
    }
  }
  return out
}

function splitTopLevelCommas(input: string): string[] {
  const result: string[] = []
  let partStart = 0
  scanTopLevel(input, 0, (ch, i) => {
    if (ch === ',') {
      result.push(input.slice(partStart, i))
      partStart = i + 1
    }
  })
  if (partStart < input.length) result.push(input.slice(partStart))
  return result
}

function findTopLevelPseudoCall(
  input: string,
  names: readonly string[],
  fromIndex = 0,
): PseudoCall | null {
  let found: PseudoCall | null = null
  scanTopLevel(input, fromIndex, (ch, i) => {
    if (ch !== ':' || input[i - 1] === ':') return
    for (const name of names) {
      if (input.startsWith(`${name}(`, i)) {
        const open = i + name.length
        const close = findMatchingParen(input, open)
        if (close !== -1) {
          found = { name, start: i, open, close }
          return true
        }
      }
    }
  })
  return found
}

function unwrapPseudoCalls(input: string, names: readonly string[]): string {
  let out = ''
  let pos = 0
  while (pos < input.length) {
    const match = findTopLevelPseudoCall(input, names, pos)
    if (!match) return out + input.slice(pos)
    out += input.slice(pos, match.start)
    const inner = unwrapPseudoCalls(input.slice(match.open + 1, match.close).trim(), names)
    if (inner && match.name !== ':global' && out.length > 0 && !/[\s>+~]$/.test(out)) out += ' '
    out += inner
    pos = match.close + 1
  }
  return out
}

function splitSelectorSegments(selector: string): Array<{ sep: string; raw: string }> {
  const segments: Array<{ sep: string; raw: string }> = []
  let sep = ''
  let start = 0
  scanTopLevel(selector, 0, (ch, i) => {
    if (!/[\s>+~]/.test(ch)) return
    if (i > start) segments.push({ sep, raw: selector.slice(start, i) })
    let end = i + 1
    while (end < selector.length && /[\s>+~]/.test(selector[end]!)) end++
    sep = selector.slice(i, end)
    start = end
    return end
  })
  if (start < selector.length) segments.push({ sep, raw: selector.slice(start) })
  return segments
}

function isOnlyPseudos(input: string): boolean {
  if (!input.startsWith(':')) return false
  let i = 0
  while (i < input.length) {
    if (input[i++] !== ':') return false
    if (input[i] === ':') i++
    const nameStart = i
    while (i < input.length && /[a-zA-Z0-9_-]/.test(input[i]!)) i++
    if (i === nameStart) return false
    if (input[i] === '(') {
      const close = findMatchingParen(input, i)
      if (close === -1) return false
      i = close + 1
    }
  }
  return true
}

function transformGlobalSelector(
  trimmed: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): { selector: string; scoped: boolean } {
  const segments = splitSelectorSegments(trimmed).map((s) => {
    const calls: PseudoCall[] = []
    let rest = ''
    let pos = 0
    for (
      let m = findTopLevelPseudoCall(s.raw, [':global'], pos);
      m;
      m = findTopLevelPseudoCall(s.raw, [':global'], pos)
    ) {
      calls.push(m)
      rest += s.raw.slice(pos, m.start)
      pos = m.close + 1
    }
    const cleanRest = (rest + s.raw.slice(pos)).trim()
    return {
      ...s,
      calls,
      isPureGlobal: calls.length > 0 && (!cleanRest || isOnlyPseudos(cleanRest)),
    }
  })

  const unwrapG = (s: string): string => unwrapPseudoCalls(s, [':global'])
  const scope = (s: string): string => appendScopeToSubject(s, scopeAttr, insideRule, subjectsOut)
  let targetIdx = segments.length - 1
  while (targetIdx >= 0 && segments[targetIdx]!.isPureGlobal) targetIdx--
  if (targetIdx === -1) {
    return { selector: segments.map((s) => s.sep + unwrapG(s.raw)).join(''), scoped: false }
  }
  const selector = segments
    .map((s, idx) => {
      if (idx !== targetIdx) return s.sep + unwrapG(s.raw)
      if (s.calls.length === 0) return s.sep + scope(s.raw)
      const prefix = s.raw.slice(0, s.calls[0]!.start)
      if (prefix && !isOnlyPseudos(prefix)) {
        return s.sep + scope(prefix) + unwrapG(s.raw.slice(s.calls[0]!.start))
      }
      const lastEnd = s.calls[s.calls.length - 1]!.close + 1
      return s.sep + unwrapG(s.raw.slice(0, lastEnd)) + scope(s.raw.slice(lastEnd))
    })
    .join('')
  return { selector, scoped: true }
}

function transformSingleSelector(
  rawSelector: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  const trimmed = rawSelector.trim()
  if (!trimmed) return rawSelector

  const deepCall = findTopLevelPseudoCall(trimmed, DEEP_LIKE_PSEUDOS)
  if (deepCall) {
    const beforeTrimmed = trimmed.slice(0, deepCall.start).trim()
    const trailingComb =
      beforeTrimmed && /[>+~]$/.test(beforeTrimmed) ? beforeTrimmed.slice(-1) : ''
    const beforeCore = trailingComb ? beforeTrimmed.slice(0, -1).trim() : beforeTrimmed
    const combSuffix = trailingComb ? ` ${trailingComb}` : ''

    let scopedBefore: string
    if (!beforeCore) {
      if (!insideRule) subjectsOut?.push('*')
      scopedBefore = `${insideRule ? '&' : `[${scopeAttr}]`}${combSuffix}`
    } else if (findTopLevelPseudoCall(beforeCore, [':global'])) {
      const globalRes = transformGlobalSelector(beforeCore, scopeAttr, insideRule, subjectsOut)
      if (!globalRes.scoped && !insideRule) subjectsOut?.push('*')
      const fallback = globalRes.scoped ? '' : ` ${insideRule ? '&' : `[${scopeAttr}]`}`
      scopedBefore = `${globalRes.selector}${fallback}${combSuffix}`
    } else {
      scopedBefore = `${appendScopeToSubject(beforeCore, scopeAttr, insideRule, subjectsOut)}${combSuffix}`
    }

    const innerRaw = trimmed.slice(deepCall.open + 1, deepCall.close).trim()
    const rawAfter = trimmed.slice(deepCall.close + 1)
    const cleanAfter = unwrapPseudoCalls(rawAfter, ALL_SCOPED_PSEUDOS).replace(/^\s+/, ' ')
    const needsJoinSpace =
      cleanAfter.length > 0 && (rawAfter.startsWith(':deep(') || rawAfter.startsWith(':slotted('))
    const cleanInner = unwrapPseudoCalls(innerRaw, ALL_SCOPED_PSEUDOS)
    const innerParts = cleanInner ? splitTopLevelCommas(cleanInner) : ['']

    return innerParts
      .map((part) => {
        const p = part.trim()
        const tail = p + (p && needsJoinSpace ? ' ' : '') + cleanAfter
        return tail ? `${scopedBefore} ${tail}` : scopedBefore
      })
      .join(', ')
  }

  if (findTopLevelPseudoCall(trimmed, [':global'])) {
    return transformGlobalSelector(trimmed, scopeAttr, insideRule, subjectsOut).selector
  }
  return appendScopeToSubject(trimmed, scopeAttr, insideRule, subjectsOut)
}

function appendScopeToSubject(
  selector: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  let lastCombinatorIdx = -1
  scanTopLevel(selector, 0, (ch, i) => {
    if (/[\s>+~]/.test(ch)) lastCombinatorIdx = i
  })

  const prefix = lastCombinatorIdx === -1 ? '' : selector.slice(0, lastCombinatorIdx + 1)
  const subject = lastCombinatorIdx === -1 ? selector : selector.slice(lastCombinatorIdx + 1)
  if (!subject || (insideRule && subject.startsWith('&')) || subject.includes(`[${scopeAttr}]`)) {
    return selector
  }

  subjectsOut?.push(subject)
  const insertAt = scanTopLevel(subject, 0, (ch) => ch === ':')
  return prefix + subject.slice(0, insertAt) + `[${scopeAttr}]` + subject.slice(insertAt)
}
