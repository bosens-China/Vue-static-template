import { isKnownNativeOrBuiltinTag } from '../sfc/sfc-checker/constants.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { analyzeAstScope, parseJsExpression } from '../utils/ast.js'
import { toCamelCase, toPascalCase } from '../utils/html.js'
import type { ScriptEmitMeta } from './script-emit.js'
import {
  VALID_IDENT_RE,
  appendExpr,
  emitComponentElement,
  emitNativeElementProps,
} from './template-props.js'
import type { VirtualTsBuilder } from './types.js'

const V_FOR_RE = /^(\s*)([\s\S]+?)(\s+(?:in|of)\s+)([\s\S]+)$/

function findDirective(el: TemplateElementNode, name: string): TemplateDirectiveNode | undefined {
  return el.props.find(
    (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === name,
  )
}

function resolveComponentIdentifier(
  tag: string,
  componentBindings: ReadonlyMap<string, string>,
): string | null {
  if (isKnownNativeOrBuiltinTag(tag)) return null
  return componentBindings.get(tag) ?? componentBindings.get(toPascalCase(tag)) ?? null
}

function addExprGlobals(raw: string, out: Set<string>): void {
  const trimmed = raw.trim()
  if (!trimmed) return
  try {
    const parsed = parseJsExpression(trimmed)
    for (const id of analyzeAstScope(parsed.expr).globals) out.add(id)
  } catch {
    // ignore malformed expression; tsc or checkSfc will report it
  }
}

function collectTemplateRefs(
  nodes: readonly TemplateChildNode[],
  componentBindings: ReadonlyMap<string, string>,
): { usedExprIdents: Set<string>; usedVModelIdents: Set<string> } {
  const usedExprIdents = new Set<string>()
  const usedVModelIdents = new Set<string>()

  const visit = (list: readonly TemplateChildNode[]): void => {
    for (const node of list) {
      if (node.type === NODE_TYPES.INTERPOLATION) {
        addExprGlobals(node.content.content, usedExprIdents)
      } else if (node.type === NODE_TYPES.ELEMENT) {
        if (node.isVPre) continue
        const isComp = Boolean(resolveComponentIdentifier(node.tag, componentBindings))
        for (const prop of node.props) {
          if (prop.type !== NODE_TYPES.DIRECTIVE) continue
          if (prop.name === 'for' && prop.exp?.content) {
            const match = V_FOR_RE.exec(prop.exp.content)
            if (match) addExprGlobals(match[4]!, usedExprIdents)
          } else if (prop.name === 'model' && prop.exp?.content.trim()) {
            const trimmed = prop.exp.content.trim()
            if (VALID_IDENT_RE.test(trimmed)) usedVModelIdents.add(trimmed)
            else addExprGlobals(trimmed, usedExprIdents)
            if (isComp) addExprGlobals(trimmed, usedExprIdents)
          } else if (prop.name !== 'slot') {
            if (prop.exp?.content) {
              addExprGlobals(prop.exp.content, usedExprIdents)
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
  builder: VirtualTsBuilder,
  el: TemplateElementNode,
  meta: ScriptEmitMeta,
  rawBindings: ReadonlySet<string>,
  indent: string,
  hp: string,
): void {
  const compIdent = resolveComponentIdentifier(el.tag, meta.componentBindings)
  if (compIdent) {
    emitComponentElement(builder, el, compIdent, rawBindings, indent, hp)
  } else {
    emitNativeElementProps(builder, el, rawBindings, indent, hp)
  }

  const slotDir = findDirective(el, 'slot')
  const hasSlotScope = Boolean(slotDir?.exp?.content.trim())
  const childIndent = hasSlotScope ? `${indent}  ` : indent

  if (hasSlotScope && slotDir?.exp) {
    builder.appendLine(`${indent}{`)
    builder.append(`${childIndent}const `)
    const trimmed = slotDir.exp.content.trim()
    const lead = slotDir.exp.content.length - slotDir.exp.content.trimStart().length
    builder.appendMapped(
      trimmed,
      slotDir.exp.loc.start.offset + lead,
      slotDir.exp.loc.start.offset + lead + trimmed.length,
      'template',
    )
    builder.appendLine(' = {} as any;')
  }

  emitSiblingNodes(builder, el.children, meta, rawBindings, childIndent, hp)

  if (hasSlotScope) {
    builder.appendLine(`${indent}}`)
  }
}

function emitElementWithFor(
  builder: VirtualTsBuilder,
  el: TemplateElementNode,
  meta: ScriptEmitMeta,
  rawBindings: ReadonlySet<string>,
  indent: string,
  hp: string,
): void {
  const forDir = findDirective(el, 'for')
  if (!forDir?.exp?.content.trim()) {
    emitElementBody(builder, el, meta, rawBindings, indent, hp)
    return
  }

  const match = V_FOR_RE.exec(forDir.exp.content)
  if (!match) {
    emitElementBody(builder, el, meta, rawBindings, indent, hp)
    return
  }

  const lhsLead = match[1]!.length
  const rawLhs = match[2]!
  const rhsOffset = lhsLead + rawLhs.length + match[3]!.length
  const rawRhs = match[4]!
  const rhsTrimmed = rawRhs.trim()
  const rhsInnerLead = rawRhs.length - rawRhs.trimStart().length
  const lhsInner =
    rawLhs.startsWith('(') && rawLhs.endsWith(')') ? rawLhs.slice(1, -1).trim() : rawLhs.trim()
  const isTuple = (() => {
    if (!rawLhs.startsWith('(') || !rawLhs.endsWith(')')) return false
    try {
      const { expr } = parseJsExpression(`(${lhsInner}) => {}`)
      return expr.type === 'ArrowFunctionExpression' && expr.params.length > 1
    } catch {
      return lhsInner.includes(',')
    }
  })()

  builder.append(`${indent}for (const `)
  if (isTuple) {
    builder.append('[')
    builder.appendMapped(
      lhsInner,
      forDir.exp.loc.start.offset + lhsLead + 1,
      forDir.exp.loc.start.offset + lhsLead + 1 + lhsInner.length,
      'template',
    )
    builder.append(`] of ${hp}__vstForEntries(`)
  } else {
    builder.appendMapped(
      lhsInner,
      forDir.exp.loc.start.offset + lhsLead,
      forDir.exp.loc.start.offset + lhsLead + rawLhs.length,
      'template',
    )
    builder.append(` of ${hp}__vstForValues(`)
  }
  const srcStart = forDir.exp.loc.start.offset + rhsOffset + rhsInnerLead
  builder.appendMapped(rhsTrimmed, srcStart, srcStart + rhsTrimmed.length, 'template')
  builder.appendLine(')) {')

  emitElementBody(builder, el, meta, rawBindings, `${indent}  `, hp)
  builder.appendLine(`${indent}}`)
}

function emitSiblingNodes(
  builder: VirtualTsBuilder,
  nodes: readonly TemplateChildNode[],
  meta: ScriptEmitMeta,
  rawBindings: ReadonlySet<string>,
  indent: string,
  hp: string,
): void {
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
        appendExpr(builder, node.content)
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
      if (ifDir.exp?.content.trim()) appendExpr(builder, ifDir.exp)
      else builder.append('true')
      builder.appendLine(') {')
      emitElementWithFor(builder, node, meta, rawBindings, `${indent}  `, hp)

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
          if (elseIfDir.exp?.content.trim()) appendExpr(builder, elseIfDir.exp)
          else builder.append('true')
          builder.appendLine(') {')
          emitElementWithFor(builder, sibling, meta, rawBindings, `${indent}  `, hp)
          nextIdx++
          continue
        }
        if (elseDir) {
          builder.appendLine(`${indent}} else {`)
          emitElementWithFor(builder, sibling, meta, rawBindings, `${indent}  `, hp)
          nextIdx++
          break
        }
        break
      }
      builder.appendLine(`${indent}}`)
      i = nextIdx
      continue
    }

    emitElementWithFor(builder, node, meta, rawBindings, indent, hp)
    i++
  }
}

export function emitTemplateTypecheckBlock(
  sfc: ParsedSfc,
  builder: VirtualTsBuilder,
  meta: ScriptEmitMeta,
  hp = '',
): void {
  if (!sfc.templateAst || sfc.templateAst.children.length === 0) return

  const { usedExprIdents, usedVModelIdents } = collectTemplateRefs(
    sfc.templateAst.children,
    meta.componentBindings,
  )
  const rawBindings = new Set<string>()
  for (const name of meta.unwrapBindings) {
    if (usedExprIdents.has(name) || usedVModelIdents.has(name)) {
      rawBindings.add(name)
      builder.appendLine(`  const __vstRaw_${name} = ${name};`)
    }
  }

  builder.appendLine('  {')
  for (const name of rawBindings) {
    if (usedExprIdents.has(name)) {
      builder.appendLine(`    const ${name} = ${hp}__vstUnwrap(__vstRaw_${name});`)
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
    builder.appendLine('    const $slots: Record<string, unknown> = {};')
  }

  emitSiblingNodes(builder, sfc.templateAst.children, meta, rawBindings, '    ', hp)
  builder.appendLine('  }')
}
