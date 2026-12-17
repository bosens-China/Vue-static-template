import type { ParsedStyleBlock } from './parse.js'
import { buildScopedCssMatcher, type ScopedCssMatcher } from '../utils/css-match.js'

const NON_SCOPED_AT_RULES = new Set([
  '@keyframes',
  '@-webkit-keyframes',
  '@-moz-keyframes',
  '@font-face',
  '@property',
  '@counter-style',
  '@page',
])

const NESTING_AT_RULES = new Set([
  '@media',
  '@supports',
  '@container',
  '@layer',
  '@scope',
  '@document',
])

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
    if (!block.scoped) {
      chunks.push(trimmed)
    } else {
      hasScoped = true
      chunks.push(scopeCss(trimmed, scopeAttr, false, subjects))
    }
  }

  return {
    css: chunks.join('\n\n'),
    scopedMatcher: hasScoped ? buildScopedCssMatcher(subjects) : null,
  }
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
    // Preserve whitespace
    if (/\s/.test(css[i]!)) {
      out += css[i]
      i++
      continue
    }

    // Preserve comments
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      const sliceEnd = end === -1 ? len : end + 2
      out += css.slice(i, sliceEnd)
      i = sliceEnd
      continue
    }

    // Read until `{` or `;` at current brace level
    const headerStart = i
    let delim = ''
    let parenDepth = 0
    let bracketDepth = 0
    let quote: string | null = null

    while (i < len) {
      const ch = css[i]!
      if (quote) {
        if (ch === '\\') {
          i += 2
          continue
        }
        if (ch === quote) {
          quote = null
        }
        i++
        continue
      }
      if (ch === '"' || ch === "'") {
        quote = ch
        i++
        continue
      }
      if (ch === '/' && css[i + 1] === '*') {
        const end = css.indexOf('*/', i + 2)
        i = end === -1 ? len : end + 2
        continue
      }
      if (ch === '(') parenDepth++
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1)
      else if (ch === '[') bracketDepth++
      else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
      else if (parenDepth === 0 && bracketDepth === 0 && (ch === '{' || ch === ';')) {
        delim = ch
        break
      }
      i++
    }

    const header = css.slice(headerStart, i)

    if (delim === ';') {
      // Declaration or statement at-rule (@import, @charset, etc.)
      out += header + ';'
      i++
      continue
    }

    if (delim === '') {
      out += header
      break
    }

    // Found '{', find matching '}'
    const blockStart = i + 1
    let depth = 1
    i = blockStart
    quote = null
    while (i < len && depth > 0) {
      const ch = css[i]!
      if (quote) {
        if (ch === '\\') {
          i += 2
          continue
        }
        if (ch === quote) {
          quote = null
        }
        i++
        continue
      }
      if (ch === '"' || ch === "'") {
        quote = ch
        i++
        continue
      }
      if (ch === '/' && css[i + 1] === '*') {
        const end = css.indexOf('*/', i + 2)
        i = end === -1 ? len : end + 2
        continue
      }
      if (ch === '{') depth++
      else if (ch === '}') depth--
      i++
    }

    const blockBody = css.slice(blockStart, depth === 0 ? i - 1 : i)
    const trimmedHeader = header.trim()

    if (trimmedHeader.startsWith('@')) {
      const atName = trimmedHeader.split(/[\s(]/)[0]!.toLowerCase()
      if (NON_SCOPED_AT_RULES.has(atName)) {
        out += `${header}{${blockBody}}`
      } else if (NESTING_AT_RULES.has(atName) || trimmedHeader.startsWith('@starting-style')) {
        out += `${header}{${scopeCss(blockBody, scopeAttr, insideRule, subjectsOut)}}`
      } else {
        out += `${header}{${scopeCss(blockBody, scopeAttr, insideRule, subjectsOut)}}`
      }
    } else {
      const scopedSelector = transformSelectorList(header, scopeAttr, insideRule, subjectsOut)
      const scopedBody = scopeCss(blockBody, scopeAttr, true, subjectsOut)
      out += `${scopedSelector}{${scopedBody}}`
    }
  }

  return out
}

