import { NODE_TYPES, getModifierName, type TemplateElementNode } from '../sfc/parse.js'
import {
  BOOLEAN_HTML_ATTRS,
  VOID_HTML_TAGS,
  escapeHtml,
  mergeClassStrings,
  mergeStyleStrings,
  normalizeClass,
  normalizeStyle,
  serializeAttributes,
  toCamelCase,
} from '../utils/html.js'
import { evaluateStaticExpression, isDynamicExpression } from '../utils/expr.js'
import { rewriteTemplateExpr } from '../codegen/signal-codegen.js'
import { elementMatchesScopedCss } from '../utils/css-match.js'
import { applyInitialDynamicAttr } from '../utils/initial-eval.js'
import { nextScopedCounter, registerElementRef } from './context.js'
import {
  buildStaticSubstitutions,
  checkDynamicTreeHelpers,
  collectPropDerivedNames,
  findDirective,
  parseForExpression,
  resolveImportedComponent,
  stripDirectives,
  tryEvalInitialValue,
} from './render-helpers.js'
import {
  renderChildComponentTag,
  renderSlotElement,
  tryPrerenderDynamicFor,
  type NodesRenderer,
} from './child-render.js'
import { renderForEntriesHtml, type RenderComponentOptions } from './static-render.js'
import { applyFallthroughLayers, applyFallthroughScopedCss } from './fallthrough/index.js'
import { tryRenderSoleSlotDynamicFor } from './variants/slot-for.js'

