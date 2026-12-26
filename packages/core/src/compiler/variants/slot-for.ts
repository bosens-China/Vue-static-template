import { parseDocument } from 'htmlparser2'
import MagicString from 'magic-string'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { elementMatchesScopedCss } from '../../utils/css-match.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { serializeAttributes } from '../../utils/html.js'
import { resolveStaticSlotNameDirective, tryPrerenderDynamicFor } from '../child-render.js'
import { inlineDynamicForItemElement } from '../inline/index.js'
import { nextScopedCounter, registerElementRef, type RenderComponentOptions } from '../context.js'
import {
  checkDynamicTreeHelpers,
  findDirective,
  parseForDirective,
  stripDirectives,
  warnIfUnkeyedEditableFor,
} from '../render-helpers.js'
import { renderForEntriesHtml } from '../static-render.js'
import type { SlotEntry, SlottedScopeEntry } from './binding-types.js'
import { isComponentInteractiveRecursive } from './component-variants.js'

/**
 * When a host element (e.g. `<tbody>` or `<ul>`) has a single `<slot>` child whose
 * provided content is a single dynamic `v-for` element (e.g. `<tr v-for="...">`),
 * hoist `data-list` directly onto the host element instead of wrapping with `<div data-list>`
 * (which violates HTML5 table content models and triggers foster-parenting, DF-09).
 */
export async function tryRenderSoleSlotDynamicFor(
  hostEl: TemplateElementNode,
  slotEl: TemplateElementNode,
  attrs: Map<string, string | boolean>,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope: boolean,
  instanceAttr: string | undefined,
): Promise<string | null> {
  for (const prop of slotEl.props) {
    if (
      prop.type === NODE_TYPES.DIRECTIVE &&
      !(prop.name === 'bind' && prop.arg?.content === 'name')
    ) {
      // Any non-`:name` directive on `<slot>` (v-if, v-for, v-show, scoped v-bind, etc.) must run through normal slot rendering
      return null
    }
  }

  let slotName: string | null = 'default'
  for (const prop of slotEl.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE && prop.name === 'name') {
      if (prop.value) slotName = prop.value.content
    } else if (
      prop.type === NODE_TYPES.DIRECTIVE &&
      prop.name === 'bind' &&
      prop.arg?.content === 'name'
    ) {
      slotName = opts.pageCtx.withRuntime(() =>
        resolveStaticSlotNameDirective(prop, scope, opts, localStaticVars),
      )
    }
  }

  const provided = slotName !== null ? opts.slots.get(slotName) : undefined
  if (!provided || provided.rawHtml !== undefined || provided.propsParam) {
    return null
  }

  const meaningful = provided.nodes.filter(
    (n) => !(n.type === NODE_TYPES.TEXT && !n.content.trim()) && n.type !== NODE_TYPES.COMMENT,
  )
  if (meaningful.length !== 1 || meaningful[0]!.type !== NODE_TYPES.ELEMENT) {
    return null
  }

  const only = meaningful[0]!
  const childFor = findDirective(only, 'for')
  if (!childFor || findDirective(only, 'if')) {
    return null
  }

  const { parsed, isDyn } = opts.pageCtx.withRuntime(() => {
    const p = parseForDirective(childFor, provided.parentSfc.filePath)
    return {
      parsed: p,
      isDyn: isDynamicExpression(p.sourceExpr, provided.parentReactiveVars, new Set()),
    }
  })
  if (!isDyn) {
    return null
  }

  const listId = `${provided.parentComponentPrefix}-list-${nextScopedCounter(provided.parentBindings, 'list')}`
  attrs.set('data-list', listId)
  const isForwardedParentRoot = Boolean(
    instanceAttr &&
    inheritParentScope &&
    !isComponentInteractiveRecursive(opts.pageCtx, opts.sfc.filePath),
  )
  if (instanceAttr && (provided.parentBindings === opts.bindings || isForwardedParentRoot)) {
    provided.parentBindings.rootElementSelectors.add(`data-list=${listId}`)
  }
  const varName = registerElementRef(provided.parentBindings, 'data-list', listId, listId)
  const stripped = stripDirectives(only, new Set(['for']))

  const slottedScopes = [
    ...(provided.parentSlottedScopes ?? []),
    ...(opts.slottedScopes ?? []),
    ...(opts.scopeAttr && opts.slottedMatcher
      ? [{ attr: `${opts.scopeAttr}-s`, matcher: opts.slottedMatcher }]
      : []),
  ]
  const parentRenderOpts: RenderComponentOptions = {
    ...opts,
    sfc: provided.parentSfc,
    analyzed: provided.parentAnalyzed,
    staticScope: provided.parentScope,
    scopeAttr: provided.parentScopeAttr,
    scopeMatcher: provided.parentScopeMatcher,
    slottedMatcher: provided.parentSlottedMatcher,
    slottedScopes: slottedScopes.length > 0 ? slottedScopes : undefined,
    parentScopeAttr: null,
    parentScopeMatcher: null,
    componentPrefix: provided.parentComponentPrefix,
    isRoot: provided.parentIsRoot,
    bindings: provided.parentBindings,
    slots: provided.parentSlots,
    fallthroughLayers: undefined,
    parentTag: hostEl.tag.toLowerCase(),
  }

  const inlined = await inlineDynamicForItemElement(
    stripped,
    parsed,
    provided.parentScope,
    parentRenderOpts,
    new Set(),
  )

  const prerender = await tryPrerenderDynamicFor(
    inlined,
    parsed,
    provided.parentScope,
    parentRenderOpts,
    new Set(),
    renderForEntriesHtml,
    childFor.loc.start.line,
  )

  provided.parentBindings.dynamicForBlocks.push({
    listId,
    varName,
    sourceExpr: parsed.sourceExpr,
    valueVar: parsed.valuePattern,
    indexVar: parsed.indexVar,
    keyVar: parsed.keyVar,
    templateNode: inlined,
    staticScope: { ...provided.parentScope },
    prerendered: prerender.ok,
    ...(slottedScopes.length > 0 ? { slottedScopes } : {}),
  })
  warnIfUnkeyedEditableFor(
    inlined,
    opts.pageCtx,
    provided.parentSfc.filePath,
    childFor.loc.start.line,
  )
  checkDynamicTreeHelpers([inlined], provided.parentBindings)
  return `<${hostEl.tag}${serializeAttributes(attrs)}>${prerender.html}</${hostEl.tag}>`
}

