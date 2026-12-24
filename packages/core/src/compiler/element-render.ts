import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { hasSvgChildren } from '../sfc/sfc-checker/constants.js'
import {
  VOID_HTML_TAGS,
  escapeHtml,
  escapeTextNode,
  serializeAttributes,
  serializeVPreElementHtml,
} from '../utils/html.js'
import { elementMatchesScopedCss } from '../utils/css-match.js'
import { evaluateStaticExpression, isDynamicExpression } from '../utils/expr.js'
import { getInitialReactiveScope, tryEvaluateInitialExpr } from '../utils/initial-eval.js'
import { wrapNullishFallback } from '../codegen/helpers/shared-transform.js'
import { rewriteTemplateExpr } from '../codegen/signal-codegen.js'
import { applyAutoImageDimensions } from './assets/image-dimensions.js'
import { nextScopedCounter, registerElementRef } from './context.js'
import {
  checkDynamicTreeHelpers,
  findDirective,
  parseForDirective,
  resolveImportedComponent,
  stripDirectives,
  tryEvalInitialValue,
  warnIfUnkeyedEditableFor,
} from './render-helpers.js'
import {
  renderChildComponentTag,
  renderSlotElement,
  tryPrerenderDynamicFor,
  type NodesRenderer,
} from './child-render.js'
import { renderForEntriesHtml, type RenderComponentOptions } from './static-render.js'
import { resolveElementAttributesAndBindings } from './fallthrough/element-attrs.js'
import { applyInitialOptionSelected } from './fallthrough/model.js'
import { inlineDynamicForItemElement } from './inline/index.js'
import { tryRenderSoleSlotDynamicFor } from './variants/slot-for.js'
import { renderDynamicMountPrerender } from './dynamic-mount/prepare.js'
import { getDynamicMountSpec } from './dynamic-mount/types.js'

