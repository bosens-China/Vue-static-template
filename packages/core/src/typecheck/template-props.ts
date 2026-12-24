import {
  NODE_TYPES,
  type TemplateElementNode,
  type TemplateSimpleExpressionNode,
} from '../sfc/parse.js'
import { analyzeAstScope, parseScriptAst } from '../utils/ast.js'
import { toCamelCase } from '../utils/html.js'
import { analyzeTolerantExpr, tryParseTemplateExpr } from './helpers/tolerant-parse.js'
import type { VirtualTsBuilder } from './types.js'

export const VALID_IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/

export function appendExpr(
  builder: VirtualTsBuilder,
  exp: TemplateSimpleExpressionNode,
  trimmedSlice?: { start: number; end: number },
  tolerant = false,
): void {
  const raw = exp.content
  const s = trimmedSlice ? trimmedSlice.start : raw.length - raw.trimStart().length
  const e = trimmedSlice ? trimmedSlice.end : raw.trimEnd().length
  if (e <= s) return
  const text = raw.slice(s, e)
  const origStart = exp.loc.start.offset + s

  const parsed = tryParseTemplateExpr(text)
  if (parsed) {
    builder.appendMapped(text, origStart, origStart + text.length, 'template')
    if (parsed.needsTrailingNewline) builder.append('\n')
    return
  }

  if (tolerant) {
    const analysis = analyzeTolerantExpr(text)
    if (analysis.status === 'skip') {
      // Emit a balanced, isolated syntax-error expression mapped as an atom to
      // the broken expression so `tsc` reports a real error on that `.vue` line
      // without corrupting surrounding virtual TS declarations.
      builder.appendMapped('(void)', origStart, origStart + text.length, 'template', false)
      return
    }
    builder.appendMapped(text, origStart, origStart + text.length, 'template')
    if (analysis.needsTrailingNewline) builder.append('\n')
    if (analysis.closingSuffix) builder.append(analysis.closingSuffix)
    return
  }
  builder.appendMapped(text, origStart, origStart + text.length, 'template')
}

function formatEventPropName(eventName: string): string {
  const camel = toCamelCase(eventName)
  if (!camel) return 'onEvent'
  return `on${camel.charAt(0).toUpperCase()}${camel.slice(1)}`
}

function isFallthroughSkipProp(name: string): boolean {
  return name === 'key' || name === 'ref'
}

function usesDollarEvent(trimmedExpr: string): boolean {
  if (!trimmedExpr.includes('$event')) return false
  const parsed = tryParseTemplateExpr(trimmedExpr)
  return parsed ? analyzeAstScope(parsed.expr).globals.has('$event') : true
}

/**
 * Emit an event handler value. Native listeners receive the DOM event typed
 * from `HTMLElementEventMap` (`@click` -> `MouseEvent`); component handlers are
 * contextually typed by the child's emits or fallthrough DOM events.
 */
function emitEventHandlerValue(
  builder: VirtualTsBuilder,
  exp: TemplateSimpleExpressionNode,
  kind: 'native' | 'component',
  hp: string,
  eventName = '',
  tolerant = false,
): void {
  const trimmed = exp.content.trim()
  const lead = exp.content.length - exp.content.trimStart().length
  const parsed = parseScriptAst(trimmed, false)
  const firstStmt =
    !parsed.error && parsed.program.body.length === 1 ? parsed.program.body[0] : null
  const isDirectRef =
    firstStmt?.type === 'ExpressionStatement' &&
    (firstStmt.expression.type === 'Identifier' || firstStmt.expression.type === 'MemberExpression')

  if (isDirectRef) {
    if (kind === 'native') {
      builder.append(`${hp}__vstOnEvent(${JSON.stringify(eventName)}, `)
      appendExpr(builder, exp, { start: lead, end: lead + trimmed.length }, tolerant)
      builder.append(')')
    } else {
      appendExpr(builder, exp, { start: lead, end: lead + trimmed.length }, tolerant)
    }
    return
  }

  if (kind === 'native') {
    builder.append(
      `($event: ${hp}__VstNativeEvent<${JSON.stringify(eventName)}>) => { void $event; `,
    )
  } else if (usesDollarEvent(trimmed)) {
    builder.append('($event) => { ')
  } else {
    builder.append('() => { ')
  }
  appendExpr(builder, exp, { start: lead, end: lead + trimmed.length }, tolerant)
  builder.append('; }')
}

