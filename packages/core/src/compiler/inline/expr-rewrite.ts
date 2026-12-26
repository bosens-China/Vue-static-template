import type { CallExpression, Expression } from 'oxc-parser'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type AstLoc,
  type TemplateAttributeNode,
  type TemplateChildNode,
  type TemplateSimpleExpressionNode,
} from '../../sfc/parse.js'
import {
  analyzeAstScope,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  normalizeEventHandlerExpr,
  parseJsExpression,
  stripTsExpressionForEval,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'
import { applyPatches, isBindingIdentifierPosition } from '../../utils/expr.js'
import { toCamelCase } from '../../utils/html.js'
import { collectPropDerivedNames } from '../../utils/initial-eval.js'
import { buildStaticSlotsMap } from '../variants/slot-for.js'
import type { EmitForwardHelperInfo } from './stateless-check.js'

const NON_UNDEFINED_LITERAL_RE = /^(?:true|false|null|-?\d+(?:\.\d+)?|'[^'\\]*'|"[^"\\]*")$/

export function formatInlinedPropExpr(
  passedExpr: string | undefined,
  defaultCode: string | null,
): string {
  if (passedExpr === undefined) {
    return defaultCode !== null ? `(${defaultCode})` : 'undefined'
  }
  if (defaultCode === null || NON_UNDEFINED_LITERAL_RE.test(passedExpr.trim())) {
    return `(${passedExpr})`
  }
  return `(((__p) => __p === undefined ? (${defaultCode}) : __p)(${passedExpr}))`
}

export interface ProvidedInlineSlot {
  propsParam: string | null
  nodes: TemplateChildNode[]
}

export interface InlineAstRewriteContext {
  exprMap: ReadonlyMap<string, string>
  emitVarName: string | null
  emitHandlers: ReadonlyMap<string, string>
  emitHelpers: ReadonlyMap<string, EmitForwardHelperInfo>
  slots: ReadonlyMap<string, ProvidedInlineSlot>
  slotsMap?: Readonly<Record<string, true>>
  childScopeAttr: string | null
  childScopedMatcher: ScopedCssMatcher | null
  childSlottedMatcher: ScopedCssMatcher | null
  filePath: string
}

export function makeSimpleExpr(
  content: string,
  loc: AstLoc,
  isStatic = false,
): TemplateSimpleExpressionNode {
  return { type: NODE_TYPES.SIMPLE_EXPRESSION, content, isStatic, loc }
}

export function makeStaticAttr(name: string, loc: AstLoc, val?: string): TemplateAttributeNode {
  return {
    type: NODE_TYPES.ATTRIBUTE,
    name,
    value: val !== undefined ? { type: NODE_TYPES.TEXT, content: val, loc } : undefined,
    loc,
  }
}

function isBareHandlerExpr(raw: string): boolean {
  try {
    const { expr } = parseJsExpression(raw)
    return expr.type === 'Identifier' || expr.type === 'MemberExpression'
  } catch {
    return false
  }
}

function replaceDollarEventInHandler(
  handlerExpr: string,
  payloadAccess: string,
): { code: string; used: boolean } {
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(handlerExpr)
  } catch {
    return { code: handlerExpr, used: false }
  }
  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const patches: Array<{ start: number; end: number; replacement: string }> = []
  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (node.type !== 'Identifier' || node.name !== '$event') return undefined
      if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
        return false
      }
      if (scope.find_owner('$event') !== null) return false
      patches.push({ start: node.start - shift, end: node.end - shift, replacement: payloadAccess })
      return false
    },
    analysis,
  )
  return { code: applyPatches(handlerExpr, patches), used: patches.length > 0 }
}