function transformSelectorList(
  selectorList: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  const parts = splitTopLevelCommas(selectorList)
  return parts
    .map((sel) => transformSingleSelector(sel, scopeAttr, insideRule, subjectsOut))
    .join(', ')
}

function splitTopLevelCommas(input: string): string[] {
  const result: string[] = []
  let current = ''
  let parenDepth = 0
  let bracketDepth = 0
  let quote: string | null = null

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!
    if (quote) {
      current += ch
      if (ch === '\\' && i + 1 < input.length) {
        current += input[++i]
      } else if (ch === quote) {
        quote = null
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
      continue
    }
    if (ch === '(') parenDepth++
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1)
    else if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      result.push(current)
      current = ''
      continue
    }
    current += ch
  }

  if (current) {
    result.push(current)
  }
  return result
}

function transformSingleSelector(
  rawSelector: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  const trimmed = rawSelector.trim()
  if (!trimmed) {
    return rawSelector
  }

  // Handle :global(...)
  if (trimmed.startsWith(':global(') && trimmed.endsWith(')')) {
    return trimmed.slice(':global('.length, -1).trim()
  }

  // Handle :deep(...)
  const deepMatch = /:deep\(([^)]+)\)/.exec(trimmed)
  if (deepMatch) {
    const before = trimmed.slice(0, deepMatch.index).trim()
    const inner = deepMatch[1]!.trim()
    const after = trimmed.slice(deepMatch.index + deepMatch[0].length).trim()
    if (!before && subjectsOut) {
      subjectsOut.push('*')
    }
    const scopedBefore = before
      ? appendScopeToSubject(before, scopeAttr, insideRule, subjectsOut)
      : `[${scopeAttr}]`
    return [scopedBefore, inner, after].filter(Boolean).join(' ')
  }

  return appendScopeToSubject(trimmed, scopeAttr, insideRule, subjectsOut)
}

function appendScopeToSubject(
  selector: string,
  scopeAttr: string,
  insideRule: boolean,
  subjectsOut?: string[],
): string {
  // Split into tokens separated by combinators (space, >, +, ~) at top level
  // Look at the last compound selector:
  // If inside a nested rule and the last compound selector starts with `&` (e.g. `&:hover`, `&.active`),
  // `&` already carries `[data-v-xxx]` from the outer rule, so keep it as-is!
  let lastCombinatorIdx = -1
  let parenDepth = 0
  let bracketDepth = 0
  let quote: string | null = null

  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]!
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '(') parenDepth++
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1)
    else if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (parenDepth === 0 && bracketDepth === 0 && /[\s>+~]/.test(ch)) {
      lastCombinatorIdx = i
    }
  }

  const prefix = lastCombinatorIdx === -1 ? '' : selector.slice(0, lastCombinatorIdx + 1)
  const subject = lastCombinatorIdx === -1 ? selector : selector.slice(lastCombinatorIdx + 1)

  if (!subject) {
    return selector
  }

  if (insideRule && subject.startsWith('&')) {
    return selector
  }

  if (subject.includes(`[${scopeAttr}]`)) {
    return selector
  }

  if (subjectsOut) {
    subjectsOut.push(subject)
  }

  // Insert `[data-v-xxx]` before any pseudo-element (::) or pseudo-class (:) in the subject
  let insertAt = subject.length
  parenDepth = 0
  bracketDepth = 0
  quote = null
  for (let i = 0; i < subject.length; i++) {
    const ch = subject[i]!
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '(') parenDepth++
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1)
    else if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (parenDepth === 0 && bracketDepth === 0 && ch === ':') {
      insertAt = i
      break
    }
  }

  const scopedSubject = subject.slice(0, insertAt) + `[${scopeAttr}]` + subject.slice(insertAt)
  return prefix + scopedSubject
}
