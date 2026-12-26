import { isKnownNativeOrBuiltinTag } from '../sfc/sfc-checker/constants.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { analyzeAstScope } from '../utils/ast.js'
import { toCamelCase, toPascalCase } from '../utils/html.js'
import { extractTolerantExprGlobals, tryParseTemplateExpr } from './helpers/tolerant-parse.js'
import type { ScriptEmitMeta } from './script-emit.js'
import {
  VALID_IDENT_RE,
  appendExpr,
  emitComponentElement,
  emitNativeElementProps,
} from './template-props.js'
import { emitForLoopOpen, splitForExpression } from './template/for-loop.js'
import {
  emitSlotOutlet,
  emitSlotScopeDecl,
  findDirective,
  hasScopedSlotUsage,
  hasSlotOutlets,
  type SlotEmitContext,
} from './template/slots.js'
import type { VirtualTsBuilder } from './types.js'

interface TemplateEmitContext extends SlotEmitContext {
  meta: ScriptEmitMeta
  rawBindings: ReadonlySet<string>
}

export interface TemplateEmitResult {
  /** Slot signature type of this component (`__VstRendered<S>` payload). */
  slotsTypeExpr: string
}

function resolveComponentIdentifier(
  tag: string,
  componentBindings: ReadonlyMap<string, string>,
): string | null {
  if (isKnownNativeOrBuiltinTag(tag)) return null
  return componentBindings.get(tag) ?? componentBindings.get(toPascalCase(tag)) ?? null
}

function addExprGlobals(raw: string, out: Set<string>, tolerant: boolean): void {
  const trimmed = raw.trim()
  if (!trimmed) return
  const parsed = tryParseTemplateExpr(trimmed)
  if (parsed) {
    for (const id of analyzeAstScope(parsed.expr).globals) out.add(id)
  } else if (tolerant) {
    extractTolerantExprGlobals(trimmed, out)
  }
}

function collectTemplateRefs(
  nodes: readonly TemplateChildNode[],
  componentBindings: ReadonlyMap<string, string>,
  tolerant: boolean,
): { usedExprIdents: Set<string>; usedVModelIdents: Set<string> } {
  const usedExprIdents = new Set<string>()
  const usedVModelIdents = new Set<string>()

  const visit = (list: readonly TemplateChildNode[]): void => {
    for (const node of list) {
      if (node.type === NODE_TYPES.INTERPOLATION) {
        addExprGlobals(node.content.content, usedExprIdents, tolerant)
      } else if (node.type === NODE_TYPES.ELEMENT) {
        if (node.isVPre) continue
        const isComp = Boolean(resolveComponentIdentifier(node.tag, componentBindings))
        for (const prop of node.props) {
          if (prop.type !== NODE_TYPES.DIRECTIVE) continue
          if (prop.name === 'for' && prop.exp?.content) {
            const parts = splitForExpression(prop.exp.content, tolerant)
            if (parts) addExprGlobals(parts.rhs, usedExprIdents, tolerant)
          } else if (prop.name === 'model' && prop.exp?.content.trim()) {
            const trimmed = prop.exp.content.trim()
            if (VALID_IDENT_RE.test(trimmed)) usedVModelIdents.add(trimmed)
            else addExprGlobals(trimmed, usedExprIdents, tolerant)
            if (isComp) addExprGlobals(trimmed, usedExprIdents, tolerant)
          } else if (prop.name !== 'slot') {
            if (prop.exp?.content) {
              addExprGlobals(prop.exp.content, usedExprIdents, tolerant)
            } else if (prop.name === 'bind' && prop.arg?.isStatic) {
              const camel = toCamelCase(prop.arg.content)
              if (VALID_IDENT_RE.test(camel)) usedExprIdents.add(camel)
            }
          }
        }
        visit(node.children)
      }
    }
  }
  visit(nodes)
  return { usedExprIdents, usedVModelIdents }
}

function emitElementBody(
  ctx: TemplateEmitContext,
  el: TemplateElementNode,
  indent: string,
  slotOwner: string | null,
): void {
  const { builder, meta, rawBindings, tolerant } = ctx
  const compIdent = resolveComponentIdentifier(el.tag, meta.componentBindings)
  if (!compIdent && el.tag === 'slot') {
    emitSlotOutlet(ctx, el, indent)
    emitSiblingNodes(ctx, el.children, indent, null)
    return
  }

  let ownerVar: string | null = null
  if (compIdent) {
    ownerVar = hasScopedSlotUsage(el) ? `__vstC${ctx.nextId()}` : null
    emitComponentElement(builder, el, compIdent, rawBindings, indent, ownerVar, tolerant)
  } else {
    emitNativeElementProps(builder, el, rawBindings, indent, tolerant)
  }

  const slotDir = findDirective(el, 'slot')
  const hasSlotScope = Boolean(slotDir?.exp?.content.trim())
  const childIndent = hasSlotScope ? `${indent}  ` : indent
  if (hasSlotScope && slotDir) {
    builder.appendLine(`${indent}{`)
    emitSlotScopeDecl(ctx, slotDir, compIdent ? ownerVar : slotOwner, childIndent)
  }

  emitSiblingNodes(ctx, el.children, childIndent, compIdent ? ownerVar : null)

  if (hasSlotScope) {
    builder.appendLine(`${indent}}`)
  }
}

function emitElementWithFor(
  ctx: TemplateEmitContext,
  el: TemplateElementNode,
  indent: string,
  slotOwner: string | null,
): void {
  const forDir = findDirective(el, 'for')
  const exp = forDir?.exp?.content.trim() ? forDir.exp : null
  if (!exp || !emitForLoopOpen(ctx.builder, exp, indent, `__vstFor${ctx.nextId()}`, ctx.tolerant)) {
    emitElementBody(ctx, el, indent, slotOwner)
    return
  }
  emitElementBody(ctx, el, `${indent}  `, slotOwner)
  ctx.builder.appendLine(`${indent}}`)
}

