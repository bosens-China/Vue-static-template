import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type TemplateDirectiveNode,
  type TemplateElementNode,
  type TemplatePropNode,
} from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { toCamelCase, toEmitCallbackName, toKebabCase } from '../../utils/html.js'
import { validateModelModifiers } from '../fallthrough/model.js'
import type { DynamicMountWalkInfo } from './check.js'
import { expandSpreadBinds } from './spread-bind.js'
import type { DynamicMountEventSpec, DynamicMountPropSpec } from './types.js'

const CONTROL_DIRECTIVES = new Set(['if', 'else-if', 'else', 'for'])

export interface PartitionedDynamicMountProps {
  declaredPropKeys: ReadonlySet<string>
  staticPassedProps: Record<string, unknown>
  reactivePropKeys: Set<string>
  runtimeProps: DynamicMountPropSpec[]
  eventCallbacks: DynamicMountEventSpec[]
  controlDirectives: TemplateDirectiveNode[]
  fallthroughProps: TemplatePropNode[]
  keyProp: TemplatePropNode | null
}

export function partitionDynamicMountProps(
  el: TemplateElementNode,
  childAnalyzed: AnalyzedScript,
  walkCtx: DynamicMountWalkInfo,
): PartitionedDynamicMountProps {
  const declaredPropKeys = new Set<string>()
  for (const p of childAnalyzed.props) {
    declaredPropKeys.add(p.propName)
    declaredPropKeys.add(toCamelCase(p.propName))
    declaredPropKeys.add(p.localName)
  }
  for (const m of childAnalyzed.models.values()) {
    declaredPropKeys.add(m.propName)
    declaredPropKeys.add(toCamelCase(m.propName))
  }
  const declaredEmitKeys = new Set<string>()
  for (const evt of childAnalyzed.emitEvents) {
    declaredEmitKeys.add(evt)
    declaredEmitKeys.add(toCamelCase(evt))
    declaredEmitKeys.add(toKebabCase(evt))
    declaredEmitKeys.add(toEmitCallbackName(evt))
  }

  const staticPassedProps: Record<string, unknown> = {}
  const reactivePropKeys = new Set<string>()
  const runtimeProps: DynamicMountPropSpec[] = []
  const eventCallbacks: DynamicMountEventSpec[] = []
  const controlDirectives: TemplateDirectiveNode[] = []
  const fallthroughProps: TemplatePropNode[] = []
  let keyProp: TemplatePropNode | null = null

  walkCtx.opts.pageCtx.withRuntime(() => {
    const props = expandSpreadBinds(el.props, childAnalyzed, (expr) =>
      isDynamicExpression(expr, walkCtx.reactiveVars, walkCtx.localVars),
    )
    for (const prop of props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (prop.name === 'key') {
          keyProp = prop
          continue
        }
        const propKey = toCamelCase(prop.name)
        if (declaredPropKeys.has(propKey)) {
          const val = prop.value ? prop.value.content : true
          staticPassedProps[propKey] = val
          runtimeProps.push({
            key: propKey,
            rawExpr: JSON.stringify(val),
            isDynamic: false,
            staticValue: val,
            isChildReactive: false,
          })
        } else {
          fallthroughProps.push(prop)
        }
        continue
      }

      if (CONTROL_DIRECTIVES.has(prop.name)) {
        controlDirectives.push(prop)
        continue
      }

      if (prop.name === 'bind') {
        if (!prop.arg) {
          const expr = prop.exp?.content.trim() ?? '{}'
          if (isDynamicExpression(expr, walkCtx.reactiveVars, walkCtx.localVars)) {
            fallthroughProps.push(prop)
          } else {
            const obj = evaluateStaticExpression(
              expr,
              walkCtx.scope,
              walkCtx.sfc.filePath,
              prop.loc.start.line,
            )
            let hasFallthrough = false
            if (obj && typeof obj === 'object') {
              for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
                const camel = toCamelCase(k)
                if (declaredPropKeys.has(camel)) {
                  staticPassedProps[camel] = v
                  runtimeProps.push({
                    key: camel,
                    rawExpr: JSON.stringify(v) ?? 'undefined',
                    isDynamic: false,
                    staticValue: v,
                    isChildReactive: false,
                  })
                } else {
                  hasFallthrough = true
                }
              }
            }
            if (hasFallthrough) fallthroughProps.push(prop)
          }
          continue
        }
        if (prop.arg.content === 'key') {
          keyProp = prop
          continue
        }
        const propKey = toCamelCase(prop.arg.content)
        if (!declaredPropKeys.has(propKey)) {
          fallthroughProps.push(prop)
          continue
        }
        const expr = prop.exp?.content.trim() || propKey
        if (!isDynamicExpression(expr, walkCtx.reactiveVars, walkCtx.localVars)) {
          const val = evaluateStaticExpression(
            expr,
            walkCtx.scope,
            walkCtx.sfc.filePath,
            prop.loc.start.line,
          )
          staticPassedProps[propKey] = val
          runtimeProps.push({
            key: propKey,
            rawExpr: JSON.stringify(val) ?? 'undefined',
            isDynamic: false,
            staticValue: val,
            isChildReactive: false,
          })
        } else {
          reactivePropKeys.add(propKey)
          runtimeProps.push({
            key: propKey,
            rawExpr: expr,
            isDynamic: true,
            isChildReactive: true,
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
          eventCallbacks.push({ callbackName, rawHandlerExpr: prop.exp.content.trim() })
        } else {
          fallthroughProps.push(prop)
        }
        continue
      }

      if (prop.name === 'model') {
        if (prop.arg && !prop.arg.isStatic) {
          throw new VueStaticCompileError({
            code: 'INVALID_V_MODEL',
            message: 'Dynamic `v-model:[arg]` argument is not supported on components.',
            file: walkCtx.sfc.filePath,
            line: prop.loc.start.line,
            column: prop.loc.start.column,
          })
        }
        const modifiers = validateModelModifiers(prop, el.tag, walkCtx.sfc.filePath, 'component')
        const propKey = prop.arg ? toCamelCase(prop.arg.content) : 'modelValue'
        const emitEvent = `update:${propKey}`
        const callbackName = toEmitCallbackName(emitEvent)
        const acceptsProp = declaredPropKeys.has(propKey)
        const acceptsEmit =
          declaredEmitKeys.has(emitEvent) ||
          declaredEmitKeys.has(callbackName) ||
          declaredPropKeys.has(callbackName)
        if (!acceptsProp && !acceptsEmit) {
          throw new VueStaticCompileError({
            code: 'UNSUPPORTED_COMPONENT_V_MODEL',
            message: `Component \`<${el.tag}>\` does not declare prop \`${propKey}\` or emit \`'${emitEvent}'\` required by \`${prop.rawName ?? 'v-model'}\`.`,
            file: walkCtx.sfc.filePath,
            line: prop.loc.start.line,
            column: prop.loc.start.column,
          })
        }
        const rawExpr = prop.exp?.content.trim() ?? ''
        if (acceptsProp) {
          reactivePropKeys.add(propKey)
          runtimeProps.push({
            key: propKey,
            rawExpr,
            isDynamic: true,
            isChildReactive: true,
            isModel: true,
            line: prop.loc.start.line,
          })
        }
        if (acceptsEmit) {
          eventCallbacks.push({
            callbackName,
            rawHandlerExpr: rawExpr,
            isModel: true,
            modelModifiers: modifiers,
            loc: prop.loc,
          })
        }
        continue
      }

      if (prop.name === 'show') {
        fallthroughProps.push(prop)
      }
    }
  })

  return {
    declaredPropKeys,
    staticPassedProps,
    reactivePropKeys,
    runtimeProps,
    eventCallbacks,
    controlDirectives,
    fallthroughProps,
    keyProp,
  }
}
