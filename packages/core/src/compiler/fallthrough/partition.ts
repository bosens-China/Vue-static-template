import { NODE_TYPES, type TemplateElementNode, type TemplatePropNode } from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { VueStaticCompileError } from '../../types.js'
import { toCamelCase, toEmitCallbackName, toKebabCase } from '../../utils/html.js'
import {
  evaluateStaticExpression,
  isDynamicExpression,
  rewriteExpressionForRuntime,
} from '../../utils/expr.js'
import { normalizeEventHandlerExpr, parseJsExpression } from '../../utils/ast.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'
import { expandSpreadBinds } from '../dynamic-mount/spread-bind.js'
import {
  buildStaticSubstitutions,
  collectPropDerivedNames,
  getRuntimeExcludedStaticNames,
  tryEvalInitialPropValue,
} from '../render-helpers.js'
import type { RenderComponentOptions } from '../static-render.js'
import type { ChildEventCallback } from '../variants/binding-types.js'
import type { FallthroughLayer } from './index.js'
import {
  buildModelAssignStmt,
  buildModelValueRhs,
  resolveModelTarget,
  validateModelModifiers,
} from './model.js'
import { canForwardParentPropExpr } from './prop-forward.js'
import { collectLocaleDerivedInfo, doesExprTouchLocale } from '../routing/i18n-lift.js'
import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'

export interface PartitionedChildProps {
  passedProps: Record<string, unknown>
  runtimeProps: Array<{
    key: string
    expr: string
    isDynamic?: boolean
    liftAsI18n?: boolean
    line?: number
  }>
  eventCallbacks: ChildEventCallback[]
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