function emitSiblingNodes(
  ctx: TemplateEmitContext,
  nodes: readonly TemplateChildNode[],
  indent: string,
  slotOwner: string | null,
): void {
  const { builder, tolerant } = ctx
  let i = 0
  while (i < nodes.length) {
    const node = nodes[i]!
    if (node.type === NODE_TYPES.COMMENT || node.type === NODE_TYPES.TEXT) {
      i++
      continue
    }
    if (node.type === NODE_TYPES.INTERPOLATION) {
      if (node.content.content.trim()) {
        builder.append(`${indent}void (`)
        appendExpr(builder, node.content, undefined, tolerant)
        builder.appendLine(');')
      }
      i++
      continue
    }
    if (node.isVPre) {
      i++
      continue
    }

    const ifDir = findDirective(node, 'if')
    if (ifDir) {
      builder.append(`${indent}if (`)
      if (ifDir.exp?.content.trim()) appendExpr(builder, ifDir.exp, undefined, tolerant)
      else builder.append('true')
      builder.appendLine(') {')
      emitElementWithFor(ctx, node, `${indent}  `, slotOwner)

      let nextIdx = i + 1
      while (nextIdx < nodes.length) {
        const sibling = nodes[nextIdx]!
        if (
          sibling.type === NODE_TYPES.COMMENT ||
          (sibling.type === NODE_TYPES.TEXT && !sibling.content.trim())
        ) {
          nextIdx++
          continue
        }
        if (sibling.type !== NODE_TYPES.ELEMENT) break
        const elseIfDir = findDirective(sibling, 'else-if')
        const elseDir = findDirective(sibling, 'else')
        if (elseIfDir) {
          builder.append(`${indent}} else if (`)
          if (elseIfDir.exp?.content.trim()) appendExpr(builder, elseIfDir.exp, undefined, tolerant)
          else builder.append('true')
          builder.appendLine(') {')
          emitElementWithFor(ctx, sibling, `${indent}  `, slotOwner)
          nextIdx++
          continue
        }
        if (elseDir) {
          builder.appendLine(`${indent}} else {`)
          emitElementWithFor(ctx, sibling, `${indent}  `, slotOwner)
          nextIdx++
          break
        }
        break
      }
      builder.appendLine(`${indent}}`)
      i = nextIdx
      continue
    }

    emitElementWithFor(ctx, node, indent, slotOwner)
    i++
  }
}

export function emitTemplateTypecheckBlock(
  sfc: ParsedSfc,
  builder: VirtualTsBuilder,
  meta: ScriptEmitMeta,
  tolerant = false,
): TemplateEmitResult {
  const declaredSlots = meta.slotsRawType ? `(${meta.slotsRawType})` : '{}'
  if (!sfc.templateAst || sfc.templateAst.children.length === 0) {
    return { slotsTypeExpr: declaredSlots }
  }

  const { usedExprIdents, usedVModelIdents } = collectTemplateRefs(
    sfc.templateAst.children,
    meta.componentBindings,
    tolerant,
  )
  const rawBindings = new Set<string>()
  for (const name of meta.unwrapBindings) {
    if (usedExprIdents.has(name) || usedVModelIdents.has(name)) {
      rawBindings.add(name)
      builder.appendLine(`  const __vstRaw_${name} = ${name};`)
    }
  }

  const slotMode = meta.slotsRawType
    ? 'check'
    : hasSlotOutlets(sfc.templateAst.children)
      ? 'sites'
      : 'none'
  let idCounter = 0
  const ctx: TemplateEmitContext = {
    builder,
    meta,
    rawBindings,
    slotMode,
    slotsRawType: meta.slotsRawType,
    tolerant,
    nextId: () => idCounter++,
  }

  // Outlet sites are `return`ed from a template closure so their props can be inferred.
  builder.appendLine(slotMode === 'sites' ? '  const __vstTemplate = () => {' : '  {')
  for (const name of rawBindings) {
    if (usedExprIdents.has(name)) {
      builder.appendLine(`    const ${name} = __vstUnwrap(__vstRaw_${name});`)
    }
  }
  if (meta.propsVarName) {
    for (const entry of meta.exposedProps) {
      if (usedExprIdents.has(entry.localName)) {
        builder.appendLine(
          `    const ${entry.localName} = ${meta.propsVarName}[${JSON.stringify(entry.propKey)}];`,
        )
      }
    }
  }
  if (usedExprIdents.has('$emit')) {
    builder.appendLine(
      meta.emitVarName
        ? `    const $emit = ${meta.emitVarName};`
        : '    const $emit = (..._args: unknown[]): void => {};',
    )
  }
  if (usedExprIdents.has('$attrs')) {
    builder.appendLine('    const $attrs: Record<string, unknown> = {};')
  }
  if (usedExprIdents.has('$slots')) {
    builder.appendLine(
      meta.slotsRawType
        ? `    const $slots: Partial<Record<keyof (${meta.slotsRawType}), true>> = {};`
        : '    const $slots: Record<string, boolean | undefined> = {};',
    )
  }

  emitSiblingNodes(ctx, sfc.templateAst.children, '    ', null)
  if (slotMode === 'sites') {
    builder.appendLine('    return undefined')
    builder.appendLine('  }')
    return { slotsTypeExpr: '__VstSlotsFromSites<ReturnType<typeof __vstTemplate>>' }
  }
  builder.appendLine('  }')
  return { slotsTypeExpr: declaredSlots }
}
