import { NODE_TYPES, type TemplateElementNode } from '../../sfc/parse.js'
import { isDynamicExpression } from '../../utils/expr.js'
import { serializeAttributes } from '../../utils/html.js'
import { resolveStaticSlotNameDirective, tryPrerenderDynamicFor } from '../child-render.js'
import { nextScopedCounter, registerElementRef, type RenderComponentOptions } from '../context.js'
import {
  checkDynamicTreeHelpers,
  findDirective,
  parseForExpression,
  stripDirectives,
} from '../render-helpers.js'
import { renderForEntriesHtml } from '../static-render.js'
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
      slotName = resolveStaticSlotNameDirective(prop, scope, opts, localStaticVars)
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

  const parsed = parseForExpression(
    childFor.exp?.content.trim() ?? '',
    provided.parentSfc.filePath,
    childFor.loc.start.line,
  )
  if (!isDynamicExpression(parsed.sourceExpr, provided.parentReactiveVars, new Set())) {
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

  const parentRenderOpts: RenderComponentOptions = {
    ...opts,
    sfc: provided.parentSfc,
    analyzed: provided.parentAnalyzed,
    staticScope: provided.parentScope,
    scopeAttr: provided.parentScopeAttr,
    scopeMatcher: provided.parentScopeMatcher,
    parentScopeAttr: null,
    parentScopeMatcher: null,
    componentPrefix: provided.parentComponentPrefix,
    isRoot: provided.parentIsRoot,
    bindings: provided.parentBindings,
    slots: provided.parentSlots,
    fallthroughLayers: undefined,
  }

  const prerender = await tryPrerenderDynamicFor(
    stripped,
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
    templateNode: stripped,
    staticScope: { ...provided.parentScope },
    prerendered: prerender.ok,
  })
  checkDynamicTreeHelpers([stripped], provided.parentBindings)
  return `<${hostEl.tag}${serializeAttributes(attrs)}>${prerender.html}</${hostEl.tag}>`
}