function emitVModelCheck(
  builder: VirtualTsBuilder,
  exp: TemplateSimpleExpressionNode,
  rawBindings: ReadonlySet<string>,
  hp: string,
  tolerant = false,
): void {
  const trimmed = exp.content.trim()
  const lead = exp.content.length - exp.content.trimStart().length
  const span = { start: lead, end: lead + trimmed.length }
  if (VALID_IDENT_RE.test(trimmed) && rawBindings.has(trimmed)) {
    builder.append(`${hp}__vstVModel(`)
    builder.appendMapped(
      `__vstRaw_${trimmed}`,
      exp.loc.start.offset + lead,
      exp.loc.start.offset + lead + trimmed.length,
      'template',
    )
    builder.append(');')
    return
  }
  builder.append('void (')
  appendExpr(builder, exp, span, tolerant)
  builder.append(');')
}

export function emitComponentElement(
  builder: VirtualTsBuilder,
  el: TemplateElementNode,
  compIdent: string,
  rawBindings: ReadonlySet<string>,
  indent: string,
  hp: string,
  resultVar: string | null = null,
  tolerant = false,
): void {
  const assign = resultVar ? `const ${resultVar} = ` : ''
  builder.append(`${indent}${assign}`)
  const callStart = builder.currentOffset
  builder.append(`${hp}__vstRenderComp(`)
  if (el.loc.source.startsWith(`<${el.tag}`)) {
    const tagStart = el.loc.start.offset + 1
    builder.appendMapped(compIdent, tagStart, tagStart + el.tag.length, 'template')
  } else {
    builder.append(compIdent)
  }
  builder.append(')({')

  const propEntries: Array<() => void> = []
  const extraChecks: Array<() => void> = []

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (isFallthroughSkipProp(prop.name)) continue
      const key =
        prop.name.startsWith('data-') || prop.name.startsWith('aria-')
          ? prop.name
          : toCamelCase(prop.name)
      const valLiteral = prop.value ? JSON.stringify(prop.value.content) : 'true'
      const attrStart = prop.loc.start.offset
      const attrEnd = attrStart + prop.name.length
      propEntries.push(() => {
        builder.appendMapped(JSON.stringify(key), attrStart, attrEnd, 'template')
        builder.append(`: ${valLiteral}`)
      })
      continue
    }

    if (
      prop.name === 'if' ||
      prop.name === 'else-if' ||
      prop.name === 'else' ||
      prop.name === 'for' ||
      prop.name === 'slot'
    ) {
      continue
    }

    if (prop.name === 'show' || prop.name === 'html') {
      if (prop.exp?.content.trim()) {
        const exp = prop.exp
        extraChecks.push(() => {
          builder.append(`${indent}void (`)
          appendExpr(builder, exp, undefined, tolerant)
          builder.appendLine(');')
        })
      }
      continue
    }

    if (prop.name === 'model') {
      if (!prop.exp?.content.trim()) continue
      const exp = prop.exp
      const propKey = prop.arg?.isStatic ? toCamelCase(prop.arg.content) : 'modelValue'
      const updateKey = `onUpdate:${propKey}`
      propEntries.push(() => {
        builder.append(`${JSON.stringify(propKey)}: `)
        appendExpr(builder, exp, undefined, tolerant)
        builder.append(`, ${JSON.stringify(updateKey)}: () => {}`)
      })
      extraChecks.push(() => {
        builder.append(indent)
        emitVModelCheck(builder, exp, rawBindings, hp, tolerant)
        builder.appendLine()
      })
      continue
    }

    if (prop.name === 'bind') {
      if (!prop.arg) {
        if (prop.exp?.content.trim()) {
          const exp = prop.exp
          propEntries.push(() => {
            builder.append('...(')
            appendExpr(builder, exp, undefined, tolerant)
            builder.append(')')
          })
        }
        continue
      }
      if (!prop.arg.isStatic) continue
      const rawName = prop.arg.content
      if (isFallthroughSkipProp(rawName)) {
        if (prop.exp?.content.trim()) {
          const exp = prop.exp
          extraChecks.push(() => {
            builder.append(`${indent}void (`)
            appendExpr(builder, exp, undefined, tolerant)
            builder.appendLine(');')
          })
        }
        continue
      }
      const key =
        rawName.startsWith('data-') || rawName.startsWith('aria-') ? rawName : toCamelCase(rawName)
      const arg = prop.arg
      if (prop.exp?.content.trim()) {
        const exp = prop.exp
        propEntries.push(() => {
          builder.appendMapped(
            JSON.stringify(key),
            arg.loc.start.offset,
            arg.loc.end.offset,
            'template',
          )
          builder.append(': (')
          appendExpr(builder, exp, undefined, tolerant)
          builder.append(')')
        })
      } else {
        const camel = toCamelCase(rawName)
        if (VALID_IDENT_RE.test(camel)) {
          propEntries.push(() => {
            builder.append(`${JSON.stringify(key)}: `)
            builder.appendMapped(camel, arg.loc.start.offset, arg.loc.end.offset, 'template')
          })
        }
      }
      continue
    }

    if (prop.name === 'on' && prop.arg?.isStatic && prop.exp?.content.trim()) {
      const eventKey = formatEventPropName(prop.arg.content)
      const arg = prop.arg
      const exp = prop.exp
      propEntries.push(() => {
        builder.appendMapped(
          JSON.stringify(eventKey),
          arg.loc.start.offset,
          arg.loc.end.offset,
          'template',
        )
        builder.append(': ')
        emitEventHandlerValue(builder, exp, 'component', hp, '', tolerant)
      })
    }
  }

  propEntries.forEach((emitEntry, idx) => {
    if (idx > 0) builder.append(', ')
    emitEntry()
  })

  builder.append(' })')
  builder.addSpan(
    callStart,
    builder.currentOffset,
    el.loc.start.offset,
    el.loc.end.offset,
    'template',
  )
  builder.appendLine(';')
  for (const check of extraChecks) check()
}

