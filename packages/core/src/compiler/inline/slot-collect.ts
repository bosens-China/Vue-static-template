import type { Expression } from 'oxc-parser'
import { extractForPatternBindings } from '../../codegen/helpers/dynamic-for.js'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../../sfc/parse.js'
import { parseJsExpression } from '../../utils/ast.js'
import { findDirective } from '../render-helpers.js'
import { evaluateTemplateSlotCondition, hasMeaningfulSlotNodes } from '../variants/slot-for.js'
import type { ProvidedInlineSlot } from './expr-rewrite.js'

export interface InlineSlotCollectContext {
  sfc: { filePath: string }
  scope: Record<string, unknown>
  opts: { pageCtx: { withRuntime: <T>(fn: () => T) => T } }
  reactiveVars: ReadonlySet<string>
  localVars: ReadonlySet<string>
  ancestorReservedNames: ReadonlySet<string>
}

export async function collectAndInlineProvidedSlots<T extends InlineSlotCollectContext>(
  el: TemplateElementNode,
  walkCtx: T,
  inlineNodes: (nodes: readonly TemplateChildNode[], ctx: T) => Promise<TemplateChildNode[]>,
): Promise<Map<string, ProvidedInlineSlot>> {
  const slots = new Map<string, ProvidedInlineSlot>()
  const withSlotScope = (p: string | null): T =>
    p
      ? {
          ...walkCtx,
          ancestorReservedNames: new Set([
            ...walkCtx.ancestorReservedNames,
            ...extractForPatternBindings(p),
          ]),
        }
      : walkCtx

  const tagSlotDir = findDirective(el, 'slot')
  if (tagSlotDir) {
    if (hasMeaningfulSlotNodes(el.children)) {
      const propsParam = tagSlotDir.exp?.content.trim() ?? null
      const inlined = await inlineNodes(el.children, withSlotScope(propsParam))
      if (hasMeaningfulSlotNodes(inlined)) {
        slots.set(tagSlotDir.arg?.content ?? 'default', { propsParam, nodes: inlined })
      }
    }
    return slots
  }

  let prevIfMatched: boolean | null = null
  const defaultNodes: TemplateChildNode[] = []
  for (const child of el.children) {
    if (
      child.type === NODE_TYPES.COMMENT ||
      (child.type === NODE_TYPES.TEXT && !child.content.trim())
    ) {
      continue
    }
    if (child.type === NODE_TYPES.ELEMENT && child.tag === 'template') {
      const slotDir = findDirective(child, 'slot')
      if (slotDir) {
        const slotName = slotDir.arg?.content ?? 'default'
        const cond = walkCtx.opts.pageCtx.withRuntime(() =>
          evaluateTemplateSlotCondition({
            el: child,
            slotName,
            prevMatched: prevIfMatched,
            scope: walkCtx.scope,
            reactiveVars: walkCtx.reactiveVars,
            localStaticVars: walkCtx.localVars,
            filePath: walkCtx.sfc.filePath,
          }),
        )
        prevIfMatched = cond.nextMatched
        if (cond.include && hasMeaningfulSlotNodes(child.children)) {
          const propsParam = slotDir.exp?.content.trim() ?? null
          const inlined = await inlineNodes(child.children, withSlotScope(propsParam))
          if (hasMeaningfulSlotNodes(inlined)) {
            slots.set(slotName, { propsParam, nodes: inlined })
          }
        }
        continue
      }
    }
    prevIfMatched = null
    defaultNodes.push(child)
  }
  if (defaultNodes.length > 0 && !slots.has('default')) {
    const inlined = await inlineNodes(defaultNodes, walkCtx)
    if (hasMeaningfulSlotNodes(inlined)) {
      slots.set('default', { propsParam: null, nodes: inlined })
    }
  }
  return slots
}

function evalInlineBoolNode(node: Expression): boolean | null {
  if (
    node.type === 'ParenthesizedExpression' ||
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'TSNonNullExpression'
  ) {
    return evalInlineBoolNode(node.expression)
  }
  if (node.type === 'Literal') return Boolean(node.value)
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return Boolean(node.quasis[0]?.value.cooked ?? '')
  }
  if (node.type === 'Identifier') {
    if (node.name === 'undefined' || node.name === 'NaN') return false
    if (node.name === 'Infinity') return true
    return null
  }
  if (node.type === 'UnaryExpression') {
    if (node.operator === '!') {
      const inner = evalInlineBoolNode(node.argument)
      return inner === null ? null : !inner
    }
    if (
      (node.operator === '+' || node.operator === '-') &&
      node.argument.type === 'Literal' &&
      typeof node.argument.value === 'number'
    ) {
      return Boolean(node.operator === '-' ? -node.argument.value : +node.argument.value)
    }
    if (
      node.operator === 'void' &&
      (node.argument.type === 'Literal' || node.argument.type === 'Identifier')
    ) {
      return false
    }
    return null
  }
  if (node.type === 'LogicalExpression' && (node.operator === '&&' || node.operator === '||')) {
    const l = evalInlineBoolNode(node.left)
    if (node.operator === '&&' && l === false) return false
    if (node.operator === '||' && l === true) return true
    const r = evalInlineBoolNode(node.right)
    if (node.operator === '&&' && r === false) return false
    if (node.operator === '||' && r === true) return true
    if (node.operator === '&&' && l === true && r === true) return true
    if (node.operator === '||' && l === false && r === false) return false
    return null
  }
  if (node.type === 'ConditionalExpression') {
    const t = evalInlineBoolNode(node.test)
    if (t === true) return evalInlineBoolNode(node.consequent)
    if (t === false) return evalInlineBoolNode(node.alternate)
    return null
  }
  return null
}

