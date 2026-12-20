import postcss, { type Container } from 'postcss'
import selectorParser from 'postcss-selector-parser'
import type { ParsedStyleBlock } from './parse.js'
import { buildScopedCssMatcher, type ScopedCssMatcher } from '../utils/css-match.js'

const NON_SCOPED_AT_RULES = new Set(
  'keyframes -webkit-keyframes -moz-keyframes font-face property counter-style page'.split(' '),
)
const DEEP_OR_SLOTTED_PSEUDOS = new Set([':deep', ':slotted'])
const ALL_SCOPED_PSEUDOS = new Set([':deep', ':slotted', ':global'])

type SelectorNode = selectorParser.Node

interface ScopeCtx {
  scopeAttr: string
  insideRule: boolean
  subjectsOut?: string[]
  slottedSubjectsOut?: string[]
}

export interface CompiledStyleResult {
  css: string
  scopedMatcher: ScopedCssMatcher | null
  slottedMatcher?: ScopedCssMatcher | null
}

export function compileStylesWithMatcher(
  styles: ParsedStyleBlock[],
  scopeAttr: string,
): CompiledStyleResult {
  const chunks: string[] = []
  const subjects: string[] = []
  const slottedSubjects: string[] = []
  let hasScoped = false
  for (const block of styles) {
    const trimmed = block.content.trim()
    if (!trimmed) continue
    if (!block.scoped) chunks.push(trimmed)
    else {
      hasScoped = true
      chunks.push(scopeCss(trimmed, scopeAttr, false, subjects, slottedSubjects))
    }
  }
  return {
    css: chunks.join('\n\n'),
    scopedMatcher: hasScoped ? buildScopedCssMatcher(subjects) : null,
    slottedMatcher: slottedSubjects.length > 0 ? buildScopedCssMatcher(slottedSubjects) : null,
  }
}

export function scopeCss(
  css: string,
  scopeAttr: string,
  insideRule = false,
  subjectsOut?: string[],
  slottedSubjectsOut?: string[],
): string {
  const root = postcss.parse(css)
  transformContainer(root, { scopeAttr, insideRule, subjectsOut, slottedSubjectsOut })
  return root.toString()
}

function transformContainer(container: Container, ctx: ScopeCtx): void {
  if (!container.nodes) return
  for (const node of container.nodes) {
    if (node.type === 'atrule') {
      if (!NON_SCOPED_AT_RULES.has(node.name.toLowerCase()) && node.nodes) {
        transformContainer(node, ctx)
      }
    } else if (node.type === 'rule') {
      node.selector = transformSelectorList(node.selector, ctx)
      if (node.nodes) transformContainer(node, { ...ctx, insideRule: true })
    }
  }
}

function transformSelectorList(selectorText: string, ctx: ScopeCtx): string {
  const root = selectorParser().astSync(selectorText)
  const output: string[] = []
  for (const sel of root.nodes) {
    for (const variant of transformSelector(sel, ctx)) {
      const text = variant.toString().trim()
      if (text) output.push(text)
    }
  }
  return output.join(', ')
}

function transformSelector(
  selector: selectorParser.Selector,
  ctx: ScopeCtx,
): selectorParser.Selector[] {
  const { nodes } = selector
  const specialIdx = nodes.findIndex(
    (n) =>
      n.type === 'pseudo' &&
      DEEP_OR_SLOTTED_PSEUDOS.has(n.value.toLowerCase()) &&
      n.nodes.length > 0,
  )

  if (specialIdx === -1) {
    return transformNonDeepNodes(cloneNodes(nodes), ctx).variants.map(makeSelector)
  }

  const specialNode = nodes[specialIdx] as selectorParser.Pseudo
  const isSlotted = specialNode.value.toLowerCase() === ':slotted'
  const beforeRaw = trimTrailingSpaceCombinators(cloneNodes(nodes.slice(0, specialIdx)))
  let trailingComb: selectorParser.Combinator | null = null
  const lastBefore = beforeRaw[beforeRaw.length - 1]
  if (lastBefore?.type === 'combinator' && lastBefore.value.trim() !== '') {
    trailingComb = beforeRaw.pop() as selectorParser.Combinator
    trimTrailingSpaceCombinators(beforeRaw)
  }

  const fallbackNode = (): SelectorNode =>
    ctx.insideRule ? selectorParser.nesting() : makeScopeAttr(ctx.scopeAttr)

  let beforeVariants: SelectorNode[][]
  if (beforeRaw.length === 0) {
    if (isSlotted) {
      beforeVariants = ctx.insideRule ? [[selectorParser.nesting()]] : [[]]
    } else {
      if (!ctx.insideRule) ctx.subjectsOut?.push('*')
      beforeVariants = [[fallbackNode()]]
    }
  } else {
    const res = transformNonDeepNodes(beforeRaw, ctx)
    if (res.scoped || isSlotted) {
      beforeVariants = res.variants
    } else {
      if (!ctx.insideRule) ctx.subjectsOut?.push('*')
      beforeVariants = res.variants.map((v) => [...v, spaceComb(), fallbackNode()])
    }
  }

  const innerVariants = isSlotted
    ? expandSlottedChildren(specialNode, ctx)
    : expandPseudoChildren(specialNode, ctx)
  const afterRaw = cloneNodes(nodes.slice(specialIdx + 1))
  const firstAfter = afterRaw.find((n) => n.type !== 'comment')
  const needsAfterJoinSpace =
    firstAfter?.type === 'pseudo' && DEEP_OR_SLOTTED_PSEUDOS.has(firstAfter.value.toLowerCase())
  const afterVariants = unwrapScopedPseudos(afterRaw, ctx)

  const results: selectorParser.Selector[] = []
  for (const before of beforeVariants) {
    for (const inner of innerVariants) {
      for (const after of afterVariants) {
        const tail: SelectorNode[] = [...cloneNodes(inner)]
        const clonedAfter = cloneNodes(after)
        if (tail.length > 0 && clonedAfter.length > 0 && needsAfterJoinSpace) {
          tail.push(spaceComb())
        }
        tail.push(...clonedAfter)
        const head = cloneNodes(before)
        trimEdgeSpaces(head, false, true)
        if (trailingComb) {
          head.push(normalizeExplicitComb(trailingComb), ...tail)
        } else if (tail.length > 0) {
          if (head.length > 0 && tail[0]!.type !== 'combinator') head.push(spaceComb())
          head.push(...tail)
        }
        results.push(makeSelector(head))
      }
    }
  }
  return results
}

