import {
  NODE_TYPES,
  getModifierName,
  type ParsedSfc,
  type TemplatePropNode,
} from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import { elementMatchesScopedCss, type ElementMatchInput } from '../../utils/css-match.js'
import {
  BOOLEAN_HTML_ATTRS,
  mergeClassStrings,
  mergeStyleStrings,
  normalizeClass,
  normalizeStyle,
  toCamelCase,
} from '../../utils/html.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { applyInitialDynamicAttr } from '../../utils/initial-eval.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'
import { nextScopedCounter, registerElementRef, type ComponentRenderBindings } from '../context.js'
import {
  buildStaticSubstitutions,
  collectPropDerivedNames,
  tryEvalInitialValue,
} from '../render-helpers.js'

export interface FallthroughLayer {
  props: TemplatePropNode[]
  declaredPropKeys?: ReadonlySet<string>
  scope: Record<string, unknown>
  localStaticVars: ReadonlySet<string>
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  componentPrefix: string
  isRoot: boolean
  bindings: ComponentRenderBindings
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  isComponentRoot: boolean
}

export interface ElementAttrState {
  attrs: Map<string, string | boolean>
  staticClass: string
  staticStyle: string
  initialHiddenByShow: boolean
  hasDynamicClass: boolean
  hasDynamicId: boolean
  hasDynamicAttr: boolean
}

export function applyStaticEntry(state: ElementAttrState, name: string, value: unknown): void {
  if (name === 'key') return
  if (name === 'class') {
    state.staticClass = mergeClassStrings(state.staticClass, normalizeClass(value))
  } else if (name === 'style') {
    state.staticStyle = mergeStyleStrings(state.staticStyle, normalizeStyle(value))
  } else if (BOOLEAN_HTML_ATTRS.has(name)) {
    if (value) state.attrs.set(name, true)
    else state.attrs.delete(name)
  } else if (value !== null && value !== undefined && value !== false) {
    state.attrs.set(name, String(value))
  } else {
    state.attrs.delete(name)
  }
}

