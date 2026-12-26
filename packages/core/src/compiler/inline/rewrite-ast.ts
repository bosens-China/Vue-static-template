import { extractForPatternBindings } from '../../codegen/helpers/dynamic-for.js'
import {
  NODE_TYPES,
  type TemplateAttributeNode,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
  type TemplatePropNode,
} from '../../sfc/parse.js'
import { shouldScopeTemplateElement, type ScopedCssMatcher } from '../../utils/css-match.js'
import { bindDestructuredPattern } from '../../utils/expr.js'
import { toCamelCase } from '../../utils/html.js'
import { parseForDirective } from '../render-helpers.js'
import {
  makeSimpleExpr,
  makeStaticAttr,
  rewriteChildExpression,
  type InlineAstRewriteContext,
  type ProvidedInlineSlot,
} from './expr-rewrite.js'
import {
  collectCapturedParentIds,
  markIsolatedInlinedElement,
  renamePatternBindings,
} from './scope-isolation.js'
import { tryPruneTrivialInlineIfChain } from './slot-collect.js'

export {
  makeSimpleExpr,
  makeStaticAttr,
  rewriteChildExpression,
  type InlineAstRewriteContext,
  type ProvidedInlineSlot,
}

function makeSlotSubCtx(
  slotPropMap: ReadonlyMap<string, string>,
  filePath: string,
): InlineAstRewriteContext {
  return {
    exprMap: slotPropMap,
    emitVarName: null,
    emitHandlers: new Map(),
    emitHelpers: new Map(),
    slots: new Map(),
    childScopeAttr: null,
    childScopedMatcher: null,
    childSlottedMatcher: null,
    filePath,
  }
}

function cloneParentNodesWithSlotScope(
  nodes: readonly TemplateChildNode[],
  slotAttr: string | null,
  slottedMatcher: ScopedCssMatcher | null,
  slotPropMap?: ReadonlyMap<string, string>,
  filePath = '<slot>',
  locals: ReadonlySet<string> = new Set(),
): TemplateChildNode[] {
  const hasSlotProps = Boolean(slotPropMap && slotPropMap.size > 0)
  const subCtx = hasSlotProps ? makeSlotSubCtx(slotPropMap!, filePath) : null
  return nodes.map((n) => {
    if (n.type === NODE_TYPES.TEXT || n.type === NODE_TYPES.COMMENT) return { ...n }
    if (n.type === NODE_TYPES.INTERPOLATION) {
      if (!subCtx) return { ...n, content: { ...n.content } }
      return {
        ...n,
        content: makeSimpleExpr(
          rewriteChildExpression(n.content.content, subCtx, locals),
          n.content.loc,
        ),
      }
    }
    let nextLocals = locals
    let rewrittenSlotFor: string | null = null
    let parsedSlotFor: ReturnType<typeof parseForDirective> | null = null
    const forDir = n.props.find(
      (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'for',
    )
    if (forDir && subCtx) {
      parsedSlotFor = parseForDirective(forDir, filePath)
      rewrittenSlotFor = rewriteChildExpression(parsedSlotFor.sourceExpr, subCtx, locals, false)
      const loopVars = new Set(locals)
      for (const id of extractForPatternBindings(parsedSlotFor.valuePattern)) loopVars.add(id)
      if (parsedSlotFor.indexVar) {
        for (const id of extractForPatternBindings(parsedSlotFor.indexVar)) loopVars.add(id)
      }
      if (parsedSlotFor.keyVar) {
        for (const id of extractForPatternBindings(parsedSlotFor.keyVar)) loopVars.add(id)
      }
      nextLocals = loopVars
    }

    const nextProps = n.props.map((p): TemplatePropNode => {
      if (p.type === NODE_TYPES.ATTRIBUTE || !subCtx) {
        return p.type === NODE_TYPES.ATTRIBUTE
          ? { ...p }
          : { ...p, exp: p.exp ? { ...p.exp } : undefined }
      }
      if (p.name === 'for' && parsedSlotFor && rewrittenSlotFor !== null) {
        const tuple = parsedSlotFor.keyVar
          ? `(${parsedSlotFor.valuePattern}, ${parsedSlotFor.indexVar ?? '__i'}, ${parsedSlotFor.keyVar})`
          : parsedSlotFor.indexVar
            ? `(${parsedSlotFor.valuePattern}, ${parsedSlotFor.indexVar})`
            : parsedSlotFor.valuePattern
        return {
          ...p,
          exp: makeSimpleExpr(`${tuple} in (${rewrittenSlotFor})`, p.exp?.loc ?? p.loc),
        }
      }
      if (p.exp) {
        const usePreLoop = p.name === 'if' || p.name === 'else-if'
        return {
          ...p,
          exp: makeSimpleExpr(
            rewriteChildExpression(
              p.exp.content,
              subCtx,
              usePreLoop ? locals : nextLocals,
              p.name === 'on',
            ),
            p.exp.loc,
          ),
        }
      }
      if (p.name === 'bind' && p.arg?.isStatic) {
        return {
          ...p,
          exp: makeSimpleExpr(
            rewriteChildExpression(toCamelCase(p.arg.content), subCtx, nextLocals, false),
            p.loc,
          ),
        }
      }
      return { ...p, exp: undefined }
    })
    const clonedEl: TemplateElementNode = {
      ...n,
      props: nextProps,
      children: cloneParentNodesWithSlotScope(
        n.children,
        null,
        null,
        slotPropMap,
        filePath,
        nextLocals,
      ),
    }
    if (slotAttr && slottedMatcher && shouldScopeTemplateElement(clonedEl, slottedMatcher)) {
      if (!clonedEl.props.some((p) => p.type === NODE_TYPES.ATTRIBUTE && p.name === slotAttr)) {
        clonedEl.props.push(makeStaticAttr(slotAttr, clonedEl.loc))
      }
    }
    return clonedEl
  })
}

function buildScopedSlotPropMap(
  slotEl: TemplateElementNode,
  propsParam: string | null,
  ctx: InlineAstRewriteContext,
  locals: ReadonlySet<string>,
): Map<string, string> | undefined {
  const trimmed = propsParam?.trim()
  if (!trimmed) return undefined
  const passedEntries: Array<[string, string]> = []
  for (const p of slotEl.props) {
    if (p.type === NODE_TYPES.ATTRIBUTE && p.name !== 'name') {
      passedEntries.push([toCamelCase(p.name), p.value ? JSON.stringify(p.value.content) : 'true'])
    } else if (
      p.type === NODE_TYPES.DIRECTIVE &&
      p.name === 'bind' &&
      p.arg?.isStatic &&
      p.arg.content !== 'name'
    ) {
      const raw = p.exp?.content.trim() || toCamelCase(p.arg.content)
      passedEntries.push([
        toCamelCase(p.arg.content),
        `(${rewriteChildExpression(raw, ctx, locals)})`,
      ])
    }
  }
  const objExpr = `{ ${passedEntries.map(([k, v]) => `${JSON.stringify(k)}: ${v}`).join(', ')} }`
  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) return new Map([[trimmed, `(${objExpr})`]])
  const map = new Map<string, string>()
  try {
    const dummyKeys = Object.fromEntries(passedEntries.map(([k]) => [k, k]))
    const bound = bindDestructuredPattern(trimmed, dummyKeys, ctx.filePath)
    const entryMap = new Map(passedEntries)
    for (const varName of Object.keys(bound)) {
      const key = String(bound[varName])
      map.set(varName, entryMap.get(key) ?? `(${objExpr})[${JSON.stringify(key)}]`)
    }
  } catch {
    // Fallback if complex slot destructuring cannot be pre-mapped
  }
  return map
}

