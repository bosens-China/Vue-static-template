import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { parseScriptAst } from '../../utils/ast.js'
import { toCamelCase } from '../../utils/html.js'
import { analyzeTolerantExpr } from '../helpers/tolerant-parse.js'
import { VALID_IDENT_RE, appendExpr } from '../template-props.js'
import type { VirtualTsBuilder } from '../types.js'

/**
 * How `<slot>` outlets are typed in the current component:
 * - `check`: validate outlet props against the declared `defineSlots<...>()` type;
 * - `sites`: no `defineSlots`, so outlets are returned from the template closure
 *   and collected into slot signatures (`__VstSlotsFromSites`);
 * - `none`: no outlets.
 */
export type SlotOutletMode = 'check' | 'sites' | 'none'

export interface SlotEmitContext {
  builder: VirtualTsBuilder
  hp: string
  slotMode: SlotOutletMode
  slotsRawType: string | null
  tolerant: boolean
  nextId: () => number
}

export function findDirective(
  el: TemplateElementNode,
  name: string,
): TemplateDirectiveNode | undefined {
  return el.props.find(
    (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === name,
  )
}

function isScopedSlotDirective(dir: TemplateDirectiveNode | undefined): boolean {
  return Boolean(dir?.exp?.content.trim())
}

/** Whether a component element receives scoped slot props (on itself or a direct `<template>`). */
export function hasScopedSlotUsage(el: TemplateElementNode): boolean {
  if (isScopedSlotDirective(findDirective(el, 'slot'))) return true
  return el.children.some(
    (child) =>
      child.type === NODE_TYPES.ELEMENT &&
      child.tag === 'template' &&
      isScopedSlotDirective(findDirective(child, 'slot')),
  )
}

export function hasSlotOutlets(nodes: readonly TemplateChildNode[]): boolean {
  return nodes.some(
    (node) =>
      node.type === NODE_TYPES.ELEMENT &&
      !node.isVPre &&
      (node.tag === 'slot' || hasSlotOutlets(node.children)),
  )
}

function slotNameExpr(dir: TemplateDirectiveNode): string {
  if (!dir.arg) return '"default"'
  return dir.arg.isStatic ? JSON.stringify(dir.arg.content) : '"" as string'
}

/** Declare scoped slot props (`v-slot="{ item }"`) typed from the owning component's slots. */
export function emitSlotScopeDecl(
  ctx: SlotEmitContext,
  dir: TemplateDirectiveNode,
  ownerVar: string | null,
  indent: string,
): void {
  const exp = dir.exp
  if (!exp) return
  const { builder, hp, tolerant } = ctx
  const trimmed = exp.content.trim()
  let unmappedSuffix = ''
  if (tolerant) {
    const validParam = !parseScriptAst(`const ${trimmed} = 0`, false).error
    if (!validParam) {
      const analysis = analyzeTolerantExpr(trimmed)
      if (analysis.status !== 'ok') return
      const nl = analysis.needsTrailingNewline ? '\n' : ''
      const candidateSuffix = `${nl}${analysis.closingSuffix}`
      if (parseScriptAst(`const ${trimmed}${candidateSuffix} = 0`, false).error) return
      unmappedSuffix = candidateSuffix
    }
  }
  const lead = exp.content.length - exp.content.trimStart().length
  builder.append(`${indent}const `)
  builder.appendMapped(
    trimmed,
    exp.loc.start.offset + lead,
    exp.loc.start.offset + lead + trimmed.length,
    'template',
  )
  if (unmappedSuffix) builder.append(unmappedSuffix)
  if (ownerVar) {
    builder.appendLine(` = ${hp}__vstSlotProps(${ownerVar}, ${slotNameExpr(dir)});`)
  } else {
    builder.appendLine(': Record<string, unknown> = {};')
  }
}

/** Emit a `<slot>` outlet: props are checked against `defineSlots` or collected as a site. */
export function emitSlotOutlet(
  ctx: SlotEmitContext,
  el: TemplateElementNode,
  indent: string,
): void {
  const { builder, hp, tolerant } = ctx
  let slotName: string | null = 'default'
  const entries: Array<() => void> = []
  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'name') {
        slotName = prop.value?.content ?? 'default'
        continue
      }
      const literal = prop.value ? JSON.stringify(prop.value.content) : 'true'
      entries.push(() => builder.append(`${JSON.stringify(toCamelCase(prop.name))}: ${literal}`))
      continue
    }
    if (prop.name !== 'bind') continue
    const exp = prop.exp?.content.trim() ? prop.exp : null
    if (!prop.arg) {
      if (exp) {
        entries.push(() => {
          builder.append('...(')
          appendExpr(builder, exp, undefined, tolerant)
          builder.append(')')
        })
      }
      continue
    }
    if (!prop.arg.isStatic) continue
    if (prop.arg.content === 'name') {
      slotName = null
      if (exp) {
        builder.append(`${indent}void (`)
        appendExpr(builder, exp, undefined, tolerant)
        builder.appendLine(');')
      }
      continue
    }
    const key = toCamelCase(prop.arg.content)
    const arg = prop.arg
    if (exp) {
      entries.push(() => {
        builder.append(`${JSON.stringify(key)}: (`)
        appendExpr(builder, exp, undefined, tolerant)
        builder.append(')')
      })
    } else if (VALID_IDENT_RE.test(key)) {
      entries.push(() => {
        builder.append(`${JSON.stringify(key)}: `)
        builder.appendMapped(key, arg.loc.start.offset, arg.loc.end.offset, 'template')
      })
    }
  }

  const emitEntries = (): void => {
    entries.forEach((emitEntry, idx) => {
      if (idx > 0) builder.append(', ')
      emitEntry()
    })
  }
  builder.append(indent)
  const start = builder.currentOffset
  if (slotName !== null && ctx.slotMode === 'check' && ctx.slotsRawType) {
    builder.append(`${hp}__vstCheckSlot<${ctx.slotsRawType}, ${JSON.stringify(slotName)}>({ `)
    emitEntries()
    builder.append(' })')
  } else if (slotName !== null && ctx.slotMode === 'sites') {
    builder.append(`if (${hp}__vstSlotSite()) return { __vstSite: ${ctx.nextId()} as const, `)
    builder.append(`${JSON.stringify(slotName)}: { `)
    emitEntries()
    builder.append(' } }')
  } else {
    builder.append('void ({ ')
    emitEntries()
    builder.append(' })')
  }
  builder.addSpan(start, builder.currentOffset, el.loc.start.offset, el.loc.end.offset, 'template')
  builder.appendLine(';')
}
