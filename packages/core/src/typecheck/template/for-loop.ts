import type { TemplateSimpleExpressionNode } from '../../sfc/parse.js'
import { parseJsExpression } from '../../utils/ast.js'
import { analyzeTolerantExpr, tryParseTemplateExpr } from '../helpers/tolerant-parse.js'
import type { VirtualTsBuilder } from '../types.js'

export interface ForExpressionParts {
  lhs: string
  /** Offset of trimmed `lhs` inside the raw directive expression. */
  lhsStart: number
  rhs: string
  /** Offset of trimmed `rhs` inside the raw directive expression. */
  rhsStart: number
}

interface ForParam {
  pattern: string
  patternStart: number
  type: string | null
  typeStart: number
}

function parseForParams(lhs: string): ForParam[] | null {
  const wrapped = lhs.startsWith('(') && lhs.endsWith(')')
  const src = wrapped ? `${lhs} => 0` : `(${lhs}) => 0`
  const shift = wrapped ? 0 : 1
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(src)
  } catch {
    return null
  }
  if (parsed.expr.type !== 'ArrowFunctionExpression') return null
  const out: ForParam[] = []
  for (const param of parsed.expr.params) {
    if (
      param.type !== 'Identifier' &&
      param.type !== 'ObjectPattern' &&
      param.type !== 'ArrayPattern'
    ) {
      return null
    }
    const toLocal = (pos: number): number => pos - parsed.offsetShift - shift
    const annotation = param.typeAnnotation?.typeAnnotation ?? null
    const patternStart = toLocal(param.start)
    const patternEnd = param.typeAnnotation
      ? toLocal(param.typeAnnotation.start)
      : toLocal(param.end)
    const pattern = lhs.slice(patternStart, patternEnd).trimEnd()
    if (!pattern) return null
    out.push({
      pattern,
      patternStart,
      type: annotation ? lhs.slice(toLocal(annotation.start), toLocal(annotation.end)) : null,
      typeStart: annotation ? toLocal(annotation.start) : -1,
    })
  }
  return out.length > 0 && out.length <= 3 ? out : null
}

/**
 * Split `v-for` into alias and source the way the compiler does: the first
 * top-level ` in ` / ` of ` whose left side parses as loop parameters and whose
 * right side parses as an expression.
 */
export function splitForExpression(raw: string, tolerant = false): ForExpressionParts | null {
  const re = /\s(?:in|of)\s/g
  let tolerantFallback: ForExpressionParts | null = null
  let match = re.exec(raw)
  while (match) {
    const lhsRaw = raw.slice(0, match.index)
    const rhsOffset = match.index + match[0].length
    const rhsRaw = raw.slice(rhsOffset)
    const lhs = lhsRaw.trim()
    const rhs = rhsRaw.trim()
    if (lhs && rhs && parseForParams(lhs)) {
      const candidate: ForExpressionParts = {
        lhs,
        lhsStart: lhsRaw.length - lhsRaw.trimStart().length,
        rhs,
        rhsStart: rhsOffset + (rhsRaw.length - rhsRaw.trimStart().length),
      }
      if (tryParseTemplateExpr(rhs)) return candidate
      if (tolerant && !tolerantFallback && analyzeTolerantExpr(rhs).status === 'ok') {
        tolerantFallback = candidate
      }
    }
    re.lastIndex = match.index + 1
    match = re.exec(raw)
  }
  return tolerantFallback
}

/**
 * Emit `for (const <alias> of __vstForValues|Entries(<source>)) {` with typed
 * aliases (`(item: Post, index: number) in posts`) re-declared inside the loop.
 * Returns `false` when the expression cannot be parsed (caller falls back).
 */
export function emitForLoopOpen(
  builder: VirtualTsBuilder,
  exp: TemplateSimpleExpressionNode,
  indent: string,
  hp: string,
  loopVar: string,
  tolerant = false,
): boolean {
  const parts = splitForExpression(exp.content, tolerant)
  const params = parts ? parseForParams(parts.lhs) : null
  if (!parts || !params) return false

  const parsedRhs = tryParseTemplateExpr(parts.rhs)
  let closingSuffix = ''
  let needsTrailingNewline = parsedRhs?.needsTrailingNewline ?? false
  if (!parsedRhs && tolerant) {
    const tolerantRhs = analyzeTolerantExpr(parts.rhs)
    if (tolerantRhs.status === 'skip') return false
    closingSuffix = tolerantRhs.closingSuffix
    needsTrailingNewline = tolerantRhs.needsTrailingNewline
  }

  const lhsBase = exp.loc.start.offset + parts.lhsStart
  const mapPattern = (p: ForParam): void => {
    builder.appendMapped(
      p.pattern,
      lhsBase + p.patternStart,
      lhsBase + p.patternStart + p.pattern.length,
      'template',
    )
  }
  const isTuple = params.length > 1
  const annotated = params.some((p) => p.type !== null)

  builder.append(`${indent}for (const `)
  if (annotated) {
    builder.append(loopVar)
  } else if (isTuple) {
    builder.append('[')
    params.forEach((p, idx) => {
      if (idx > 0) builder.append(', ')
      mapPattern(p)
    })
    builder.append(']')
  } else {
    mapPattern(params[0]!)
  }
  builder.append(` of ${hp}${isTuple ? '__vstForEntries' : '__vstForValues'}(`)
  const rhsStart = exp.loc.start.offset + parts.rhsStart
  builder.appendMapped(parts.rhs, rhsStart, rhsStart + parts.rhs.length, 'template')
  if (needsTrailingNewline) builder.append('\n')
  if (closingSuffix) builder.append(closingSuffix)
  builder.appendLine(')) {')

  if (annotated) {
    params.forEach((p, idx) => {
      builder.append(`${indent}  const `)
      mapPattern(p)
      if (p.type !== null) {
        builder.append(': ')
        builder.appendMapped(
          p.type,
          lhsBase + p.typeStart,
          lhsBase + p.typeStart + p.type.length,
          'template',
        )
      }
      builder.appendLine(` = ${loopVar}${isTuple ? `[${idx}]` : ''};`)
    })
  }
  return true
}
