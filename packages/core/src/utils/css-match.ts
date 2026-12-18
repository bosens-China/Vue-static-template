import { compile as compileCssSelector, type Options as CssSelectOptions } from 'css-select'
import selectorParser from 'postcss-selector-parser'
import { NODE_TYPES, type TemplateElementNode } from '../sfc/parse.js'

export interface ElementMatchInput {
  tag: string
  classes: ReadonlySet<string>
  id: string | null
  attrNames: ReadonlySet<string>
  hasDynamicClass: boolean
  hasDynamicId: boolean
  hasDynamicAttr: boolean
}

export interface ScopedCssMatcher {
  matchAll: boolean
  subjects: readonly string[]
  matches: (el: ElementMatchInput) => boolean
}

const MASK_CLASS = 1
const MASK_ID = 2
const MASK_ATTR = 4

const ELEMENT_ADAPTER: NonNullable<
  CssSelectOptions<ElementMatchInput, ElementMatchInput>['adapter']
> = {
  isTag: (_node): _node is ElementMatchInput => true,
  getName: (el) => el.tag.toLowerCase(),
  hasAttrib: (el, name) => {
    const lower = name.toLowerCase()
    if (lower === 'class') return el.classes.size > 0 || el.attrNames.has('class')
    if (lower === 'id') return el.id !== null || el.attrNames.has('id')
    return el.attrNames.has(lower)
  },
  getAttributeValue: (el, name) => {
    const lower = name.toLowerCase()
    if (lower === 'class') return el.classes.size > 0 ? [...el.classes].join(' ') : undefined
    if (lower === 'id') return el.id ?? undefined
    return el.attrNames.has(lower) ? '' : undefined
  },
  getChildren: () => [],
  getParent: () => null,
  getSiblings: (el) => [el],
  prevElementSibling: () => null,
  getText: () => '',
  removeSubsets: (nodes) => nodes,
  equals: (a, b) => a === b,
}

const CSS_SELECT_OPTIONS: CssSelectOptions<ElementMatchInput, ElementMatchInput> = {
  adapter: ELEMENT_ADAPTER,
  cacheResults: false,
}

type ElementMatcherFn = (el: ElementMatchInput) => boolean

const MATCH_ALL_FN: ElementMatcherFn = () => true
const MATCH_NONE_FN: ElementMatcherFn = () => false

export function buildScopedCssMatcher(subjects: readonly string[]): ScopedCssMatcher {
  if (subjects.length === 0) {
    return { matchAll: false, subjects: [], matches: MATCH_NONE_FN }
  }

  const parsedSelectors: selectorParser.Selector[] = []
  for (const raw of subjects) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    try {
      const root = selectorParser().astSync(trimmed)
      for (const sel of root.nodes) {
        parsedSelectors.push(sel)
      }
    } catch {
      return { matchAll: true, subjects: ['*'], matches: MATCH_ALL_FN }
    }
  }

  if (parsedSelectors.length === 0) {
    return { matchAll: false, subjects: [], matches: MATCH_NONE_FN }
  }

  const staticNormalized = normalizeSelectorsForMask(parsedSelectors, 0)
  if (staticNormalized === 'MATCH_ALL') {
    return { matchAll: true, subjects: ['*'], matches: MATCH_ALL_FN }
  }
  if (staticNormalized.length === 0) {
    return { matchAll: false, subjects: [], matches: MATCH_NONE_FN }
  }

  const compiledByMask = new Map<number, ElementMatcherFn>()
  const staticCompiled = compileNormalizedList(staticNormalized)
  if (staticCompiled === MATCH_ALL_FN) {
    return { matchAll: true, subjects: ['*'], matches: MATCH_ALL_FN }
  }
  compiledByMask.set(0, staticCompiled)

  const getQueryForMask = (mask: number): ElementMatcherFn => {
    const cached = compiledByMask.get(mask)
    if (cached) return cached
    const normalized = normalizeSelectorsForMask(parsedSelectors, mask)
    const compiled =
      normalized === 'MATCH_ALL'
        ? MATCH_ALL_FN
        : normalized.length === 0
          ? MATCH_NONE_FN
          : compileNormalizedList(normalized)
    compiledByMask.set(mask, compiled)
    return compiled
  }

  return {
    matchAll: false,
    subjects: staticNormalized,
    matches: (el) => {
      const mask =
        (el.hasDynamicClass ? MASK_CLASS : 0) |
        (el.hasDynamicId ? MASK_ID : 0) |
        (el.hasDynamicAttr ? MASK_ATTR : 0)
      return getQueryForMask(mask)(el)
    },
  }
}