function findOpenTagCloseGt(html: string, startIndex: number): number {
  let quote = 0
  for (let i = startIndex + 1; i < html.length; i++) {
    const ch = html.charCodeAt(i)
    if (quote !== 0) {
      if (ch === quote) quote = 0
    } else if (ch === 34 || ch === 39) {
      quote = ch
    } else if (ch === 62) {
      return i
    }
  }
  return -1
}

export function buildEffectiveSlottedScopes(
  opts: {
    scopeAttr: string | null
    slottedMatcher?: SlottedScopeEntry['matcher'] | null
    slottedScopes?: readonly SlottedScopeEntry[]
  },
  provided?: { parentSlottedScopes?: readonly SlottedScopeEntry[] },
): readonly SlottedScopeEntry[] | undefined {
  const list: SlottedScopeEntry[] = []
  if (provided?.parentSlottedScopes?.length) list.push(...provided.parentSlottedScopes)
  for (const s of opts.slottedScopes ?? []) {
    if (!list.some((e) => e.attr === s.attr)) list.push(s)
  }
  if (opts.scopeAttr && opts.slottedMatcher) {
    const slotAttr = `${opts.scopeAttr}-s`
    if (!list.some((e) => e.attr === slotAttr)) {
      list.push({ attr: slotAttr, matcher: opts.slottedMatcher })
    }
  }
  return list.length > 0 ? list : undefined
}

export function applySlottedScopesToRawHtml(
  rawHtml: string,
  slottedScopes: readonly SlottedScopeEntry[] | undefined,
): string {
  if (!rawHtml || !slottedScopes || slottedScopes.length === 0) return rawHtml
  const doc = parseDocument(rawHtml, { withStartIndices: true, withEndIndices: true })
  const ms = new MagicString(rawHtml)
  let changed = false

  for (const node of doc.children) {
    if (node.type !== 'tag' || node.startIndex === null) continue
    const classes = new Set((node.attribs.class ?? '').split(/\s+/).filter(Boolean))
    const attrNames = new Set(Object.keys(node.attribs).map((k) => k.toLowerCase()))
    const matchInput = {
      tag: node.name,
      classes,
      id: node.attribs.id ?? null,
      attrNames,
      hasDynamicClass: false,
      hasDynamicId: false,
      hasDynamicAttr: false,
    }
    const toAdd: string[] = []
    for (const s of slottedScopes) {
      if (!(s.attr in node.attribs) && elementMatchesScopedCss(s.matcher, matchInput)) {
        toAdd.push(s.attr)
      }
    }
    if (toAdd.length === 0) continue
    const gtIdx = findOpenTagCloseGt(rawHtml, node.startIndex)
    if (gtIdx === -1) continue
    let insertAt = rawHtml.charCodeAt(gtIdx - 1) === 47 ? gtIdx - 1 : gtIdx
    if (insertAt > node.startIndex && rawHtml.charCodeAt(insertAt - 1) === 32) insertAt--
    ms.appendLeft(insertAt, ` ${toAdd.join(' ')}`)
    changed = true
  }

  return changed ? ms.toString() : rawHtml
}

export function hasMeaningfulSlotNodes(nodes: readonly TemplateChildNode[]): boolean {
  return nodes.some(
    (n) => !(n.type === NODE_TYPES.TEXT && !n.content.trim()) && n.type !== NODE_TYPES.COMMENT,
  )
}

