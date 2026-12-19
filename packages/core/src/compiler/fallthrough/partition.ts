import {
  NODE_TYPES,
  getModifierName,
  type TemplateDirectiveNode,
  type TemplateElementNode,
  type TemplatePropNode,
} from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { VueStaticCompileError } from '../../types.js'
import { parseJsExpression, sliceNodeSource } from '../../utils/ast.js'
import { toCamelCase, toEmitCallbackName, toKebabCase } from '../../utils/html.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'
import {
  buildStaticSubstitutions,
  collectPropDerivedNames,
  tryEvalInitialPropValue,
} from '../render-helpers.js'
import type { RenderComponentOptions } from '../static-render.js'
import type { ChildEventCallback } from '../variants/binding-types.js'
import type { FallthroughLayer } from './index.js'
import { canForwardParentPropExpr } from './prop-forward.js'

const SUPPORTED_COMPONENT_MODEL_MODIFIERS = new Set(['trim', 'number'])

export interface PartitionedChildProps {
  passedProps: Record<string, unknown>
  runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; line?: number }>
  eventCallbacks: ChildEventCallback[]
  fallthroughLayers: FallthroughLayer[] | undefined
}

function resolveComponentModelTarget(
  rawExpr: string,
  opts: RenderComponentOptions,
  staticSubs: ReadonlyMap<string, unknown>,
  loc: TemplateDirectiveNode['loc'],
): { assignLhs: string; modelTargetVar?: string } {
  const file = opts.sfc.filePath
  if (!rawExpr) {
    throw new VueStaticCompileError({
      code: 'INVALID_V_MODEL',
      message: '`v-model` on a component requires a writable ref or member expression.',
      file,
      line: loc.start.line,
      column: loc.start.column,
    })
  }
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    throw new VueStaticCompileError({
      code: 'INVALID_V_MODEL',
      message: `Invalid \`v-model="${rawExpr}"\` expression on component.`,
      file,
      line: loc.start.line,
      column: loc.start.column,
    })
  }
  const node = parsed.expr
  if (node.type === 'Identifier') {
    const name = node.name
    const isReadonly =
      opts.analyzed.computeds.has(name) ||
      opts.analyzed.props.some((p) => p.localName === name) ||
      opts.analyzed.staticConsts.some((c) => c.name === name) ||
      opts.analyzed.staticDataImports.some((imp) => imp.bindings.some((b) => b.localName === name))
    if (isReadonly) {
      throw new VueStaticCompileError({
        code: 'INVALID_V_MODEL',
        message: `Cannot bind \`v-model="${name}"\` to a read-only prop, computed, or static const. Use a \`ref()\`.`,
        file,
        line: loc.start.line,
        column: loc.start.column,
      })
    }
    if (opts.analyzed.refs.has(name)) {
      return {
        assignLhs: opts.analyzed.useSignalRuntime ? `${name}.value` : name,
        modelTargetVar: name,
      }
    }
    if (opts.analyzed.composableBindings.has(name)) {
      return { assignLhs: `${name}.value` }
    }
    return { assignLhs: name }
  }
  if (node.type === 'MemberExpression' && !node.optional) {
    const objRaw = sliceNodeSource(rawExpr, {
      start: node.object.start - parsed.offsetShift,
      end: node.object.end - parsed.offsetShift,
    })
    const propRaw = sliceNodeSource(rawExpr, {
      start: node.property.start - parsed.offsetShift,
      end: node.property.end - parsed.offsetShift,
    })
    const objRewritten = rewriteTemplateExpr(objRaw, opts.analyzed, staticSubs)
    const lhs = node.computed
      ? `${objRewritten}[${rewriteTemplateExpr(propRaw, opts.analyzed, staticSubs)}]`
      : `${objRewritten}.${propRaw}`
    let base: typeof node.object = node.object
    while (base.type === 'MemberExpression' && !base.optional) {
      base = base.object
    }
    const rootRef =
      base.type === 'Identifier' && opts.analyzed.refs.has(base.name) ? base.name : undefined
    return { assignLhs: lhs, ...(rootRef ? { modelTargetVar: rootRef } : {}) }
  }
  throw new VueStaticCompileError({
    code: 'INVALID_V_MODEL',
    message: `Unsupported \`v-model="${rawExpr}"\` target on component. Bind a \`ref\` or non-optional property path.`,
    file,
    line: loc.start.line,
    column: loc.start.column,
  })
}

function buildModelValueRhs(modifiers: readonly string[]): string {
  let rhs = '__v'
  if (modifiers.includes('trim')) {
    rhs = `(typeof ${rhs} === 'string' ? ${rhs}.trim() : ${rhs})`
  }
  if (modifiers.includes('number')) {
    rhs = `((__raw) => { if (__raw === '' || __raw == null) return __raw; const __n = Number(__raw); return Number.isNaN(__n) ? __raw : __n })(${rhs})`
  }
  return rhs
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
  const eventCallbacks: ChildEventCallback[] = []
  const fallthroughProps: TemplatePropNode[] = []
  const extraStaticAttrs: Array<[string, unknown]> = []

  const reactiveVars = opts.analyzed.reactiveVarNames
  const propDerived = opts.isRoot ? null : collectPropDerivedNames(opts.analyzed)
  const excludedProps = propDerived
    ? new Set([...propDerived.propNames, ...propDerived.propDerivedConsts.keys()])
    : undefined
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
        const runtimeExpr =
          propDerived &&
          canForwardParentPropExpr({
            expr,
            propNames: propDerived.propNames,
            propDerivedConsts: propDerived.propDerivedConsts,
            localStaticVars,
            scope,
          })
            ? rewriteTemplateExpr(expr, opts.analyzed, staticSubs)
            : JSON.stringify(val)
        runtimeProps.push({ key: propKey, expr: runtimeExpr })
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
            'callback',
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
      const modifiers = prop.modifiers.map(getModifierName)
      for (const mod of modifiers) {
        if (!SUPPORTED_COMPONENT_MODEL_MODIFIERS.has(mod)) {
          throw new VueStaticCompileError({
            code: 'UNSUPPORTED_V_MODEL_MODIFIER',
            message: `Unsupported \`v-model\` modifier \`.${mod}\` on component \`<${el.tag}>\`. Supported modifiers: \`.trim\`, \`.number\`.`,
            file: opts.sfc.filePath,
            line: prop.loc.start.line,
            column: prop.loc.start.column,
          })
        }
      }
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
      const { assignLhs, modelTargetVar } = resolveComponentModelTarget(
        rawExpr,
        opts,
        staticSubs,
        prop.loc,
      )
      if (acceptsProp) {
        const initialVal = tryEvalInitialPropValue(rawExpr, scope, opts.analyzed)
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
        eventCallbacks.push({
          callbackName,
          handlerExpr: `(__v) => { ${assignLhs} = ${rhs} }`,
          ...(modelTargetVar ? { modelTargetVar } : {}),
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