export function elementMatchesScopedCss(
  matcher: ScopedCssMatcher | null,
  el: ElementMatchInput,
): boolean {
  if (!matcher) return false
  if (matcher.matchAll) return true
  return matcher.matches(el)
}

function compileNormalizedList(selectors: readonly string[]): ElementMatcherFn {
  try {
    return compileCssSelector(selectors.join(', '), CSS_SELECT_OPTIONS)
  } catch {
    return MATCH_ALL_FN
  }
}

function normalizeSelectorsForMask(
  selectors: readonly selectorParser.Selector[],
  mask: number,
): string[] | 'MATCH_ALL' {
  const result: string[] = []
  for (const sel of selectors) {
    const normalized = normalizeCompoundNodes(sel.nodes, mask, false)
    if (normalized === '*') return 'MATCH_ALL'
    if (normalized) result.push(normalized)
  }
  return result
}

function normalizeCompoundNodes(
  nodes: readonly selectorParser.Node[],
  mask: number,
  negated: boolean,
): string | null {
  let lastCombinatorIdx = -1
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i]!.type === 'combinator') lastCombinatorIdx = i
  }

  if (lastCombinatorIdx !== -1) {
    if (negated) return null
    nodes = nodes.slice(lastCombinatorIdx + 1)
  }

  const parts: string[] = []
  let sawUniversal = false

  for (const node of nodes) {
    switch (node.type) {
      case 'comment':
        continue
      case 'nesting':
        return negated ? null : '*'
      case 'universal':
        sawUniversal = true
        continue
      case 'tag':
        if (node.namespace && node.namespace !== '*') {
          if (negated) return null
          continue
        }
        parts.push(node.toString().trim())
        continue
      case 'class':
        if (mask & MASK_CLASS) {
          if (negated) return null
          continue
        }
        parts.push(node.toString().trim())
        continue
      case 'id':
        if (mask & MASK_ID) {
          if (negated) return null
          continue
        }
        parts.push(node.toString().trim())
        continue
      case 'attribute': {
        const attrLower = node.attribute.toLowerCase()
        if (attrLower.startsWith('data-v-')) continue
        const isDynamic =
          Boolean(mask & MASK_ATTR) ||
          (attrLower === 'class' && Boolean(mask & MASK_CLASS)) ||
          (attrLower === 'id' && Boolean(mask & MASK_ID))
        if (isDynamic) {
          if (negated) return null
          continue
        }
        if (negated && node.operator) return null
        parts.push(
          selectorParser
            .attribute({ attribute: node.attribute, value: undefined, raws: {} })
            .toString(),
        )
        continue
      }
      case 'pseudo': {
        const name = node.value.toLowerCase()
        if (name === ':is' || name === ':where') {
          const branches = normalizeIsBranches(node.nodes, mask, negated)
          if (branches === 'SKIP') continue
          if (branches === null) return null
          parts.push(`:is(${branches.join(', ')})`)
          continue
        }
        if (name === ':not') {
          if (negated) return null
          const negatedBranches: string[] = []
          for (const inner of node.nodes) {
            const branch = normalizeCompoundNodes(inner.nodes, mask, true)
            if (branch) negatedBranches.push(branch)
          }
          if (negatedBranches.length > 0) {
            parts.push(`:not(${negatedBranches.join(', ')})`)
          }
          continue
        }
        // Runtime, structural, pseudo-element, or :has(...) cannot be proven statically
        if (negated) return null
        continue
      }
      default:
        return negated ? null : '*'
    }
  }

  if (parts.length === 0) {
    if (negated) return sawUniversal ? '*' : null
    return '*'
  }
  return parts.join('')
}

function normalizeIsBranches(
  selectors: readonly selectorParser.Selector[],
  mask: number,
  negated: boolean,
): string[] | 'SKIP' | null {
  const branches: string[] = []
  for (const inner of selectors) {
    const branch = normalizeCompoundNodes(inner.nodes, mask, negated)
    if (!negated && branch === '*') return 'SKIP'
    if (branch) branches.push(branch)
  }
  if (branches.length === 0) return negated ? null : 'SKIP'
  return branches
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
      if (!prop.arg || !prop.arg.isStatic) {
        hasDynamicClass = true
        hasDynamicId = true
        hasDynamicAttr = true
      } else {
        const argLower = prop.arg.content.toLowerCase()
        if (argLower === 'class') hasDynamicClass = true
        else if (argLower === 'id') hasDynamicId = true
        else hasDynamicAttr = true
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