export function rewriteAndExpandChildTemplateNodes(
  nodes: readonly TemplateChildNode[],
  ctx: InlineAstRewriteContext,
  locals: ReadonlySet<string>,
  isolateFromParentScope: boolean,
): TemplateChildNode[] {
  const out: TemplateChildNode[] = []
  for (let idx = 0; idx < nodes.length; idx++) {
    const node = nodes[idx]!
    if (node.type === NODE_TYPES.TEXT || node.type === NODE_TYPES.COMMENT) {
      out.push({ ...node })
      continue
    }
    if (node.type === NODE_TYPES.INTERPOLATION) {
      out.push({
        ...node,
        content: makeSimpleExpr(
          rewriteChildExpression(node.content.content, ctx, locals, false),
          node.content.loc,
        ),
      })
      continue
    }

    const prunedIf = tryPruneTrivialInlineIfChain(nodes, idx, (expr) =>
      rewriteChildExpression(expr, ctx, locals, false),
    )
    if (prunedIf.pruned === 'all') {
      idx = prunedIf.nextIdx
      if (prunedIf.winner) {
        out.push(
          ...rewriteAndExpandChildTemplateNodes(
            [prunedIf.winner],
            ctx,
            locals,
            isolateFromParentScope,
          ),
        )
      }
      continue
    }
    if (prunedIf.pruned === 'partial') {
      idx = prunedIf.nextIdx
      out.push(
        ...rewriteAndExpandChildTemplateNodes(
          prunedIf.liveBranches,
          ctx,
          locals,
          isolateFromParentScope,
        ),
      )
      continue
    }

    if (node.tag === 'slot') {
      const nameAttr = node.props.find(
        (p): p is TemplateAttributeNode => p.type === NODE_TYPES.ATTRIBUTE && p.name === 'name',
      )
      const slotName = nameAttr?.value?.content || 'default'
      const provided = ctx.slots.get(slotName)
      if (provided) {
        const slotAttr =
          ctx.childScopeAttr && ctx.childSlottedMatcher ? `${ctx.childScopeAttr}-s` : null
        const slotPropMap = buildScopedSlotPropMap(node, provided.propsParam, ctx, locals)
        out.push(
          ...cloneParentNodesWithSlotScope(
            provided.nodes,
            slotAttr,
            ctx.childSlottedMatcher,
            slotPropMap,
            ctx.filePath,
          ),
        )
      } else if (node.children.length > 0) {
        out.push(...rewriteAndExpandChildTemplateNodes(node.children, ctx, locals, true))
      }
      continue
    }

    let nextLocals = locals
    let elemCtx = ctx
    const forDir = node.props.find(
      (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'for',
    )
    let rewrittenForSource: string | null = null
    let parsedFor: ReturnType<typeof parseForDirective> | null = null
    if (forDir) {
      parsedFor = parseForDirective(forDir, ctx.filePath)
      rewrittenForSource = rewriteChildExpression(parsedFor.sourceExpr, ctx, locals, false)
      const capturedIds = collectCapturedParentIds(ctx)
      const rawBindings = [
        ...extractForPatternBindings(parsedFor.valuePattern),
        ...(parsedFor.indexVar ? extractForPatternBindings(parsedFor.indexVar) : []),
        ...(parsedFor.keyVar ? extractForPatternBindings(parsedFor.keyVar) : []),
      ]
      const renameMap = new Map<string, string>()
      const childLoopVars = new Set(locals)
      for (const id of rawBindings) {
        if (capturedIds.has(id)) {
          let candidate = `__inl_${id}`
          let suffix = 2
          while (
            capturedIds.has(candidate) ||
            childLoopVars.has(candidate) ||
            ctx.exprMap.has(candidate)
          ) {
            candidate = `__inl_${id}${suffix++}`
          }
          renameMap.set(id, candidate)
          childLoopVars.add(candidate)
        } else {
          childLoopVars.add(id)
        }
      }
      if (renameMap.size > 0) {
        parsedFor = {
          ...parsedFor,
          valuePattern: renamePatternBindings(parsedFor.valuePattern, renameMap),
          indexVar: parsedFor.indexVar
            ? renamePatternBindings(parsedFor.indexVar, renameMap)
            : null,
          keyVar: parsedFor.keyVar ? renamePatternBindings(parsedFor.keyVar, renameMap) : null,
        }
        const nextExprMap = new Map(ctx.exprMap)
        for (const [oldId, freshId] of renameMap) nextExprMap.set(oldId, freshId)
        elemCtx = { ...ctx, exprMap: nextExprMap }
      }
      nextLocals = childLoopVars
    }

    const nextProps: TemplatePropNode[] = []
    for (const p of node.props) {
      if (p.type === NODE_TYPES.ATTRIBUTE) {
        nextProps.push({ ...p })
      } else if (p.name === 'for' && parsedFor && rewrittenForSource !== null) {
        const tuple = parsedFor.keyVar
          ? `(${parsedFor.valuePattern}, ${parsedFor.indexVar ?? '__i'}, ${parsedFor.keyVar})`
          : parsedFor.indexVar
            ? `(${parsedFor.valuePattern}, ${parsedFor.indexVar})`
            : parsedFor.valuePattern
        nextProps.push({
          type: NODE_TYPES.DIRECTIVE,
          name: 'for',
          exp: makeSimpleExpr(`${tuple} in (${rewrittenForSource})`, p.exp?.loc ?? p.loc),
          modifiers: p.modifiers,
          loc: p.loc,
        })
      } else if (p.exp) {
        const usePreLoop = p.name === 'if' || p.name === 'else-if'
        nextProps.push({
          ...p,
          exp: makeSimpleExpr(
            rewriteChildExpression(
              p.exp.content,
              usePreLoop ? ctx : elemCtx,
              usePreLoop ? locals : nextLocals,
              p.name === 'on',
            ),
            p.exp.loc,
          ),
        })
      } else if (p.name === 'bind' && p.arg?.isStatic) {
        nextProps.push({
          ...p,
          exp: makeSimpleExpr(
            rewriteChildExpression(toCamelCase(p.arg.content), elemCtx, nextLocals, false),
            p.loc,
          ),
        })
      } else {
        nextProps.push({ ...p })
      }
    }

    const clonedEl: TemplateElementNode = {
      ...node,
      props: nextProps,
      children: rewriteAndExpandChildTemplateNodes(node.children, elemCtx, nextLocals, true),
    }
    if (
      ctx.childScopeAttr &&
      ctx.childScopedMatcher &&
      shouldScopeTemplateElement(node, ctx.childScopedMatcher) &&
      !clonedEl.props.some((p) => p.type === NODE_TYPES.ATTRIBUTE && p.name === ctx.childScopeAttr)
    ) {
      clonedEl.props.push(makeStaticAttr(ctx.childScopeAttr, clonedEl.loc))
    }
    if (isolateFromParentScope) markIsolatedInlinedElement(clonedEl)
    out.push(clonedEl)
  }
  return out
}
