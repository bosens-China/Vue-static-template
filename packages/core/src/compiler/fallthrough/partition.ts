import { NODE_TYPES, type TemplateElementNode, type TemplatePropNode } from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { toCamelCase, toEmitCallbackName, toKebabCase } from '../../utils/html.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'
import {
  buildStaticSubstitutions,
  collectPropDerivedNames,
  tryEvalInitialPropValue,
} from '../render-helpers.js'
import type { RenderComponentOptions } from '../static-render.js'
import type { FallthroughLayer } from './index.js'

export interface PartitionedChildProps {
  passedProps: Record<string, unknown>
  runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; line?: number }>
  eventCallbacks: Array<{ callbackName: string; handlerExpr: string }>
  fallthroughLayers: FallthroughLayer[] | undefined
}

export function partitionChildProps(
  el: TemplateElementNode,
  childAnalyzed: AnalyzedScript,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope: boolean,
  forwardedInstanceAttr?: string,
  childIsInteractive = false,
): PartitionedChildProps {
  const declaredPropKeys = new Set<string>()
  for (const p of childAnalyzed.props) {
    declaredPropKeys.add(p.propName)
    declaredPropKeys.add(toCamelCase(p.propName))
    declaredPropKeys.add(p.localName)
  }
  const declaredEmitKeys = new Set<string>()
  for (const evt of childAnalyzed.emitEvents) {
    declaredEmitKeys.add(evt)
    declaredEmitKeys.add(toCamelCase(evt))
    declaredEmitKeys.add(toKebabCase(evt))
    declaredEmitKeys.add(toEmitCallbackName(evt))
  }

  const passedProps: Record<string, unknown> = {}
  const runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; line?: number }> = []
  const eventCallbacks: Array<{ callbackName: string; handlerExpr: string }> = []
  const fallthroughProps: TemplatePropNode[] = []
  const extraStaticAttrs: Array<[string, unknown]> = []

  const reactiveVars = opts.analyzed.reactiveVarNames
  const excludedProps = opts.isRoot
    ? undefined
    : new Set([
        ...opts.analyzed.props.map((p) => p.localName),
        ...collectPropDerivedNames(opts.analyzed).propDerivedConsts.keys(),
      ])
  const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'key') continue
      const propKey = toCamelCase(prop.name)
      if (declaredPropKeys.has(propKey)) {
        const val = prop.value ? prop.value.content : true
        passedProps[propKey] = val
        runtimeProps.push({ key: propKey, expr: JSON.stringify(val) })
      } else {
        fallthroughProps.push(prop)
      }
      continue
    }

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const expr = prop.exp?.content.trim() ?? '{}'
        if (isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          fallthroughProps.push(prop)
        } else {
          const obj = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
          if (obj && typeof obj === 'object') {
            for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
              const camel = toCamelCase(k)
              if (declaredPropKeys.has(camel)) {
                passedProps[camel] = v
                runtimeProps.push({ key: camel, expr: JSON.stringify(v) })
              } else {
                extraStaticAttrs.push([k, v])
              }
            }
          }
        }
        continue
      }
      if (prop.arg.content === 'key') continue
      const propKey = toCamelCase(prop.arg.content)
      if (!declaredPropKeys.has(propKey)) {
        fallthroughProps.push(prop)
        continue
      }
      const expr = prop.exp?.content.trim() || propKey
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
        passedProps[propKey] = val
        runtimeProps.push({ key: propKey, expr: JSON.stringify(val) })
      } else {
        const initialVal = tryEvalInitialPropValue(expr, scope, opts.analyzed)
        if (initialVal.ok && initialVal.value !== undefined) {
          passedProps[propKey] = initialVal.value
        }
        runtimeProps.push({
          key: propKey,
          expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
          isDynamic: true,
          line: prop.loc.start.line,
        })
      }
      continue
    }

    if (prop.name === 'on' && prop.arg && prop.exp) {
      const evtName = prop.arg.content
      const callbackName = toEmitCallbackName(evtName)
      if (
        declaredEmitKeys.has(evtName) ||
        declaredEmitKeys.has(toCamelCase(evtName)) ||
        declaredEmitKeys.has(callbackName) ||
        declaredPropKeys.has(callbackName)
      ) {
        eventCallbacks.push({
          callbackName,
          handlerExpr: rewriteTemplateExpr(
            prop.exp.content.trim(),
            opts.analyzed,
            staticSubs,
            new Set(),
            true,
          ),
        })
      } else {
        fallthroughProps.push(prop)
      }
      continue
    }

    if (prop.name === 'show') {
      fallthroughProps.push(prop)
    }
  }

  const nextLayers: FallthroughLayer[] = []
  if (fallthroughProps.length > 0 || extraStaticAttrs.length > 0) {
    nextLayers.push({
      props: fallthroughProps,
      extraStaticAttrs,
      scope,
      localStaticVars,
      sfc: opts.sfc,
      analyzed: opts.analyzed,
      componentPrefix: opts.componentPrefix,
      isRoot: opts.isRoot,
      bindings: opts.bindings,
      scopeAttr: opts.scopeAttr,
      scopeMatcher: opts.scopeMatcher,
      isComponentRoot: Boolean(inheritParentScope && forwardedInstanceAttr && !childIsInteractive),
    })
  }
  if (inheritParentScope && opts.fallthroughLayers?.length) {
    nextLayers.push(...opts.fallthroughLayers)
  }

  return {
    passedProps,
    runtimeProps,
    eventCallbacks,
    fallthroughLayers: nextLayers.length > 0 ? nextLayers : undefined,
  }
}