export function buildStaticSlotsMap(
  slots: ReadonlyMap<string, { nodes: readonly TemplateChildNode[]; rawHtml?: string }>,
): Readonly<Record<string, true>> {
  const map = Object.create(null) as Record<string, true>
  for (const [name, entry] of slots) {
    const hasContent =
      entry.rawHtml !== undefined
        ? entry.rawHtml.trim().length > 0
        : hasMeaningfulSlotNodes(entry.nodes)
    if (hasContent) map[name] = true
  }
  return Object.freeze(map)
}

export function evaluateTemplateSlotCondition(params: {
  el: TemplateElementNode
  slotName: string
  prevMatched: boolean | null
  scope: Record<string, unknown>
  reactiveVars: ReadonlySet<string>
  localStaticVars: ReadonlySet<string>
  filePath: string
}): { include: boolean; nextMatched: boolean | null } {
  const { el, slotName, prevMatched, scope, reactiveVars, localStaticVars, filePath } = params
  const ifDir = findDirective(el, 'if')
  const elseIfDir = findDirective(el, 'else-if')
  const elseDir = findDirective(el, 'else')
  if (!ifDir && !elseIfDir && !elseDir) {
    return { include: true, nextMatched: null }
  }
  if (elseDir) {
    const include = prevMatched === false
    return { include, nextMatched: true }
  }
  const dir = (ifDir ?? elseIfDir)!
  const cond = dir.exp?.content.trim() ?? 'false'
  if (isDynamicExpression(cond, reactiveVars, localStaticVars)) {
    throw new VueStaticCompileError({
      code: 'STATIC_EVAL_ERROR',
      message: `Reactive \`v-${dir.name}="${cond}"\` on \`<template #${slotName}>\` is not supported because slot presence is resolved at compile time. Move the reactive \`v-if\` inside the slot content instead.`,
      file: filePath,
      line: dir.loc.start.line,
      column: dir.loc.start.column,
    })
  }
  if (elseIfDir && prevMatched !== false) {
    return { include: false, nextMatched: prevMatched }
  }
  const matched = Boolean(
    evaluateStaticExpression(cond, scope, filePath, dir.loc.start.line, dir.loc.start.column),
  )
  return { include: matched, nextMatched: matched }
}

export function collectSlots(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string> = new Set(),
): Map<string, SlotEntry> {
  const slots = new Map<string, SlotEntry>()
  const defaultSlotNodes: TemplateChildNode[] = []
  const tagSlotDir = findDirective(el, 'slot')

  const makeSlot = (propsParam: string | null, nodes: TemplateChildNode[]): SlotEntry => ({
    propsParam,
    nodes,
    parentScope: scope,
    parentScopeAttr: opts.scopeAttr,
    parentScopeMatcher: opts.scopeMatcher,
    parentSlottedMatcher: opts.slottedMatcher,
    parentSlottedScopes: opts.slottedScopes,
    parentComponentPrefix: opts.componentPrefix,
    parentIsRoot: opts.isRoot,
    parentReactiveVars: opts.analyzed.reactiveVarNames,
    parentBindings: opts.bindings,
    parentSfc: opts.sfc,
    parentAnalyzed: opts.analyzed,
    parentSlots: opts.slots,
  })

  if (tagSlotDir) {
    if (hasMeaningfulSlotNodes(el.children)) {
      slots.set(
        tagSlotDir.arg?.content ?? 'default',
        makeSlot(tagSlotDir.exp?.content.trim() ?? null, el.children),
      )
    }
    return slots
  }

  let prevIfMatched: boolean | null = null
  for (const child of el.children) {
    if (
      child.type === NODE_TYPES.COMMENT ||
      (child.type === NODE_TYPES.TEXT && !child.content.trim())
    ) {
      continue
    }
    if (child.type === NODE_TYPES.ELEMENT && child.tag === 'template') {
      const slotDir = findDirective(child, 'slot')
      if (slotDir) {
        const slotName = slotDir.arg?.content ?? 'default'
        const { include, nextMatched } = opts.pageCtx.withRuntime(() =>
          evaluateTemplateSlotCondition({
            el: child,
            slotName,
            prevMatched: prevIfMatched,
            scope,
            reactiveVars: opts.analyzed.reactiveVarNames,
            localStaticVars,
            filePath: opts.sfc.filePath,
          }),
        )
        prevIfMatched = nextMatched
        if (include && hasMeaningfulSlotNodes(child.children)) {
          slots.set(slotName, makeSlot(slotDir.exp?.content.trim() ?? null, child.children))
        }
        continue
      }
    }
    prevIfMatched = null
    defaultSlotNodes.push(child)
  }
  if (defaultSlotNodes.length > 0 && !slots.has('default')) {
    slots.set('default', makeSlot(null, defaultSlotNodes))
  }
  return slots
}