function formatEmittedParentCall(
  eventName: string,
  emittedArgs: readonly string[],
  emitHandlers: ReadonlyMap<string, string>,
): string {
  const handler = emitHandlers.get(toCamelCase(eventName)) ?? emitHandlers.get(eventName)
  if (!handler) {
    return emittedArgs.length > 0 ? `void (${emittedArgs.join(', ')})` : 'undefined'
  }
  if (isBareHandlerExpr(handler)) {
    return `(${handler})(${emittedArgs.join(', ')})`
  }
  const replaced = replaceDollarEventInHandler(handler, '__e[0]')
  if (replaced.used || emittedArgs.length > 0) {
    return `((...__e) => (${replaced.code}))(${emittedArgs.join(', ')})`
  }
  return `(${handler})`
}

export function rewriteChildExpression(
  rawExpr: string,
  ctx: InlineAstRewriteContext,
  localVars: ReadonlySet<string>,
  isEvent = false,
): string {
  let stripped = isEvent ? normalizeEventHandlerExpr(rawExpr) : rawExpr.trim()
  if (!stripped) return stripped
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(stripped)
    const tsStripped = stripTsExpressionForEval(stripped, parsed.expr)
    if (tsStripped !== stripped) {
      stripped = tsStripped
      parsed = parseJsExpression(stripped)
    }
  } catch {
    return stripped
  }

  if (isEvent && parsed.expr.type === 'Identifier' && !localVars.has(parsed.expr.name)) {
    const helper = ctx.emitHelpers.get(parsed.expr.name)
    if (helper) {
      const paramMap = new Map<string, string>()
      if (helper.params[0]) paramMap.set(helper.params[0], '$event')
      const subCtx: InlineAstRewriteContext = {
        ...ctx,
        exprMap: new Map([...ctx.exprMap, ...paramMap]),
      }
      const args = helper.argExprs.map((a) => rewriteChildExpression(a, subCtx, localVars, false))
      return formatEmittedParentCall(helper.eventName, args, ctx.emitHandlers)
    }
  }

  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  const rootScope = analysis.rootScope
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  const isShadowed = (name: string, scope: typeof rootScope): boolean => {
    if (localVars.has(name)) return true
    const owner = scope.find_owner(name)
    return owner !== null && owner !== rootScope
  }

  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (node.type === 'CallExpression') {
        const call = node as CallExpression
        if (call.callee.type === 'Identifier' && !isShadowed(call.callee.name, scope)) {
          const calleeName = call.callee.name
          if (
            (calleeName === '$emit' || calleeName === ctx.emitVarName) &&
            call.arguments.length >= 1
          ) {
            const evtName = getStringLiteralValue(call.arguments[0])
            if (evtName) {
              const args = call.arguments
                .slice(1)
                .map((a) =>
                  rewriteChildExpression(
                    stripped.slice((a as Expression).start - shift, (a as Expression).end - shift),
                    ctx,
                    localVars,
                    false,
                  ),
                )
              patches.push({
                start: call.start - shift,
                end: call.end - shift,
                replacement: formatEmittedParentCall(evtName, args, ctx.emitHandlers),
              })
              return false
            }
          }
          const helper = ctx.emitHelpers.get(calleeName)
          if (helper) {
            const callArgs = call.arguments.map((a) =>
              rewriteChildExpression(
                stripped.slice((a as Expression).start - shift, (a as Expression).end - shift),
                ctx,
                localVars,
                false,
              ),
            )
            const paramMap = new Map<string, string>()
            helper.params.forEach((p, idx) => paramMap.set(p, callArgs[idx] ?? 'undefined'))
            const subCtx: InlineAstRewriteContext = {
              ...ctx,
              exprMap: new Map([...ctx.exprMap, ...paramMap]),
            }
            const emittedArgs = helper.argExprs.map((a) =>
              rewriteChildExpression(a, subCtx, localVars, false),
            )
            patches.push({
              start: call.start - shift,
              end: call.end - shift,
              replacement: formatEmittedParentCall(helper.eventName, emittedArgs, ctx.emitHandlers),
            })
            return false
          }
        }
      }

      if (
        node.type === 'MemberExpression' &&
        node.object.type === 'Identifier' &&
        node.object.name === '$slots' &&
        !isShadowed('$slots', scope) &&
        ctx.slotsMap
      ) {
        const slotKey =
          !node.computed && node.property.type === 'Identifier'
            ? node.property.name
            : node.computed
              ? getStringLiteralValue(node.property)
              : null
        if (slotKey !== null) {
          const present = Object.prototype.hasOwnProperty.call(ctx.slotsMap, slotKey)
          patches.push({
            start: node.start - shift,
            end: node.end - shift,
            replacement: present ? 'true' : 'undefined',
          })
          return false
        }
      }

      if (node.type !== 'Identifier') return undefined
      if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
        return false
      }
      if (isShadowed(node.name, scope)) return false
      const mapped = ctx.exprMap.get(node.name)
      if (mapped === undefined) return false

      if (parent?.type === 'Property' && parent.shorthand && key === 'value') {
        patches.push({
          start: parent.start - shift,
          end: parent.end - shift,
          replacement: `${node.name}: ${mapped}`,
        })
        return false
      }
      patches.push({ start: node.start - shift, end: node.end - shift, replacement: mapped })
      return false
    },
    analysis,
  )

  return applyPatches(stripped, patches)
}

