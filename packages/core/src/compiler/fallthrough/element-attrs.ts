import { NODE_TYPES, getModifierName, type TemplateElementNode } from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import {
  BOOLEAN_HTML_ATTRS,
  mergeClassStrings,
  mergeStyleStrings,
  toCamelCase,
} from '../../utils/html.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'
import { elementMatchesScopedCss } from '../../utils/css-match.js'
import { applyInitialDynamicAttr } from '../../utils/initial-eval.js'
import { isIsolatedInlinedElement } from '../inline/scope-isolation.js'
import { nextScopedCounter, registerElementRef } from '../context.js'
import {
  buildStaticSubstitutions,
  getRuntimeExcludedStaticNames,
  tryEvalInitialValue,
} from '../render-helpers.js'
import type { RenderComponentOptions } from '../static-render.js'
import { splitMountRootAttrs } from '../dynamic-mount/root-attrs.js'
import type { AttrBinding } from '../variants/binding-types.js'
import {
  applyFallthroughLayers,
  assignSharedRootAttrSlots,
  applyFallthroughScopedCss,
  applyStaticEntry,
  type ElementAttrState,
} from './index.js'
import {
  applyInitialNativeModel,
  applyInitialOptionSelected,
  resolveModelTarget,
  validateModelModifiers,
} from './model.js'

export interface ResolvedElementAttributes {
  attrs: Map<string, string | boolean>
  staticSubs: Map<string, unknown>
  ensureRef: (preferred: string) => { attrName: string; attrValue: string; varName: string }
  htmlDirectiveContent: string | null
  modelTextareaBody: string | null
  selectState: { multiple: boolean; value: unknown } | undefined
}