interface CompoundSegment {
  combinator: selectorParser.Combinator | null
  nodes: SelectorNode[]
  globalIndices: number[]
  isPureGlobal: boolean
}

function transformNonDeepNodes(
  nodes: SelectorNode[],
  ctx: ScopeCtx,
): { variants: SelectorNode[][]; scoped: boolean } {
  const segments = splitIntoSegments(nodes)
  let targetIdx = segments.length - 1
  while (targetIdx >= 0 && segments[targetIdx]!.isPureGlobal) targetIdx--
  if (targetIdx === -1) return { variants: unwrapScopedPseudos(nodes, ctx), scoped: false }

  const target = segments[targetIdx]!
  if (target.globalIndices.length === 0) {
    target.nodes = scopeCompoundNodes(target.nodes, ctx)
  } else {
    const firstGlobal = target.globalIndices[0]!
    const prefix = target.nodes.slice(0, firstGlobal)
    if (prefix.some((n) => n.type !== 'comment' && n.type !== 'pseudo')) {
      target.nodes = [...scopeCompoundNodes(prefix, ctx), ...target.nodes.slice(firstGlobal)]
    } else {
      const lastGlobal = target.globalIndices[target.globalIndices.length - 1]!
      target.nodes = [
        ...target.nodes.slice(0, lastGlobal + 1),
        ...scopeCompoundNodes(target.nodes.slice(lastGlobal + 1), ctx),
      ]
    }
  }

  const reassembled: SelectorNode[] = []
  for (const seg of segments) {
    if (seg.combinator) reassembled.push(seg.combinator)
    reassembled.push(...seg.nodes)
  }
  return { variants: unwrapScopedPseudos(reassembled, ctx), scoped: true }
}

function splitIntoSegments(nodes: SelectorNode[]): CompoundSegment[] {
  const segments: CompoundSegment[] = []
  let currentComb: selectorParser.Combinator | null = null
  let currentNodes: SelectorNode[] = []

  const flush = (): void => {
    if (currentNodes.length === 0) return
    const globalIndices: number[] = []
    let hasNonPseudo = false
    for (let i = 0; i < currentNodes.length; i++) {
      const n = currentNodes[i]!
      if (n.type === 'comment') continue
      if (n.type === 'pseudo' && n.value.toLowerCase() === ':global') globalIndices.push(i)
      else if (n.type !== 'pseudo') hasNonPseudo = true
    }
    segments.push({
      combinator: currentComb,
      nodes: currentNodes,
      globalIndices,
      isPureGlobal: globalIndices.length > 0 && !hasNonPseudo,
    })
    currentComb = null
    currentNodes = []
  }

  for (const node of nodes) {
    if (node.type === 'combinator') {
      flush()
      currentComb = node
    } else {
      currentNodes.push(node)
    }
  }
  flush()
  return segments
}