export async function renderElement(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope: boolean,
  instanceAttr: string | undefined,
  renderNodes: NodesRenderer,
): Promise<string> {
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
    )
  }

  const attrs = new Map<string, string | boolean>()
  const reactiveVars = opts.analyzed.reactiveVarNames
  const excludedProps = opts.isRoot
    ? undefined
    : new Set([
        ...opts.analyzed.props.map((p) => p.localName),
        ...collectPropDerivedNames(opts.analyzed).propDerivedConsts.keys(),
      ])
  const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)

  let staticClass = ''
  let staticStyle = ''
  let explicitRefValue: string | null = null
  let htmlDirectiveContent: string | null = null
  let inputType = 'text'
  let hasDynamicClass = false
  let hasDynamicId = false
  let hasDynamicAttr = false

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'class') {
        staticClass = mergeClassStrings(staticClass, prop.value?.content)
      } else if (prop.name === 'style') {
        staticStyle = mergeStyleStrings(staticStyle, prop.value?.content)
      } else if (prop.name === 'ref') {
        explicitRefValue = prop.value?.content ?? ''
        attrs.set('data-ref', explicitRefValue)
        if (instanceAttr) {
          opts.bindings.rootElementSelectors.add(`data-ref=${explicitRefValue}`)
        }
      } else {
        if (prop.name === 'type' && prop.value) inputType = prop.value.content
        attrs.set(prop.name, prop.value ? prop.value.content : true)
      }
    }
  }

  const ensureRef = (
    preferred: string,
  ): { attrName: string; attrValue: string; varName: string } => {
    if (explicitRefValue) {
      const varName = registerElementRef(
        opts.bindings,
        'data-ref',
        explicitRefValue,
        explicitRefValue,
      )
      if (instanceAttr) opts.bindings.rootElementSelectors.add(`data-ref=${explicitRefValue}`)
      return { attrName: 'data-ref', attrValue: explicitRefValue, varName }
    }
    const existingRef = attrs.get('data-ref')
    if (typeof existingRef === 'string') {
      const varName = registerElementRef(opts.bindings, 'data-ref', existingRef, preferred)
      if (instanceAttr) opts.bindings.rootElementSelectors.add(`data-ref=${existingRef}`)
      return { attrName: 'data-ref', attrValue: existingRef, varName }
    }
    const id = `${opts.componentPrefix}-${el.tag}-${nextScopedCounter(opts.bindings, el.tag)}`
    attrs.set('data-ref', id)
    if (instanceAttr) opts.bindings.rootElementSelectors.add(`data-ref=${id}`)
    const varName = registerElementRef(opts.bindings, 'data-ref', id, preferred)
    return { attrName: 'data-ref', attrValue: id, varName }
  }

  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.DIRECTIVE) continue

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const expr = prop.exp?.content.trim() ?? '{}'
        if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          const obj = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
          if (obj && typeof obj === 'object') {
            for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
              if (k === 'class') staticClass = mergeClassStrings(staticClass, normalizeClass(v))
              else if (k === 'style')
                staticStyle = mergeStyleStrings(staticStyle, normalizeStyle(v))
              else if (BOOLEAN_HTML_ATTRS.has(k)) {
                if (v) attrs.set(k, true)
              } else if (v !== null && v !== undefined && v !== false) {
                attrs.set(k, String(v))
              }
            }
          }
        } else {
          hasDynamicClass = true
          hasDynamicId = true
          hasDynamicAttr = true
          const ref = ensureRef(el.tag)
          opts.bindings.attrBindings.push({
            ...ref,
            targetAttr: '*',
            expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
          })
        }
        continue
      }

      const attrName = prop.arg.content
      if (attrName === 'key') continue
      const expr = prop.exp?.content.trim() || toCamelCase(attrName)

      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
        if (attrName === 'class') staticClass = mergeClassStrings(staticClass, normalizeClass(val))
        else if (attrName === 'style')
          staticStyle = mergeStyleStrings(staticStyle, normalizeStyle(val))
        else if (BOOLEAN_HTML_ATTRS.has(attrName)) {
          if (val) attrs.set(attrName, true)
        } else if (val !== null && val !== undefined && val !== false) {
          attrs.set(attrName, String(val))
        }
      } else {
        const ref = ensureRef(attrName)
        if (attrName === 'class') {
          hasDynamicClass = true
          opts.bindings.needsClassHelper = true
        } else if (attrName === 'style') {
          opts.bindings.needsStyleHelper = true
        } else if (attrName === 'id') {
          hasDynamicId = true
        } else {
          hasDynamicAttr = true
        }
        opts.bindings.attrBindings.push({
          ...ref,
          targetAttr: attrName,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
          staticClass: attrName === 'class' ? staticClass : undefined,
          staticStyle: attrName === 'style' ? staticStyle : undefined,
          isBoolean: BOOLEAN_HTML_ATTRS.has(attrName),
        })
        applyInitialDynamicAttr(attrName, expr, scope, opts.analyzed, attrs)
      }
      continue
    }

    if (prop.name === 'show') {
      const expr = prop.exp?.content.trim() ?? 'true'
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        if (!evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)) {
          staticStyle = mergeStyleStrings(staticStyle, 'display: none')
        }
      } else {
        const ref = ensureRef('show')
        opts.bindings.showBindings.push({
          ...ref,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
        })
        if (tryEvalInitialValue(expr, scope, opts.analyzed) === false) {
          staticStyle = mergeStyleStrings(staticStyle, 'display: none')
        }
      }
      continue
    }

    if (prop.name === 'html') {
      const expr = prop.exp?.content.trim() ?? "''"
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
        htmlDirectiveContent = val == null ? '' : String(val)
      } else {
        const ref = ensureRef('html')
        opts.bindings.htmlBindings.push({
          ...ref,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
        })
        htmlDirectiveContent = ''
      }
      continue
    }

    if (prop.name === 'model') {
      const targetVar = prop.exp?.content.trim() ?? ''
      const ref = ensureRef(targetVar || el.tag)
      opts.bindings.modelBindings.push({
        ...ref,
        targetVar,
        tag: el.tag.toLowerCase(),
        inputType: inputType.toLowerCase(),
      })
      continue
    }

    if (prop.name === 'on' && prop.arg && prop.exp) {
      const ref = ensureRef(el.tag)
      opts.bindings.eventBindings.push({
        ...ref,
        eventName: prop.arg.content,
        handlerExpr: rewriteTemplateExpr(
          prop.exp.content.trim(),
          opts.analyzed,
          staticSubs,
          new Set(['$event']),
          true,
        ),
        modifiers: prop.modifiers.map(getModifierName),
      })
    }
  }

  if (inheritParentScope && opts.fallthroughLayers?.length) {
    const attrState = {
      attrs,
      staticClass,
      staticStyle,
      hasDynamicClass,
      hasDynamicId,
      hasDynamicAttr,
    }
    applyFallthroughLayers(el.tag, opts.fallthroughLayers, attrState)
    staticClass = attrState.staticClass
    staticStyle = attrState.staticStyle
    hasDynamicClass = attrState.hasDynamicClass
    hasDynamicId = attrState.hasDynamicId
    hasDynamicAttr = attrState.hasDynamicAttr
  }

  if (staticClass) attrs.set('class', staticClass)
  if (staticStyle) attrs.set('style', staticStyle)

  const matchInput = {
    tag: el.tag,
    classes: new Set(staticClass.split(/\s+/).filter(Boolean)),
    id: typeof attrs.get('id') === 'string' ? (attrs.get('id') as string) : null,
    attrNames: new Set([...attrs.keys()].map((k) => k.toLowerCase())),
    hasDynamicClass,
    hasDynamicId,
    hasDynamicAttr,
  }
  if (opts.scopeAttr && elementMatchesScopedCss(opts.scopeMatcher, matchInput)) {
    attrs.set(opts.scopeAttr, true)
  }
  if (
    inheritParentScope &&
    opts.parentScopeAttr &&
    elementMatchesScopedCss(opts.parentScopeMatcher, matchInput)
  ) {
    attrs.set(opts.parentScopeAttr, true)
  }
  if (inheritParentScope && opts.fallthroughLayers?.length) {
    applyFallthroughScopedCss(opts.fallthroughLayers, attrs, matchInput)
  }
  if (instanceAttr) attrs.set('data-c', instanceAttr)

  if (VOID_HTML_TAGS.has(el.tag.toLowerCase())) {
    return `<${el.tag}${serializeAttributes(attrs)}>`
  }

  const meaningful = el.children.filter(
    (c) => !(c.type === NODE_TYPES.TEXT && !c.content.trim()) && c.type !== NODE_TYPES.COMMENT,
  )
  if (htmlDirectiveContent === null && meaningful.length === 1) {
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
        const parsed = parseForExpression(
          childFor.exp?.content.trim() ?? '',
          opts.sfc.filePath,
          childFor.loc.start.line,
        )
        if (isDynamicExpression(parsed.sourceExpr, reactiveVars, localStaticVars)) {
          const listId = `${opts.componentPrefix}-list-${nextScopedCounter(opts.bindings, 'list')}`
          attrs.set('data-list', listId)
          if (instanceAttr) opts.bindings.rootElementSelectors.add(`data-list=${listId}`)
          const varName = registerElementRef(opts.bindings, 'data-list', listId, listId)
          const stripped = stripDirectives(only, new Set(['for']))
          const prerender = await tryPrerenderDynamicFor(
            stripped,
            parsed,
            scope,
            opts,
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
            templateNode: stripped,
            staticScope: { ...scope },
            prerendered: prerender.ok,
          })
          checkDynamicTreeHelpers([stripped], opts.bindings)
          return `<${el.tag}${serializeAttributes(attrs)}>${prerender.html}</${el.tag}>`
        }
      }
    } else if (only.type === NODE_TYPES.INTERPOLATION) {
      const expr = only.content.content.trim()
      if (isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const ref = ensureRef(expr)
        opts.bindings.textBindings.push({
          ...ref,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
        })
        const initialVal = tryEvalInitialValue(expr, scope, opts.analyzed)
        return `<${el.tag}${serializeAttributes(attrs)}>${escapeHtml(initialVal)}</${el.tag}>`
      }
    }
  }

  const childrenHtml =
    htmlDirectiveContent !== null
      ? htmlDirectiveContent
      : await renderNodes(el.children, scope, opts, localStaticVars, false)

  return `<${el.tag}${serializeAttributes(attrs)}>${childrenHtml}</${el.tag}>`
}