/**
 * Evaluate compile-time constant boolean expressions produced after `$slots` or literal
 * prop substitution during stateless component inlining (e.g. `('') || undefined`, `!undefined`).
 * Returns `null` if the expression still depends on dynamic runtime values.
 */
export function tryEvalTrivialInlineBool(rawExpr: string): boolean | null {
  const trimmed = rawExpr.trim()
  if (!trimmed) return false
  try {
    return evalInlineBoolNode(parseJsExpression(trimmed).expr)
  } catch {
    return null
  }
}

export type InlineIfPruneResult =
  | { pruned: 'all'; nextIdx: number; winner: TemplateElementNode | null }
  | { pruned: 'partial'; nextIdx: number; liveBranches: TemplateElementNode[] }
  | { pruned: 'none' }

function replaceIfDirectiveKind(el: TemplateElementNode, kind: 'if' | 'else'): TemplateElementNode {
  return {
    ...el,
    props: el.props.map((p) => {
      if (
        p.type === NODE_TYPES.DIRECTIVE &&
        (p.name === 'if' || p.name === 'else-if' || p.name === 'else')
      ) {
        return kind === 'else' ? { ...p, name: 'else', exp: undefined } : { ...p, name: 'if' }
      }
      return p
    }),
  }
}

/**
 * Resolve or partially prune a `v-if` / `v-else-if` / `v-else` chain inside an inlined stateless
 * child when one or more branch conditions fold to compile-time booleans (e.g. `$slots.cover`).
 */
export function tryPruneTrivialInlineIfChain(
  nodes: readonly TemplateChildNode[],
  startIdx: number,
  rewriteCond: (rawExpr: string) => string,
): InlineIfPruneResult {
  const first = nodes[startIdx]
  if (!first || first.type !== NODE_TYPES.ELEMENT) return { pruned: 'none' }
  const ifDir = findDirective(first, 'if')
  if (!ifDir) return { pruned: 'none' }

  const chain: Array<{ name: string; expr: string; el: TemplateElementNode }> = [
    { name: 'if', expr: ifDir.exp?.content ?? 'false', el: first },
  ]
  let cursor = startIdx
  while (cursor + 1 < nodes.length) {
    const next = nodes[cursor + 1]!
    if (
      next.type === NODE_TYPES.COMMENT ||
      (next.type === NODE_TYPES.TEXT && !next.content.trim())
    ) {
      cursor++
      continue
    }
    if (next.type === NODE_TYPES.ELEMENT) {
      const nextDir = findDirective(next, 'else-if') ?? findDirective(next, 'else')
      if (nextDir) {
        chain.push({ name: nextDir.name, expr: nextDir.exp?.content ?? 'false', el: next })
        cursor++
        if (nextDir.name === 'else') break
        continue
      }
    }
    break
  }

  const evals = chain.map((b) =>
    b.name === 'else' ? true : tryEvalTrivialInlineBool(rewriteCond(b.expr)),
  )
  const firstTrueIdx = evals.findIndex((v) => v === true)
  const firstDynIdx = evals.findIndex((v) => v === null)

  if (firstDynIdx === -1 || (firstTrueIdx !== -1 && firstTrueIdx < firstDynIdx)) {
    if (firstTrueIdx < 0) return { pruned: 'all', nextIdx: cursor, winner: null }
    const winnerEl = chain[firstTrueIdx]!.el
    const stripped: TemplateElementNode = {
      ...winnerEl,
      props: winnerEl.props.filter(
        (p) =>
          !(
            p.type === NODE_TYPES.DIRECTIVE &&
            (p.name === 'if' || p.name === 'else-if' || p.name === 'else')
          ),
      ),
    }
    return { pruned: 'all', nextIdx: cursor, winner: stripped }
  }

  let changed = false
  const liveBranches: TemplateElementNode[] = []
  for (let i = 0; i < chain.length; i++) {
    if (evals[i] === false) {
      changed = true
      continue
    }
    const branch = chain[i]!
    if (evals[i] === true) {
      if (branch.name !== 'else' || i < chain.length - 1) changed = true
      liveBranches.push(
        branch.name === 'else' ? branch.el : replaceIfDirectiveKind(branch.el, 'else'),
      )
      break
    }
    liveBranches.push(
      liveBranches.length === 0 && branch.name !== 'if'
        ? replaceIfDirectiveKind(branch.el, 'if')
        : branch.el,
    )
  }
  if (!changed) return { pruned: 'none' }
  return { pruned: 'partial', nextIdx: cursor, liveBranches }
}