export async function renderElement(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope: boolean,
  instanceAttr: string | undefined,
  renderNodes: NodesRenderer,
): Promise<string> {
  if (el.isVPre) {
    return renderVPreElement(el, opts, inheritParentScope, instanceAttr)
  }

  if (el.tag === 'template') {
    return renderNodes(el.children, scope, opts, localStaticVars, inheritParentScope)
  }

  if (el.tag === 'slot') {
    const slotHtml = await renderSlotElement(el, scope, opts, localStaticVars, renderNodes)
    if (instanceAttr) {
      return `<div data-c="${instanceAttr}" style="display: contents">${slotHtml}</div>`
    }
    return slotHtml
  }

  const dynMountSpec = getDynamicMountSpec(el)
  if (dynMountSpec) {
    return renderDynamicMountPrerender(dynMountSpec, scope, opts)
  }

  const childComp = resolveImportedComponent(el.tag, opts.analyzed)
  if (childComp) {
    return renderChildComponentTag(
      el,
      childComp.specifier,
      scope,
      opts,
      localStaticVars,
      inheritParentScope,
      instanceAttr,
      childComp.resolvedPath,
      childComp.hydrateStrategy,
    )
  }

  const tagLower = el.tag.toLowerCase()
  const reactiveVars = opts.analyzed.reactiveVarNames

  const { attrs, staticSubs, ensureRef, htmlDirectiveContent, modelTextareaBody, selectState } =
    opts.pageCtx.withRuntime(() =>
      resolveElementAttributesAndBindings(
        el,
        tagLower,
        scope,
        opts,
        localStaticVars,
        inheritParentScope,
        instanceAttr,
      ),
    )

  if (VOID_HTML_TAGS.has(tagLower)) {
    applyAutoImageDimensions(el, tagLower, attrs, opts, inheritParentScope)
    return `<${el.tag}${serializeAttributes(attrs)}>`
  }

  const childOpts: RenderComponentOptions = {
    ...opts,
    slottedScopes: undefined,
    parentTag: tagLower,
    ...(tagLower === 'select'
      ? { enclosingSelectValue: selectState }
      : tagLower === 'option'
        ? { enclosingSelectValue: undefined }
        : {}),
  }

  if (
    htmlDirectiveContent === null &&
    modelTextareaBody === null &&
    (tagLower === 'textarea' || tagLower === 'title')
  ) {
    const rcdata = opts.pageCtx.withRuntime(() =>
      tryRenderRcdataChildren({
        children: el.children,
        scope,
        analyzed: opts.analyzed,
        staticSubs,
        localStaticVars,
        filePath: opts.sfc.filePath,
      }),
    )
    if (rcdata.isDynamic) {
      const ref = ensureRef(el.tag)
      opts.bindings.textBindings.push({ ...ref, expr: rcdata.runtimeExpr })
    }
    const body = formatPreservingLeadingNewline(tagLower, rcdata.initialHtml)
    return `<${el.tag}${serializeAttributes(attrs)}>${body}</${el.tag}>`
  }

  const meaningful = el.children.filter(
    (c) => !(c.type === NODE_TYPES.TEXT && !c.content.trim()) && c.type !== NODE_TYPES.COMMENT,
  )
  if (htmlDirectiveContent === null && modelTextareaBody === null && meaningful.length === 1) {
    const only = meaningful[0]!
    if (only.type === NODE_TYPES.ELEMENT) {
      if (only.tag === 'slot') {
        const hoisted = await tryRenderSoleSlotDynamicFor(
          el,
          only,
          attrs,
          scope,
          opts,
          localStaticVars,
          inheritParentScope,
          instanceAttr,
        )
        if (hoisted !== null) return hoisted
      }
      const childFor = findDirective(only, 'for')
      if (childFor && !findDirective(only, 'if')) {
        const parsed = opts.pageCtx.withRuntime(() =>
          parseForDirective(childFor, opts.sfc.filePath),
        )
        const isDyn = opts.pageCtx.withRuntime(() =>
          isDynamicExpression(parsed.sourceExpr, reactiveVars, localStaticVars),
        )
        if (isDyn) {
          const stripped = stripDirectives(only, new Set(['for']))
          const inlined = await inlineDynamicForItemElement(
            stripped,
            parsed,
            scope,
            childOpts,
            localStaticVars,
          )
          const listId = `${opts.componentPrefix}-list-${nextScopedCounter(opts.bindings, 'list')}`
          attrs.set('data-list', listId)
          if (instanceAttr || (inheritParentScope && !opts.isRoot)) {
            opts.bindings.rootElementSelectors.add(`data-list=${listId}`)
          }
          const varName = registerElementRef(opts.bindings, 'data-list', listId, listId)
          const prerender = await tryPrerenderDynamicFor(
            inlined,
            parsed,
            scope,
            childOpts,
            localStaticVars,
            renderForEntriesHtml,
            childFor.loc.start.line,
          )
          opts.bindings.dynamicForBlocks.push({
            listId,
            varName,
            sourceExpr: parsed.sourceExpr,
            valueVar: parsed.valuePattern,
            indexVar: parsed.indexVar,
            keyVar: parsed.keyVar,
            templateNode: inlined,
            staticScope: { ...scope },
            prerendered: prerender.ok,
            ...(hasSvgChildren(tagLower) ? { inSvg: true } : {}),
          })
          warnIfUnkeyedEditableFor(
            inlined,
            opts.pageCtx,
            opts.sfc.filePath,
            childFor.loc.start.line,
          )
          checkDynamicTreeHelpers([inlined], opts.bindings)
          return `<${el.tag}${serializeAttributes(attrs)}>${prerender.html}</${el.tag}>`
        }
      }
    } else if (only.type === NODE_TYPES.INTERPOLATION) {
      const expr = only.content.content.trim()
      const singleInterp = opts.pageCtx.withRuntime(() => {
        if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) return null
        const ref = ensureRef(expr)
        opts.bindings.textBindings.push({
          ...ref,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
        })
        return escapeHtml(tryEvalInitialValue(expr, scope, opts.analyzed, localStaticVars))
      })
      if (singleInterp !== null) {
        const body = formatPreservingLeadingNewline(tagLower, singleInterp)
        return `<${el.tag}${serializeAttributes(attrs)}>${body}</${el.tag}>`
      }
    }
  }

  const childrenHtml =
    htmlDirectiveContent !== null
      ? htmlDirectiveContent
      : modelTextareaBody !== null
        ? modelTextareaBody
        : await renderNodes(el.children, scope, childOpts, localStaticVars, false)

  if (tagLower === 'option' && opts.enclosingSelectValue && !attrs.has('value')) {
    applyInitialOptionSelected(attrs, childrenHtml, opts.enclosingSelectValue)
  }

  const bodyHtml = formatPreservingLeadingNewline(tagLower, childrenHtml)
  return `<${el.tag}${serializeAttributes(attrs)}>${bodyHtml}</${el.tag}>`
}

