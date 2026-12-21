import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type TemplateAttributeNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
  type TemplatePropNode,
} from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import {
  normalizeEventHandlerExpr,
  parseJsExpression,
  stripTsExpressionForEval,
} from '../../utils/ast.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { mergeClassStrings, mergeStyleStrings, toCamelCase } from '../../utils/html.js'
import type { CompilePageContext } from '../context.js'
import {
  buildModelValueRhs,
  resolveModelTarget,
  validateModelModifiers,
} from '../fallthrough/model.js'
import { makeSimpleExpr, makeStaticAttr } from './expr-rewrite.js'
import type { EmitForwardHelperInfo } from './stateless-check.js'

export function stripTsExprSafe(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return trimmed
  try {
    const parsed = parseJsExpression(trimmed)
    return stripTsExpressionForEval(trimmed, parsed.expr)
  } catch {
    return trimmed
  }
}

export function partitionInlinedCallSiteProps(params: {
  el: TemplateElementNode
  parentAnalyzed: AnalyzedScript
  childAnalyzed: AnalyzedScript
  emitHelpers: ReadonlyMap<string, EmitForwardHelperInfo>
  parentReactiveVars: ReadonlySet<string>
  parentLocalVars: ReadonlySet<string>
  parentScope: Record<string, unknown>
  parentFilePath: string
  pageCtx: CompilePageContext
}): {
  passedPropExprs: Map<string, string>
  emitHandlers: Map<string, string>
  controlDirectives: TemplateDirectiveNode[]
  fallthroughProps: TemplatePropNode[]
  keyProp: TemplatePropNode | null
} {
  const {
    el,
    parentAnalyzed,
    childAnalyzed,
    emitHelpers,
    parentReactiveVars,
    parentLocalVars,
    parentScope,
    parentFilePath,
    pageCtx,
  } = params

  const declaredPropsByCamel = new Map<string, (typeof childAnalyzed.props)[number]>()
  for (const p of childAnalyzed.props) declaredPropsByCamel.set(toCamelCase(p.propName), p)
  const declaredEmits = new Set<string>()
  for (const evt of childAnalyzed.emitEvents) {
    declaredEmits.add(evt)
    declaredEmits.add(toCamelCase(evt))
  }
  for (const h of emitHelpers.values()) {
    declaredEmits.add(h.eventName)
    declaredEmits.add(toCamelCase(h.eventName))
  }

  const passedPropExprs = new Map<string, string>()
  const emitHandlers = new Map<string, string>()
  const controlDirectives: TemplateDirectiveNode[] = []
  const fallthroughProps: TemplatePropNode[] = []
  let keyProp: TemplatePropNode | null = null

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'key') {
        keyProp = { ...prop }
        continue
      }
      const camel = toCamelCase(prop.name)
      if (declaredPropsByCamel.has(camel)) {
        passedPropExprs.set(camel, prop.value ? JSON.stringify(prop.value.content) : 'true')
      } else {
        fallthroughProps.push({ ...prop })
      }
      continue
    }

    if (
      prop.name === 'if' ||
      prop.name === 'else-if' ||
      prop.name === 'else' ||
      prop.name === 'for'
    ) {
      controlDirectives.push({ ...prop })
      continue
    }
    if (prop.name === 'slot') continue

    if (prop.name === 'model') {
      if (prop.arg && !prop.arg.isStatic) {
        throw new VueStaticCompileError({
          code: 'INVALID_V_MODEL',
          message: 'Dynamic `v-model:[arg]` argument is not supported on components.',
          file: parentFilePath,
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const modifiers = validateModelModifiers(prop, el.tag, parentFilePath, 'component')
      const propKey = prop.arg ? toCamelCase(prop.arg.content) : 'modelValue'
      const emitEvent = `update:${propKey}`
      const emitKey = toCamelCase(emitEvent)
      const acceptsProp = declaredPropsByCamel.has(propKey)
      const acceptsEmit =
        declaredEmits.has(emitKey) ||
        declaredEmits.has(emitEvent) ||
        Boolean(childAnalyzed.emitVarName)
      if (!acceptsProp && !acceptsEmit) {
        throw new VueStaticCompileError({
          code: 'UNSUPPORTED_COMPONENT_V_MODEL',
          message: `Component \`<${el.tag}>\` does not declare prop \`${propKey}\` or emit \`'${emitEvent}'\` required by \`${prop.rawName ?? 'v-model'}\`.`,
          file: parentFilePath,
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const rawTarget = stripTsExprSafe(prop.exp?.content ?? '')
      const runtimeLoopVars = new Set(
        [...parentReactiveVars].filter((v) => !parentAnalyzed.reactiveVarNames.has(v)),
      )
      resolveModelTarget({
        rawExpr: rawTarget,
        analyzed: parentAnalyzed,
        staticSubs: new Map(),
        file: parentFilePath,
        loc: prop.loc,
        kind: 'component',
        localVars: runtimeLoopVars,
      })
      if (acceptsProp) passedPropExprs.set(propKey, rawTarget)
      if (acceptsEmit) {
        emitHandlers.set(
          emitKey,
          `${rawTarget} = ${buildModelValueRhs(modifiers, '$event', false)}`,
        )
      }
      continue
    }

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const rawSpread = stripTsExprSafe(prop.exp?.content ?? '{}')
        if (!isDynamicExpression(rawSpread, parentReactiveVars, parentLocalVars)) {
          const val = pageCtx.withRuntime(() =>
            evaluateStaticExpression(rawSpread, parentScope, parentFilePath, prop.loc.start.line),
          )
          if (val && typeof val === 'object') {
            for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
              const serialized = trySerializeStaticJsValue(v) ?? 'undefined'
              const camel = toCamelCase(k)
              if (declaredPropsByCamel.has(camel)) passedPropExprs.set(camel, serialized)
              else if (typeof v === 'string') fallthroughProps.push(makeStaticAttr(k, prop.loc, v))
            }
          }
        } else {
          for (const [camel, def] of declaredPropsByCamel) {
            if (!passedPropExprs.has(camel)) {
              const propExpr =
                def.propName !== camel
                  ? `((${rawSpread})?.[${JSON.stringify(camel)}] ?? (${rawSpread})?.[${JSON.stringify(def.propName)}])`
                  : `(${rawSpread})?.[${JSON.stringify(camel)}]`
              passedPropExprs.set(camel, propExpr)
            }
          }
          if (declaredPropsByCamel.size === 0) {
            fallthroughProps.push({
              ...prop,
              exp: makeSimpleExpr(rawSpread, prop.exp?.loc ?? prop.loc),
            })
          } else {
            const excludedKeys = new Set<string>()
            for (const [camel, def] of declaredPropsByCamel) {
              excludedKeys.add(camel)
              excludedKeys.add(def.propName)
            }
            const filteredExpr = `Object.fromEntries(Object.entries((${rawSpread}) ?? {}).filter(([__k]) => !${JSON.stringify([...excludedKeys])}.includes(__k)))`
            fallthroughProps.push({
              ...prop,
              exp: makeSimpleExpr(filteredExpr, prop.exp?.loc ?? prop.loc),
            })
          }
        }
        continue
      }
      if (prop.arg.isStatic && prop.arg.content === 'key') {
        keyProp = { ...prop }
        continue
      }
      const camel = toCamelCase(prop.arg.content)
      const rawVal = stripTsExprSafe(prop.exp?.content.trim() || camel)
      if (declaredPropsByCamel.has(camel)) passedPropExprs.set(camel, rawVal)
      else fallthroughProps.push({ ...prop })
      continue
    }

    if (prop.name === 'on' && prop.arg && prop.exp) {
      const evtName = prop.arg.content
      const camelEvt = toCamelCase(evtName)
      if (declaredEmits.has(evtName) || declaredEmits.has(camelEvt) || childAnalyzed.emitVarName) {
        emitHandlers.set(camelEvt, stripTsExprSafe(normalizeEventHandlerExpr(prop.exp.content)))
      }
      if (!declaredEmits.has(evtName) && !declaredEmits.has(camelEvt)) {
        fallthroughProps.push({ ...prop })
      }
      continue
    }

    fallthroughProps.push({ ...prop })
  }

  return { passedPropExprs, emitHandlers, controlDirectives, fallthroughProps, keyProp }
}

export function mergeFallthroughPropsOntoSingleRoot(
  rootEl: TemplateElementNode,
  fallthroughProps: readonly TemplatePropNode[],
): void {
  if (fallthroughProps.length === 0) return

  let parentStaticClass = ''
  let parentStaticStyle = ''
  const parentDynClasses: TemplateDirectiveNode[] = []
  const parentDynStyles: TemplateDirectiveNode[] = []
  const otherProps: TemplatePropNode[] = []

  for (const p of fallthroughProps) {
    if (p.type === NODE_TYPES.ATTRIBUTE) {
      if (p.name === 'class')
        parentStaticClass = mergeClassStrings(parentStaticClass, p.value?.content)
      else if (p.name === 'style')
        parentStaticStyle = mergeStyleStrings(parentStaticStyle, p.value?.content)
      else otherProps.push({ ...p })
    } else if (p.name === 'bind' && p.arg?.isStatic && p.arg.content === 'class') {
      parentDynClasses.push(p)
    } else if (p.name === 'bind' && p.arg?.isStatic && p.arg.content === 'style') {
      parentDynStyles.push(p)
    } else {
      otherProps.push({ ...p })
    }
  }

  if (parentStaticClass) {
    const existing = rootEl.props.find(
      (p): p is TemplateAttributeNode => p.type === NODE_TYPES.ATTRIBUTE && p.name === 'class',
    )
    if (existing) {
      existing.value = {
        type: NODE_TYPES.TEXT,
        content: mergeClassStrings(existing.value?.content, parentStaticClass),
        loc: existing.loc,
      }
    } else {
      rootEl.props.push(makeStaticAttr('class', rootEl.loc, parentStaticClass))
    }
  }

  if (parentStaticStyle) {
    const existing = rootEl.props.find(
      (p): p is TemplateAttributeNode => p.type === NODE_TYPES.ATTRIBUTE && p.name === 'style',
    )
    if (existing) {
      existing.value = {
        type: NODE_TYPES.TEXT,
        content: mergeStyleStrings(existing.value?.content, parentStaticStyle),
        loc: existing.loc,
      }
    } else {
      rootEl.props.push(makeStaticAttr('style', rootEl.loc, parentStaticStyle))
    }
  }

  for (const dc of parentDynClasses) {
    const parentExpr = dc.exp?.content.trim() || 'class'
    const existing = rootEl.props.find(
      (p): p is TemplateDirectiveNode =>
        p.type === NODE_TYPES.DIRECTIVE &&
        p.name === 'bind' &&
        Boolean(p.arg?.isStatic) &&
        p.arg?.content === 'class',
    )
    if (existing && existing.exp) {
      existing.exp = makeSimpleExpr(`[${existing.exp.content}, ${parentExpr}]`, existing.exp.loc)
    } else {
      rootEl.props.push({ ...dc })
    }
  }

  for (const ds of parentDynStyles) {
    const parentExpr = ds.exp?.content.trim() || 'style'
    const existing = rootEl.props.find(
      (p): p is TemplateDirectiveNode =>
        p.type === NODE_TYPES.DIRECTIVE &&
        p.name === 'bind' &&
        Boolean(p.arg?.isStatic) &&
        p.arg?.content === 'style',
    )
    if (existing && existing.exp) {
      existing.exp = makeSimpleExpr(`[${existing.exp.content}, ${parentExpr}]`, existing.exp.loc)
    } else {
      rootEl.props.push({ ...ds })
    }
  }

  for (const op of otherProps) {
    if (op.type === NODE_TYPES.ATTRIBUTE) {
      const idx = rootEl.props.findIndex(
        (p) => p.type === NODE_TYPES.ATTRIBUTE && p.name === op.name,
      )
      if (idx >= 0) rootEl.props[idx] = op
      else rootEl.props.push(op)
    } else if (op.name === 'bind' && op.arg?.isStatic && op.arg.content !== 'key') {
      const attrName = op.arg.content
      rootEl.props = rootEl.props.filter(
        (p) =>
          !(p.type === NODE_TYPES.ATTRIBUTE && p.name === attrName) &&
          !(
            p.type === NODE_TYPES.DIRECTIVE &&
            p.name === 'bind' &&
            p.arg?.isStatic &&
            p.arg.content === attrName
          ),
      )
      rootEl.props.push(op)
    } else {
      rootEl.props.push(op)
    }
  }
}
