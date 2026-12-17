import { NODE_TYPES, type TemplateElementNode } from '../sfc/parse.js'

export interface ScopedSubjectRule {
  tag: string | null
  classes: string[]
  ids: string[]
  attrs: string[]
}

export interface ScopedCssMatcher {
  matchAll: boolean
  rules: ScopedSubjectRule[]
}

export interface ElementMatchInput {
  tag: string
  classes: ReadonlySet<string>
  id: string | null
  attrNames: ReadonlySet<string>
  hasDynamicClass: boolean
  hasDynamicId: boolean
  hasDynamicAttr: boolean
}

export function buildScopedCssMatcher(subjects: readonly string[]): ScopedCssMatcher {
  if (subjects.length === 0) {
    return { matchAll: false, rules: [] }
  }

  const rules: ScopedSubjectRule[] = []
  for (const raw of subjects) {
    const parsed = parseSubjectRule(raw)
    if (parsed === 'MATCH_ALL') {
      return { matchAll: true, rules: [] }
    }
    if (parsed) {
      rules.push(parsed)
    }
  }
  return { matchAll: false, rules }
}

export function elementMatchesScopedCss(
  matcher: ScopedCssMatcher | null,
  el: ElementMatchInput,
): boolean {
  if (!matcher) return false
  if (matcher.matchAll) return true
  if (matcher.rules.length === 0) return false

  const tagLower = el.tag.toLowerCase()
  for (const rule of matcher.rules) {
    if (rule.tag !== null && rule.tag !== tagLower) continue
    if (!el.hasDynamicClass && rule.classes.some((c) => !el.classes.has(c))) continue
    if (!el.hasDynamicId && rule.ids.some((id) => el.id !== id)) continue
    if (!el.hasDynamicAttr && rule.attrs.some((a) => !el.attrNames.has(a))) continue
    return true
  }
  return false
}

function parseSubjectRule(rawSubject: string): ScopedSubjectRule | 'MATCH_ALL' | null {
  const trimmed = rawSubject.trim()
  if (!trimmed) return null

  // Strip pseudo-classes / pseudo-elements at top level (e.g. `:hover`, `::before`, `:nth-child(2n)`)
  const base = stripTopLevelPseudos(trimmed)
  if (!base) {
    // Bare pseudo selector like `:hover` or `:is(...)` -> safely fall back to matching all
    return 'MATCH_ALL'
  }

  if (base === '*' || base.includes('*') || base.includes('&')) {
    return 'MATCH_ALL'
  }

  let tag: string | null = null
  const classes: string[] = []
  const ids: string[] = []
  const attrs: string[] = []

  let i = 0
  const len = base.length

  // Optional leading tag name
  if (i < len && /[a-zA-Z]/.test(base[i]!)) {
    const start = i
    while (i < len && /[a-zA-Z0-9_-]/.test(base[i]!)) i++
    tag = base.slice(start, i).toLowerCase()
  }

  while (i < len) {
    const ch = base[i]!
    if (ch === '.') {
      i++
      const start = i
      while (i < len && !/[\s.#[\]:]/.test(base[i]!)) {
        if (base[i] === '\\' && i + 1 < len) i += 2
        else i++
      }
      const cls = base.slice(start, i).replace(/\\/g, '')
      if (!cls) return 'MATCH_ALL'
      classes.push(cls)
      continue
    }

    if (ch === '#') {
      i++
      const start = i
      while (i < len && !/[\s.#[\]:]/.test(base[i]!)) {
        if (base[i] === '\\' && i + 1 < len) i += 2
        else i++
      }
      const id = base.slice(start, i).replace(/\\/g, '')
      if (!id) return 'MATCH_ALL'
      ids.push(id)
      continue
    }

    if (ch === '[') {
      const close = findClosingBracket(base, i)
      if (close === -1) return 'MATCH_ALL'
      const inner = base.slice(i + 1, close).trim()
      const attrMatch = /^([a-zA-Z0-9_:-]+)/.exec(inner)
      if (!attrMatch) return 'MATCH_ALL'
      const attrName = attrMatch[1]!.toLowerCase()
      if (!attrName.startsWith('data-v-')) {
        attrs.push(attrName)
      }
      i = close + 1
      continue
    }

    // Any unrecognized selector token -> safe fallback
    return 'MATCH_ALL'
  }

  if (tag === null && classes.length === 0 && ids.length === 0 && attrs.length === 0) {
    return 'MATCH_ALL'
  }

  return { tag, classes, ids, attrs }
}

function stripTopLevelPseudos(selector: string): string {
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
    if (ch === '[') bracketDepth++
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (bracketDepth === 0 && ch === ':') {
      return selector.slice(0, i).trim()
    }
  }
  return selector.trim()
}

function findClosingBracket(input: string, openIdx: number): number {
  let quote: string | null = null
  for (let i = openIdx + 1; i < input.length; i++) {
    const ch = input[i]!
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === ']') return i
  }
  return -1
}

export function shouldScopeTemplateElement(
  el: TemplateElementNode,
  matcher: ScopedCssMatcher | null,
): boolean {
  if (!matcher) return false
  if (matcher.matchAll) return true
  const classes = new Set<string>()
  let id: string | null = null
  const attrNames = new Set<string>()
  let hasDynamicClass = false
  let hasDynamicId = false
  let hasDynamicAttr = false

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      const nameLower = prop.name.toLowerCase()
      attrNames.add(nameLower)
      if (nameLower === 'class' && prop.value) {
        for (const c of prop.value.content.split(/\s+/).filter(Boolean)) classes.add(c)
      } else if (nameLower === 'id' && prop.value) {
        id = prop.value.content
      }
    } else if (prop.name === 'bind') {
      if (!prop.arg) {
        hasDynamicClass = true
        hasDynamicId = true
        hasDynamicAttr = true
      } else if (prop.arg.content === 'class') {
        hasDynamicClass = true
      } else if (prop.arg.content === 'id') {
        hasDynamicId = true
      } else {
        hasDynamicAttr = true
      }
    }
  }

  return elementMatchesScopedCss(matcher, {
    tag: el.tag,
    classes,
    id,
    attrNames,
    hasDynamicClass,
    hasDynamicId,
    hasDynamicAttr,
  })
}