function renderVPreElement(
  el: TemplateElementNode,
  opts: RenderComponentOptions,
  inheritParentScope: boolean,
  instanceAttr: string | undefined,
): string {
  const attrs = new Map<string, string | boolean>()
  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'v-pre') continue
      attrs.set(prop.name, prop.value ? prop.value.content : true)
    }
  }
  const tagLower = el.tag.toLowerCase()
  const rawClass = typeof attrs.get('class') === 'string' ? (attrs.get('class') as string) : ''
  const rawId = typeof attrs.get('id') === 'string' ? (attrs.get('id') as string) : ''
  const matchInput = {
    tag: tagLower,
    classes: new Set(rawClass.split(/\s+/).filter(Boolean)),
    id: rawId || null,
    attrNames: new Set([...attrs.keys()].map((k) => k.toLowerCase())),
    hasDynamicClass: false,
    hasDynamicId: false,
    hasDynamicAttr: false,
  }
  const extraAttrs: string[] = []
  if (
    opts.scopeAttr &&
    (!opts.scopeMatcher || elementMatchesScopedCss(opts.scopeMatcher, matchInput))
  ) {
    extraAttrs.push(opts.scopeAttr)
  }
  if (
    inheritParentScope &&
    opts.parentScopeAttr &&
    (!opts.parentScopeMatcher || elementMatchesScopedCss(opts.parentScopeMatcher, matchInput))
  ) {
    extraAttrs.push(opts.parentScopeAttr)
  }
  if (instanceAttr) {
    const html = serializeVPreElementHtml(el, extraAttrs)
    return html.replace(/^<([^\s/>]+)/, `<$1 data-c="${instanceAttr.replace(/"/g, '&quot;')}"`)
  }
  return serializeVPreElementHtml(el, extraAttrs)
}

function tryRenderRcdataChildren(params: {
  children: readonly TemplateChildNode[]
  scope: Record<string, unknown>
  analyzed: AnalyzedScript
  staticSubs: ReadonlyMap<string, unknown>
  localStaticVars: ReadonlySet<string>
  filePath: string
}): { isDynamic: boolean; initialHtml: string; runtimeExpr: string } {
  const { children, scope, analyzed, staticSubs, localStaticVars, filePath } = params
  const reactiveVars = analyzed.reactiveVarNames
  let hasDynamic = false
  const runtimeParts: string[] = []
  let initialText = ''

  for (const child of children) {
    if (child.type === NODE_TYPES.COMMENT) continue
    if (child.type === NODE_TYPES.TEXT) {
      if (child.content.length > 0) {
        initialText += child.content
        runtimeParts.push(JSON.stringify(child.content))
      }
      continue
    }
    if (child.type === NODE_TYPES.INTERPOLATION) {
      const expr = child.content.content.trim()
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, filePath, child.loc.start.line)
        const str = val == null ? '' : String(val)
        initialText += str
        if (str.length > 0) runtimeParts.push(JSON.stringify(str))
      } else {
        hasDynamic = true
        const rw = rewriteTemplateExpr(expr, analyzed, staticSubs)
        runtimeParts.push(`String(${wrapNullishFallback(rw, "''")})`)
        const initial = getInitialReactiveScope(scope, analyzed)
        const initRes = tryEvaluateInitialExpr(expr, initial, reactiveVars, localStaticVars)
        if (initRes.ok && initRes.value != null) {
          initialText += String(initRes.value)
        }
      }
    }
  }

  return {
    isDynamic: hasDynamic,
    initialHtml: escapeTextNode(initialText),
    runtimeExpr: runtimeParts.length === 0 ? "''" : runtimeParts.join(' + '),
  }
}

function formatPreservingLeadingNewline(tagLower: string, innerHtml: string): string {
  if (
    (tagLower === 'textarea' || tagLower === 'pre') &&
    (innerHtml.startsWith('\n') || innerHtml.startsWith('\r\n'))
  ) {
    return `\n${innerHtml}`
  }
  return innerHtml
}