export function emitNativeElementProps(
  builder: VirtualTsBuilder,
  el: TemplateElementNode,
  rawBindings: ReadonlySet<string>,
  indent: string,
  hp: string,
  tolerant = false,
): void {
  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.DIRECTIVE) continue
    if (
      prop.name === 'if' ||
      prop.name === 'else-if' ||
      prop.name === 'else' ||
      prop.name === 'for' ||
      prop.name === 'slot'
    ) {
      continue
    }
    if (prop.arg && !prop.arg.isStatic) continue

    if (prop.name === 'model') {
      if (prop.exp?.content.trim()) {
        builder.append(indent)
        emitVModelCheck(builder, prop.exp, rawBindings, hp, tolerant)
        builder.appendLine()
      }
      continue
    }

    if (prop.name === 'on' && prop.arg) {
      if (prop.exp?.content.trim()) {
        builder.append(indent)
        emitEventHandlerValue(builder, prop.exp, 'native', hp, prop.arg.content, tolerant)
        builder.appendLine(';')
      }
      continue
    }

    if (prop.exp?.content.trim()) {
      builder.append(`${indent}void (`)
      appendExpr(builder, prop.exp, undefined, tolerant)
      builder.appendLine(');')
    } else if (prop.name === 'bind' && prop.arg?.isStatic) {
      const camel = toCamelCase(prop.arg.content)
      if (VALID_IDENT_RE.test(camel)) {
        builder.append(`${indent}void (`)
        builder.appendMapped(camel, prop.arg.loc.start.offset, prop.arg.loc.end.offset, 'template')
        builder.appendLine(');')
      }
    }
  }
}