export function applyFallthroughLayers(
  elTag: string,
  layers: FallthroughLayer[],
  state: ElementAttrState,
): void {
  const layerRefs = new Map<
    FallthroughLayer,
    { attrName: string; attrValue: string; explicit: boolean }
  >()

  // Pass 1: apply all static fallthrough attributes in declaration order
  for (const layer of layers) {
    const reactiveVars = layer.analyzed.reactiveVarNames

    for (const prop of layer.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (prop.name === 'class') {
          state.staticClass = mergeClassStrings(state.staticClass, prop.value?.content)
        } else if (prop.name === 'style') {
          state.staticStyle = mergeStyleStrings(state.staticStyle, prop.value?.content)
        } else if (prop.name === 'ref') {
          const refVal = prop.value?.content ?? ''
          if (refVal) {
            const attrName = state.attrs.has('data-ref') ? 'data-p-ref' : 'data-ref'
            state.attrs.set(attrName, refVal)
            layerRefs.set(layer, { attrName, attrValue: refVal, explicit: true })
            if (layer.isComponentRoot) {
              layer.bindings.rootElementSelectors.add(`${attrName}=${refVal}`)
            }
          }
        } else {
          state.attrs.set(prop.name, prop.value ? prop.value.content : true)
        }
        continue
      }

      if (prop.name === 'bind') {
        if (!prop.arg) {
          const expr = prop.exp?.content.trim() ?? '{}'
          if (!isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) {
            const obj = evaluateStaticExpression(
              expr,
              layer.scope,
              layer.sfc.filePath,
              prop.loc.start.line,
            )
            if (obj && typeof obj === 'object') {
              for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
                if (layer.declaredPropKeys?.has(toCamelCase(k))) continue
                applyStaticEntry(state, k, v)
              }
            }
          }
          continue
        }
        const attrName = prop.arg.content
        if (attrName === 'key') continue
        const expr = prop.exp?.content.trim() || toCamelCase(attrName)
        if (!isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) {
          const val = evaluateStaticExpression(
            expr,
            layer.scope,
            layer.sfc.filePath,
            prop.loc.start.line,
          )
          applyStaticEntry(state, attrName, val)
        }
        continue
      }

      if (prop.name === 'show') {
        const expr = prop.exp?.content.trim() ?? 'true'
        if (!isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) {
          if (
            !evaluateStaticExpression(expr, layer.scope, layer.sfc.filePath, prop.loc.start.line)
          ) {
            state.staticStyle = mergeStyleStrings(state.staticStyle, 'display: none')
          }
        }
      }
    }
  }

  // Pass 2: register dynamic fallthrough bindings & native event listeners into each layer's parent bindings
  for (const layer of layers) {
    const reactiveVars = layer.analyzed.reactiveVarNames
    const excludedProps = layer.isRoot
      ? undefined
      : new Set([
          ...layer.analyzed.props.map((p) => p.localName),
          ...collectPropDerivedNames(layer.analyzed).propDerivedConsts.keys(),
        ])
    const staticSubs = buildStaticSubstitutions(layer.scope, reactiveVars, excludedProps)

    const ensureLayerRef = (
      preferred: string,
    ): { attrName: string; attrValue: string; varName: string } => {
      const existing = layerRefs.get(layer)
      if (existing) {
        const varName = registerElementRef(
          layer.bindings,
          existing.attrName,
          existing.attrValue,
          existing.explicit ? existing.attrValue : preferred,
        )
        if (layer.isComponentRoot) {
          layer.bindings.rootElementSelectors.add(`${existing.attrName}=${existing.attrValue}`)
        }
        return { attrName: existing.attrName, attrValue: existing.attrValue, varName }
      }
      const attrName = state.attrs.has('data-ref') ? 'data-p-ref' : 'data-ref'
      const id = `${layer.componentPrefix}-${elTag}-${nextScopedCounter(layer.bindings, elTag)}`
      state.attrs.set(attrName, id)
      layerRefs.set(layer, { attrName, attrValue: id, explicit: false })
      if (layer.isComponentRoot) {
        layer.bindings.rootElementSelectors.add(`${attrName}=${id}`)
      }
      const varName = registerElementRef(layer.bindings, attrName, id, preferred)
      return { attrName, attrValue: id, varName }
    }

    for (const prop of layer.props) {
      if (prop.type !== NODE_TYPES.DIRECTIVE) continue

      if (prop.name === 'bind') {
        if (!prop.arg) {
          const expr = prop.exp?.content.trim() ?? '{}'
          if (isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) {
            state.hasDynamicClass = true
            state.hasDynamicId = true
            state.hasDynamicAttr = true
            layer.bindings.needsBindHelper = true
            layer.bindings.needsClassHelper = true
            layer.bindings.needsStyleHelper = true
            const ref = ensureLayerRef(elTag)
            layer.bindings.attrBindings.push({
              ...ref,
              targetAttr: '*',
              expr: rewriteTemplateExpr(expr, layer.analyzed, staticSubs),
              staticClass: state.staticClass || undefined,
              staticStyle: state.staticStyle || undefined,
            })
          }
          continue
        }

        const attrName = prop.arg.content
        if (attrName === 'key') continue
        const expr = prop.exp?.content.trim() || toCamelCase(attrName)
        if (!isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) continue

        const ref = ensureLayerRef(attrName)
        if (attrName === 'class') {
          state.hasDynamicClass = true
          layer.bindings.needsClassHelper = true
        } else if (attrName === 'style') {
          state.hasDynamicAttr = true
          layer.bindings.needsStyleHelper = true
        } else if (attrName === 'id') {
          state.hasDynamicId = true
        } else {
          state.hasDynamicAttr = true
        }
        layer.bindings.attrBindings.push({
          ...ref,
          targetAttr: attrName,
          expr: rewriteTemplateExpr(expr, layer.analyzed, staticSubs),
          staticClass: attrName === 'class' ? state.staticClass : undefined,
          staticStyle: attrName === 'style' ? state.staticStyle : undefined,
          isBoolean: BOOLEAN_HTML_ATTRS.has(attrName),
        })
        applyInitialDynamicAttr(
          attrName,
          expr,
          layer.scope,
          layer.analyzed,
          state.attrs,
          layer.localStaticVars,
        )
        continue
      }

      if (prop.name === 'show') {
        const expr = prop.exp?.content.trim() ?? 'true'
        if (!isDynamicExpression(expr, reactiveVars, layer.localStaticVars)) continue
        state.hasDynamicAttr = true
        const ref = ensureLayerRef('show')
        layer.bindings.showBindings.push({
          ...ref,
          expr: rewriteTemplateExpr(expr, layer.analyzed, staticSubs),
        })
        if (
          tryEvalInitialValue(expr, layer.scope, layer.analyzed, layer.localStaticVars) === false
        ) {
          state.initialHiddenByShow = true
        }
        continue
      }

      if (prop.name === 'on' && prop.arg && prop.exp) {
        const ref = ensureLayerRef(elTag)
        layer.bindings.eventBindings.push({
          ...ref,
          eventName: prop.arg.content,
          handlerExpr: rewriteTemplateExpr(
            prop.exp.content.trim(),
            layer.analyzed,
            staticSubs,
            new Set(['$event']),
            true,
          ),
          modifiers: prop.modifiers.map(getModifierName),
        })
      }
    }
  }
}

export function applyFallthroughScopedCss(
  layers: FallthroughLayer[],
  attrs: Map<string, string | boolean>,
  matchInput: ElementMatchInput,
): void {
  for (const layer of layers) {
    if (layer.scopeAttr && elementMatchesScopedCss(layer.scopeMatcher, matchInput)) {
      attrs.set(layer.scopeAttr, true)
    }
  }
}
