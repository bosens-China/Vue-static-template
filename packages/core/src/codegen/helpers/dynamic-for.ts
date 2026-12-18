import { parseForExpression } from '../../compiler/render-helpers.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { collectBindingNames, parseJsExpression } from '../../utils/ast.js'

export interface NestedIfBranch {
  cond: string | null
  el: TemplateElementNode
}

export function buildStaticSubs(
  staticScope: Record<string, unknown>,
  reactiveVarNames: ReadonlySet<string>,
  excludedStaticNames: ReadonlySet<string>,
): Map<string, unknown> {
  const subs = new Map<string, unknown>()
  for (const [k, v] of Object.entries(staticScope)) {
    if (!reactiveVarNames.has(k) && !excludedStaticNames.has(k) && typeof v !== 'function') {
      subs.set(k, v)
    }
  }
  return subs
}

export function collectNestedIfChain(
  nodes: TemplateChildNode[],
  startIndex: number,
  ifDir: TemplateDirectiveNode,
  firstEl: TemplateElementNode,
): { branches: NestedIfBranch[]; nextIndex: number } {
  const branches: NestedIfBranch[] = [{ cond: ifDir.exp?.content.trim() ?? 'false', el: firstEl }]
  let cursor = startIndex
  while (cursor + 1 < nodes.length) {
    const next = nodes[cursor + 1]!
    if (
      (next.type === NODE_TYPES.TEXT && !next.content.trim()) ||
      next.type === NODE_TYPES.COMMENT
    ) {
      cursor++
      continue
    }
    if (next.type === NODE_TYPES.ELEMENT) {
      const elseIf = next.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'else-if',
      )
      const elseDir = next.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'else',
      )
      if (elseIf) {
        branches.push({ cond: elseIf.exp?.content.trim() ?? 'false', el: next })
        cursor++
        continue
      }
      if (elseDir) {
        branches.push({ cond: null, el: next })
        cursor++
        break
      }
    }
    break
  }
  return { branches, nextIndex: cursor }
}

export interface EmitNestedForParams {
  forDir: TemplateDirectiveNode
  localVars: ReadonlySet<string>
  counter: { id: number }
  lines: string[]
  indent: string
  rewriteExpr: (raw: string, locals: ReadonlySet<string>) => string
  emitBody: (nextLocalVars: ReadonlySet<string>, bodyIndent: string) => void
}

export function findForDirective(el: TemplateElementNode): TemplateDirectiveNode | undefined {
  return el.props.find(
    (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'for',
  )
}

export function extractForPatternBindings(pattern: string): Set<string> {
  const names = new Set<string>()
  try {
    const { expr } = parseJsExpression(`(${pattern}) => {}`)
    if (expr.type === 'ArrowFunctionExpression') {
      for (const param of expr.params) {
        collectBindingNames(param, names)
      }
      if (names.size > 0) return names
    }
  } catch {
    // Fallback to trimmed raw identifier
  }
  if (pattern.trim()) names.add(pattern.trim())
  return names
}

export function buildForLocalVars(
  parentLocals: ReadonlySet<string>,
  valuePattern: string,
  indexVar: string | null,
  keyVar: string | null,
): Set<string> {
  const next = new Set(parentLocals)
  for (const name of extractForPatternBindings(valuePattern)) {
    next.add(name)
  }
  if (indexVar) {
    for (const name of extractForPatternBindings(indexVar)) {
      next.add(name)
    }
  }
  if (keyVar) {
    for (const name of extractForPatternBindings(keyVar)) {
      next.add(name)
    }
  }
  return next
}

export function emitForLoopHeader(
  lines: string[],
  indent: string,
  sourceCode: string,
  valuePattern: string,
  indexVar: string | null,
  keyVar: string | null,
  loopId?: number,
): void {
  const srcVar = loopId === undefined ? '__source' : `__src${loopId}`
  const entriesVar = loopId === undefined ? '__entries' : `__entries${loopId}`
  lines.push(`${indent}const ${srcVar} = ${sourceCode}`)
  lines.push(
    `${indent}const ${entriesVar} = typeof ${srcVar} === 'number' ? Array.from({ length: ${srcVar} }, (_, i) => [i + 1, i, i]) : Array.isArray(${srcVar}) ? ${srcVar}.map((v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar} === 'object' ? Object.entries(${srcVar}).map(([k, v], i) => [v, k, i]) : []`,
  )
  lines.push(
    `${indent}for (const [${valuePattern}${indexVar ? `, ${indexVar}` : ''}${keyVar ? `, ${keyVar}` : ''}] of ${entriesVar}) {`,
  )
}

export function emitNestedForLoop(params: EmitNestedForParams): void {
  const { forDir, localVars, counter, lines, indent, rewriteExpr, emitBody } = params
  const raw = forDir.exp?.content.trim() ?? ''
  const parsed = parseForExpression(raw, '<template>', forDir.loc.start.line)
  const sourceCode = rewriteExpr(parsed.sourceExpr, localVars)
  const loopId = ++counter.id

  emitForLoopHeader(
    lines,
    indent,
    sourceCode,
    parsed.valuePattern,
    parsed.indexVar,
    parsed.keyVar,
    loopId,
  )
  const nextLocalVars = buildForLocalVars(
    localVars,
    parsed.valuePattern,
    parsed.indexVar,
    parsed.keyVar,
  )
  emitBody(nextLocalVars, indent + '  ')
  lines.push(`${indent}}`)
}