function scopeCompoundNodes(nodes: SelectorNode[], ctx: ScopeCtx): SelectorNode[] {
  const first = nodes.find((n) => n.type !== 'comment')
  if (!first || (ctx.insideRule && first.type === 'nesting')) return nodes
  if (nodes.some((n) => n.type === 'attribute' && n.attribute === ctx.scopeAttr)) return nodes

  const subjectText = makeSelector(cloneNodes(nodes)).toString().trim()
  if (subjectText) ctx.subjectsOut?.push(subjectText)

  const insertAt = nodes.findIndex((n) => n.type === 'pseudo')
  const out = [...nodes]
  out.splice(insertAt === -1 ? out.length : insertAt, 0, makeScopeAttr(ctx.scopeAttr))
  return out
}

function expandSlottedChildren(pseudo: selectorParser.Pseudo, ctx: ScopeCtx): SelectorNode[][] {
  const slotScopeCtx: ScopeCtx = {
    scopeAttr: `${ctx.scopeAttr}-s`,
    insideRule: false,
    subjectsOut: ctx.slottedSubjectsOut,
    slottedSubjectsOut: ctx.slottedSubjectsOut,
  }
  const expanded: SelectorNode[][] = []
  for (const innerSel of pseudo.nodes) {
    const res = transformNonDeepNodes(cloneNodes(innerSel.nodes), slotScopeCtx)
    for (const variant of res.variants) {
      trimEdgeSpaces(variant, true, true)
      expanded.push(variant)
    }
  }
  return expanded.length > 0 ? expanded : [[]]
}

function expandPseudoChildren(pseudo: selectorParser.Pseudo, ctx: ScopeCtx): SelectorNode[][] {
  const expanded: SelectorNode[][] = []
  for (const innerSel of pseudo.nodes) {
    for (const variant of unwrapScopedPseudos(cloneNodes(innerSel.nodes), ctx)) {
      trimEdgeSpaces(variant, true, true)
      expanded.push(variant)
    }
  }
  return expanded.length > 0 ? expanded : [[]]
}

function unwrapScopedPseudos(nodes: SelectorNode[], ctx: ScopeCtx): SelectorNode[][] {
  let variants: SelectorNode[][] = [[]]
  for (const node of nodes) {
    if (node.type === 'pseudo' && ALL_SCOPED_PSEUDOS.has(node.value.toLowerCase())) {
      const lower = node.value.toLowerCase()
      const isDeepLike = DEEP_OR_SLOTTED_PSEUDOS.has(lower)
      const innerVariants =
        lower === ':slotted' ? expandSlottedChildren(node, ctx) : expandPseudoChildren(node, ctx)
      const nextVariants: SelectorNode[][] = []
      for (const prefix of variants) {
        for (const inner of innerVariants) {
          const next = cloneNodes(prefix)
          const clonedInner = cloneNodes(inner)
          const lastPrefix = next[next.length - 1]
          const firstInner = clonedInner[0]
          if (
            isDeepLike &&
            lastPrefix &&
            firstInner &&
            lastPrefix.type !== 'combinator' &&
            firstInner.type !== 'combinator'
          ) {
            next.push(spaceComb())
          }
          next.push(...clonedInner)
          nextVariants.push(next)
        }
      }
      variants = nextVariants
    } else if (node.type === 'pseudo' && node.nodes.length > 0) {
      const clonedPseudo = node.clone({}) as selectorParser.Pseudo
      clonedPseudo.nodes = clonedPseudo.nodes.flatMap((child) =>
        unwrapScopedPseudos(cloneNodes(child.nodes), ctx).map(makeSelector),
      )
      variants = variants.map((v) => [...v, clonedPseudo.clone({})])
    } else {
      variants = variants.map((v) => [...v, node.clone({})])
    }
  }
  return variants
}

function makeScopeAttr(scopeAttr: string): selectorParser.Attribute {
  return selectorParser.attribute({ attribute: scopeAttr, value: undefined, raws: {} })
}

function spaceComb(): selectorParser.Combinator {
  return selectorParser.combinator({ value: ' ' })
}

function normalizeExplicitComb(comb: selectorParser.Combinator): selectorParser.Combinator {
  return selectorParser.combinator({
    value: comb.value.trim(),
    spaces: { before: ' ', after: ' ' },
  })
}

function makeSelector(nodes: SelectorNode[]): selectorParser.Selector {
  return selectorParser.selector({ value: '', nodes })
}

function cloneNodes(nodes: readonly SelectorNode[]): SelectorNode[] {
  return nodes.map((n) => n.clone({}))
}

function trimTrailingSpaceCombinators(nodes: SelectorNode[]): SelectorNode[] {
  while (nodes.length > 0) {
    const last = nodes[nodes.length - 1]!
    if (last.type === 'combinator' && last.value.trim() === '') nodes.pop()
    else break
  }
  return nodes
}

function trimEdgeSpaces(nodes: SelectorNode[], leading: boolean, trailing: boolean): void {
  if (nodes.length === 0) return
  if (leading && nodes[0]!.spaces) nodes[0]!.spaces.before = ''
  if (trailing && nodes[nodes.length - 1]!.spaces) nodes[nodes.length - 1]!.spaces.after = ''
}