  const passedProps: Record<string, unknown> = {}
  const runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; line?: number }> = []
  const eventCallbacks: ChildEventCallback[] = []
  const fallthroughProps: TemplatePropNode[] = []

  const reactiveVars = opts.analyzed.reactiveVarNames
  const propDerived = opts.isRoot ? null : collectPropDerivedNames(opts.analyzed, true)
  const isLocaleActive = Boolean(opts.pageCtx.i18n || opts.pageCtx.pageContext.locale !== undefined)
  const localeInfo =
    !opts.isRoot && isLocaleActive
      ? collectLocaleDerivedInfo(
          opts.analyzed,
          propDerived
            ? new Set([...propDerived.propNames, ...propDerived.propDerivedConsts.keys()])
            : undefined,
        )
      : null
  const localeNames = localeInfo
    ? new Set([...localeInfo.destructuredLocaleNames, ...localeInfo.localeAliasConsts])
    : undefined
  const excludedProps = getRuntimeExcludedStaticNames(opts.analyzed, opts.isRoot)
  const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)

  const props = expandSpreadBinds(el.props, childAnalyzed, (expr) =>
    isDynamicExpression(expr, reactiveVars, localStaticVars),
  )
  for (const prop of props) {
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
          let hasFallthroughKey = false
          if (obj && typeof obj === 'object') {
            for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
              const camel = toCamelCase(k)
              if (declaredPropKeys.has(camel)) {
                passedProps[camel] = v
                runtimeProps.push({ key: camel, expr: JSON.stringify(v) ?? 'undefined' })
              } else {
                hasFallthroughKey = true
              }
            }
          }
          if (hasFallthroughKey) {
            fallthroughProps.push(prop)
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
        const canForward =
          propDerived &&
          canForwardParentPropExpr({
            expr,
            propNames: propDerived.propNames,
            propDerivedConsts: propDerived.propDerivedConsts,
            localStaticVars,
            scope,
            localeNames,
          })
        if (canForward) {
          runtimeProps.push({
            key: propKey,
            expr: rewriteTemplateExpr(expr, opts.analyzed, staticSubs),
          })
        } else {
          const serialized = trySerializeStaticJsValue(val)
          const liftAsI18n = Boolean(
            localeInfo &&
            serialized !== null &&
            doesExprTouchLocale(expr, opts.analyzed, localeInfo),
          )
          runtimeProps.push({
            key: propKey,
            expr: serialized ?? JSON.stringify(val) ?? 'undefined',
            ...(liftAsI18n ? { liftAsI18n: true } : {}),
          })
        }
      } else {
        const initialVal = tryEvalInitialPropValue(expr, scope, opts.analyzed, localStaticVars)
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
          handlerExpr: buildComponentEventCallback(
            prop.exp.content.trim(),
            opts.analyzed,
            staticSubs,
          ),
        })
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
          file: opts.sfc.filePath,
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const modifiers = validateModelModifiers(prop, el.tag, opts.sfc.filePath, 'component')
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
          file: opts.sfc.filePath,
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const rawExpr = prop.exp?.content.trim() ?? ''
      const { assignLhs, modelTargetVar, isMemberTarget, safeRefMember } = resolveModelTarget({
        rawExpr,
        analyzed: opts.analyzed,
        staticSubs,
        file: opts.sfc.filePath,
        loc: prop.loc,
        kind: 'component',
      })
      if (acceptsProp) {
        const initialVal = tryEvalInitialPropValue(rawExpr, scope, opts.analyzed, localStaticVars)
        if (initialVal.ok && initialVal.value !== undefined) {
          passedProps[propKey] = initialVal.value
        }
        runtimeProps.push({
          key: propKey,
          expr: rewriteTemplateExpr(rawExpr, opts.analyzed, staticSubs),
          isDynamic: true,
          line: prop.loc.start.line,
        })
      }
      if (acceptsEmit) {
        const rhs = buildModelValueRhs(modifiers)
        const assignStmt = buildModelAssignStmt(
          assignLhs,
          rhs,
          safeRefMember,
          opts.analyzed.hygiene?.reactivityAliases.isRef,
        )
        eventCallbacks.push({
          callbackName,
          handlerExpr: `(__v) => { ${assignStmt} }`,
          ...(modelTargetVar ? { modelTargetVar } : {}),
          ...(isMemberTarget ? { isMemberTarget: true } : {}),
        })
      }
      continue
    }

    if (prop.name === 'show') {
      fallthroughProps.push(prop)
    }
  }

  const childMayBeInteractive = childIsInteractive || runtimeProps.some((p) => p.isDynamic)
  const nextLayers: FallthroughLayer[] = []
  if (fallthroughProps.length > 0) {
    nextLayers.push({
      props: fallthroughProps,
      declaredPropKeys,
      scope,
      localStaticVars,
      sfc: opts.sfc,
      analyzed: opts.analyzed,
      componentPrefix: opts.componentPrefix,
      isRoot: opts.isRoot,
      bindings: opts.bindings,
      scopeAttr: opts.scopeAttr,
      scopeMatcher: opts.scopeMatcher,
      isComponentRoot: Boolean(
        inheritParentScope && forwardedInstanceAttr && !childMayBeInteractive,
      ),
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

const EVENT_ARGS = '__args'
const EMPTY_NAMES: ReadonlySet<string> = new Set()
const EVENT_ARG_RENAMES: ReadonlyMap<string, string> = new Map([['$event', `${EVENT_ARGS}[0]`]])

function isHandlerReference(raw: string): boolean {
  try {
    const { expr } = parseJsExpression(raw)
    return expr.type === 'Identifier' || expr.type === 'MemberExpression'
  } catch {
    return false
  }
}

/**
 * Compile a component `@event` binding into the callback passed to the child.
 * Handler references (`handle`, `obj.handle`) are forwarded as-is; inline
 * calls (`handle(5)`, `emit('close', $event)`) must run on emit, not at init,
 * so they are wrapped like native listeners with `$event` bound to the first
 * emitted argument (matching Vue's inline component handler semantics).
 */
function buildComponentEventCallback(
  raw: string,
  analyzed: AnalyzedScript,
  staticSubs: ReadonlyMap<string, unknown>,
): string {
  const clean = normalizeEventHandlerExpr(raw)
  if (isHandlerReference(clean)) {
    return rewriteTemplateExpr(clean, analyzed, staticSubs, EMPTY_NAMES, 'callback')
  }
  const withArgs = clean.includes('$event')
    ? rewriteExpressionForRuntime(
        clean,
        EMPTY_NAMES,
        EMPTY_NAMES,
        new Map(),
        EMPTY_NAMES,
        EVENT_ARG_RENAMES,
      )
    : clean
  const body = rewriteTemplateExpr(withArgs, analyzed, staticSubs, new Set([EVENT_ARGS]), true)
  return `(...${EVENT_ARGS}) => { ${body} }`
}