export function buildChildInlineBaseContext(params: {
  childFilePath: string
  childAnalyzed: AnalyzedScript
  baseChildScope: Record<string, unknown>
  passedPropExprs: ReadonlyMap<string, string>
  emitHandlers: ReadonlyMap<string, string>
  emitHelpers: ReadonlyMap<string, EmitForwardHelperInfo>
  providedSlots: ReadonlyMap<string, ProvidedInlineSlot>
  hoistedImportRenames?: ReadonlyMap<string, string>
}): InlineAstRewriteContext {
  const {
    childFilePath,
    childAnalyzed,
    baseChildScope,
    passedPropExprs,
    emitHandlers,
    emitHelpers,
    providedSlots,
    hoistedImportRenames,
  } = params
  const exprMap = new Map<string, string>()
  if (hoistedImportRenames) {
    for (const [childName, hostName] of hoistedImportRenames) {
      exprMap.set(childName, hostName)
    }
  }
  for (const [staticKey, staticVal] of Object.entries(baseChildScope)) {
    const serialized = trySerializeStaticJsValue(staticVal)
    if (serialized !== null) exprMap.set(staticKey, `(${serialized})`)
  }

  const slotsMap = buildStaticSlotsMap(providedSlots)
  exprMap.set('$slots', `(${trySerializeStaticJsValue(slotsMap) ?? '{}'})`)

  const baseRewriteCtx: InlineAstRewriteContext = {
    exprMap,
    emitVarName: childAnalyzed.emitVarName,
    emitHandlers,
    emitHelpers,
    slots: providedSlots,
    slotsMap,
    childScopeAttr: null,
    childScopedMatcher: null,
    childSlottedMatcher: null,
    filePath: childFilePath,
  }

  for (const propDef of childAnalyzed.props) {
    const camel = toCamelCase(propDef.propName)
    const rewrittenDefault =
      propDef.defaultExpr !== null
        ? rewriteChildExpression(propDef.defaultExpr, baseRewriteCtx, new Set())
        : null
    exprMap.set(
      propDef.localName,
      formatInlinedPropExpr(passedPropExprs.get(camel), rewrittenDefault),
    )
  }

  const { propDerivedConsts } = collectPropDerivedNames(childAnalyzed)
  for (const sc of childAnalyzed.staticConsts) {
    if (!propDerivedConsts.has(sc.name) && sc.name in baseChildScope) {
      const serialized = trySerializeStaticJsValue(baseChildScope[sc.name])
      if (serialized !== null) {
        exprMap.set(sc.name, `(${serialized})`)
        continue
      }
    }
    exprMap.set(sc.name, `(${rewriteChildExpression(sc.initExpr, baseRewriteCtx, new Set())})`)
  }

  return baseRewriteCtx
}