export function resolveElementAttributesAndBindings(
  el: TemplateElementNode,
  tagLower: string,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope: boolean,
  instanceAttr: string | undefined,
): ResolvedElementAttributes {
  const reactiveVars = opts.analyzed.reactiveVarNames
  const state: ElementAttrState = {
    attrs: new Map<string, string | boolean>(),
    staticClass: '',
    staticStyle: '',
    initialHiddenByShow: false,
    hasDynamicClass: false,
    hasDynamicId: false,
    hasDynamicAttr: false,
  }
  const excludedProps = getRuntimeExcludedStaticNames(opts.analyzed, opts.isRoot)
  const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)

  const isCompRootEl = Boolean(instanceAttr || (inheritParentScope && !opts.isRoot))
  let explicitRefValue: string | null = null
  let htmlDirectiveContent: string | null = null
  let modelTextareaBody: string | null = null
  let selectState: { multiple: boolean; value: unknown } | undefined
  let inputType = 'text'

  // Pass 1: evaluate static attributes & static directives in exact declaration order
  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'class') {
        state.staticClass = mergeClassStrings(state.staticClass, prop.value?.content)
      } else if (prop.name === 'style') {
        state.staticStyle = mergeStyleStrings(state.staticStyle, prop.value?.content)
      } else if (prop.name === 'ref') {
        explicitRefValue = prop.value?.content ?? ''
        state.attrs.set('data-ref', explicitRefValue)
        if (isCompRootEl) {
          opts.bindings.rootElementSelectors.add(`data-ref=${explicitRefValue}`)
        }
      } else {
        if (prop.name === 'type' && prop.value) inputType = prop.value.content
        state.attrs.set(prop.name, prop.value ? prop.value.content : true)
      }
      continue
    }

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const expr = prop.exp?.content.trim() ?? '{}'
        if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          const obj = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
          if (obj && typeof obj === 'object') {
            for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
              if (k === 'type' && v != null && v !== false) inputType = String(v)
              applyStaticEntry(state, k, v)
            }
          }
        }
        continue
      }
      const attrName = prop.arg.content
      if (attrName === 'key') continue
      const expr = prop.exp?.content.trim() || toCamelCase(attrName)
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
        if (attrName === 'type' && val != null && val !== false) inputType = String(val)
        applyStaticEntry(state, attrName, val)
      }
      continue
    }

    if (prop.name === 'show') {
      const expr = prop.exp?.content.trim() ?? 'true'
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        if (!evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)) {
          state.staticStyle = mergeStyleStrings(state.staticStyle, 'display: none')
        }
      }
      continue
    }

    if (prop.name === 'html') {
      const expr = prop.exp?.content.trim() ?? "''"
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
        htmlDirectiveContent = val == null ? '' : String(val)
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
      if (isCompRootEl) opts.bindings.rootElementSelectors.add(`data-ref=${explicitRefValue}`)
      return { attrName: 'data-ref', attrValue: explicitRefValue, varName }
    }
    const existingRef = state.attrs.get('data-ref')
    if (typeof existingRef === 'string') {
      const varName = registerElementRef(opts.bindings, 'data-ref', existingRef, preferred)
      if (isCompRootEl) opts.bindings.rootElementSelectors.add(`data-ref=${existingRef}`)
      return { attrName: 'data-ref', attrValue: existingRef, varName }
    }
    const id = `${opts.componentPrefix}-${el.tag}-${nextScopedCounter(opts.bindings, el.tag)}`
    state.attrs.set('data-ref', id)
    if (isCompRootEl) opts.bindings.rootElementSelectors.add(`data-ref=${id}`)
    const varName = registerElementRef(opts.bindings, 'data-ref', id, preferred)
    return { attrName: 'data-ref', attrValue: id, varName }
  }

  const firstBinding = opts.bindings.attrBindings.length
  // Pass 2: register dynamic bindings & event listeners
  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.DIRECTIVE) continue

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const expr = prop.exp?.content.trim() ?? '{}'
        if (isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          state.hasDynamicClass = true
          state.hasDynamicId = true
          state.hasDynamicAttr = true
          opts.bindings.needsBindHelper = true
          opts.bindings.needsClassHelper = true
          opts.bindings.needsStyleHelper = true
          const ref = ensureRef(el.tag)
          opts.bindings.attrBindings.push({
            ...ref,
            targetAttr: '*',
            expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
            staticClass: state.staticClass || undefined,
            staticStyle: state.staticStyle || undefined,
          })
        }
        continue
      }

      const attrName = prop.arg.content
      if (attrName === 'key') continue
      const expr = prop.exp?.content.trim() || toCamelCase(attrName)
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) continue

      const ref = ensureRef(attrName)
      if (attrName === 'class') {
        state.hasDynamicClass = true
        opts.bindings.needsClassHelper = true
      } else if (attrName === 'style') {
        state.hasDynamicAttr = true
        opts.bindings.needsStyleHelper = true
      } else if (attrName === 'id') {
        state.hasDynamicId = true
      } else {
        state.hasDynamicAttr = true
      }
      opts.bindings.attrBindings.push({
        ...ref,
        targetAttr: attrName,
        expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
        staticClass: attrName === 'class' ? state.staticClass : undefined,
        staticStyle: attrName === 'style' ? state.staticStyle : undefined,
        isBoolean: BOOLEAN_HTML_ATTRS.has(attrName),
      })
      applyInitialDynamicAttr(attrName, expr, scope, opts.analyzed, state.attrs, localStaticVars)
      continue
    }

    if (prop.name === 'show') {
      const expr = prop.exp?.content.trim() ?? 'true'
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) continue
      state.hasDynamicAttr = true
      const ref = ensureRef('show')
      opts.bindings.showBindings.push({
        ...ref,
        expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
      })
      if (tryEvalInitialValue(expr, scope, opts.analyzed, localStaticVars) === false) {
        state.initialHiddenByShow = true
      }
      continue
    }

    if (prop.name === 'html') {
      const expr = prop.exp?.content.trim() ?? "''"
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) continue
      const ref = ensureRef('html')
      opts.bindings.htmlBindings.push({
        ...ref,
        expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
      })
      htmlDirectiveContent = ''
      continue
    }

    if (prop.name === 'model') {
      if (prop.arg) {
        throw new VueStaticCompileError({
          code: 'INVALID_V_MODEL',
          message: `Named \`v-model:${prop.arg.content}\` argument is not supported on native HTML element \`<${el.tag}>\`.`,
          file: opts.sfc.filePath,
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const modifiers = validateModelModifiers(prop, el.tag, opts.sfc.filePath, 'element')
      const rawExpr = prop.exp?.content.trim() ?? ''
      const resolved = resolveModelTarget({
        rawExpr,
        analyzed: opts.analyzed,
        staticSubs,
        file: opts.sfc.filePath,
        loc: prop.loc,
        kind: 'element',
      })
      const valueExpr = rewriteTemplateExpr(rawExpr, opts.analyzed, staticSubs)
      const ref = ensureRef(resolved.modelTargetVar || rawExpr || el.tag)
      const inputTypeLower = inputType.toLowerCase()
      const initialModel = applyInitialNativeModel({
        rawExpr,
        tagLower,
        inputTypeLower,
        attrs: state.attrs,
        scope,
        analyzed: opts.analyzed,
        localStaticVars,
      })
      modelTextareaBody = initialModel.textareaBody
      if (initialModel.selectState) selectState = initialModel.selectState
      opts.bindings.modelBindings.push({
        ...ref,
        rawExpr,
        valueExpr,
        assignLhs: resolved.assignLhs,
        ...(resolved.safeRefMember ? { safeRefMember: resolved.safeRefMember } : {}),
        targetVar: resolved.modelTargetVar ?? '',
        targetVars: resolved.modelTargetVars,
        tag: tagLower,
        inputType: inputTypeLower,
        modifiers,
        ...(tagLower === 'select' && Boolean(state.attrs.get('multiple'))
          ? { isMultipleSelect: true }
          : {}),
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

  const rootBindings: AttrBinding[] = []
  if (inheritParentScope && opts.fallthroughLayers?.length) {
    const bindingStarts = new Map([[opts.bindings, firstBinding]])
    for (const { bindings } of opts.fallthroughLayers) {
      if (!bindingStarts.has(bindings)) bindingStarts.set(bindings, bindings.attrBindings.length)
    }
    applyFallthroughLayers(el.tag, opts.fallthroughLayers, state)
    assignSharedRootAttrSlots(opts.fallthroughLayers, bindingStarts)
    for (const [bindings, from] of bindingStarts) {
      rootBindings.push(...bindings.attrBindings.slice(from))
    }
    // The child's next patch must retain the inherited base on this root.
    for (const binding of opts.bindings.attrBindings.slice(firstBinding)) {
      if (binding.targetAttr === 'class' || binding.targetAttr === '*') {
        binding.staticClass = state.staticClass || undefined
      }
      if (binding.targetAttr === 'style' || binding.targetAttr === '*') {
        binding.staticStyle = state.staticStyle || undefined
      }
    }
  }

  const finalize = (state: ElementAttrState): void => {
    const finalHtmlStyle = state.initialHiddenByShow
      ? mergeStyleStrings(state.staticStyle, 'display: none')
      : state.staticStyle
    if (state.staticClass) state.attrs.set('class', state.staticClass)
    if (finalHtmlStyle) state.attrs.set('style', finalHtmlStyle)

    if (tagLower === 'option' && opts.enclosingSelectValue && state.attrs.has('value')) {
      applyInitialOptionSelected(state.attrs, '', opts.enclosingSelectValue)
    }

    const matchInput = {
      tag: el.tag,
      classes: new Set(state.staticClass.split(/\s+/).filter(Boolean)),
      id: typeof state.attrs.get('id') === 'string' ? (state.attrs.get('id') as string) : null,
      attrNames: new Set([...state.attrs.keys()].map((k) => k.toLowerCase())),
      hasDynamicClass: state.hasDynamicClass,
      hasDynamicId: state.hasDynamicId,
      hasDynamicAttr: state.hasDynamicAttr,
    }
    const isolated = isIsolatedInlinedElement(el)
    if (!isolated && opts.scopeAttr && elementMatchesScopedCss(opts.scopeMatcher, matchInput)) {
      state.attrs.set(opts.scopeAttr, true)
    }
    if (
      !isolated &&
      inheritParentScope &&
      opts.parentScopeAttr &&
      elementMatchesScopedCss(opts.parentScopeMatcher, matchInput)
    ) {
      state.attrs.set(opts.parentScopeAttr, true)
    }
    if (!isolated && opts.slottedScopes?.length) {
      for (const s of opts.slottedScopes) {
        if (elementMatchesScopedCss(s.matcher, matchInput)) {
          state.attrs.set(s.attr, true)
        }
      }
    }
    if (inheritParentScope && opts.fallthroughLayers?.length) {
      applyFallthroughScopedCss(opts.fallthroughLayers, state.attrs, matchInput)
    }
    if (instanceAttr) state.attrs.set('data-c', instanceAttr)
  }
  const mountRoot = inheritParentScope
    ? opts.fallthroughLayers?.find((l) => l.mountRoot?.childFilePath === opts.sfc.filePath)
        ?.mountRoot
    : undefined
  let attrs = state.attrs
  if (mountRoot) attrs = splitMountRootAttrs(mountRoot, state, rootBindings, finalize)
  else finalize(state)

  return {
    attrs,
    staticSubs,
    ensureRef,
    htmlDirectiveContent,
    modelTextareaBody,
    selectState,
  }
}
