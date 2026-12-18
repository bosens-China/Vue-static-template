import type { AnalyzedScript } from '../sfc/analyze-script.js'
import {
  NODE_TYPES,
  getModifierName,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { BOOLEAN_HTML_ATTRS, toCamelCase } from '../utils/html.js'
import { collectBindingNames, parseJsExpression } from '../utils/ast.js'
import { shouldScopeTemplateElement, type ScopedCssMatcher } from '../utils/css-match.js'
import type { DynamicForBlock, DynamicIfBlock } from '../compiler/context.js'
import { buildEventListenerStatement } from './dom-helpers.js'
import { rewriteTemplateExpr } from './signal-codegen.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface DynamicRenderCodegenContext {
  analyzed: AnalyzedScript
  computedNames: ReadonlySet<string>
  templateRefNames: ReadonlySet<string>
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  reactiveVarNames: ReadonlySet<string>
  excludedStaticNames: ReadonlySet<string>
}

function rwDynExpr(
  raw: string,
  ctx: DynamicRenderCodegenContext,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars?: ReadonlySet<string>,
  isEvent = false,
): string {
  return rewriteTemplateExpr(raw, ctx.analyzed, staticSubs, localVars, isEvent)
}

export function generateDynamicIfFunction(
  block: DynamicIfBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const skipParam = ctx.analyzed.useSignalRuntime && block.prerendered ? '__skipDom = false' : ''
  const lines: string[] = []
  lines.push(`function ${fnName}(${skipParam}) {`)
  lines.push(`  if (!${block.varName}) return`)
  lines.push(`  const frag = document.createDocumentFragment()`)

  block.branches.forEach((branch, index) => {
    const staticSubs = buildStaticSubs(
      branch.staticScope,
      ctx.reactiveVarNames,
      ctx.excludedStaticNames,
    )
    const keyword = index === 0 ? 'if' : branch.condition !== null ? 'else if' : 'else'
    const cond =
      branch.condition !== null ? ` (${rwDynExpr(branch.condition, ctx, staticSubs)})` : ''
    lines.push(`  ${keyword}${cond} {`)
    emitDomNodes(branch.nodes, 'frag', staticSubs, new Set(), ctx, { id: 0 }, lines, '    ', false)
    lines.push(`  }`)
  })

  lines.push(
    skipParam
      ? `  if (!__skipDom) ${block.varName}.replaceChildren(frag)`
      : `  ${block.varName}.replaceChildren(frag)`,
  )
  lines.push(`}`)
  return lines.join('\n')
}

export function generateDynamicForFunction(
  block: DynamicForBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const staticSubs = buildStaticSubs(
    block.staticScope,
    ctx.reactiveVarNames,
    ctx.excludedStaticNames,
  )
  const sourceCode = rwDynExpr(block.sourceExpr, ctx, staticSubs)
  const skipParam = ctx.analyzed.useSignalRuntime && block.prerendered ? '__skipDom = false' : ''

  const localVars = extractForPatternBindings(block.valueVar)
  if (block.indexVar) localVars.add(block.indexVar)
  if (block.keyVar) localVars.add(block.keyVar)

  const lines: string[] = []
  lines.push(`function ${fnName}(${skipParam}) {`)
  lines.push(`  if (!${block.varName}) return`)
  lines.push(`  const frag = document.createDocumentFragment()`)
  lines.push(`  const __source = ${sourceCode}`)
  lines.push(
    `  const __entries = typeof __source === 'number' ? Array.from({ length: __source }, (_, i) => [i + 1, i, i]) : Array.isArray(__source) ? __source.map((v, i) => [v, i, i]) : __source && typeof __source === 'object' ? Object.entries(__source).map(([k, v], i) => [v, k, i]) : []`,
  )
  lines.push(
    `  for (const [${block.valueVar}${block.indexVar ? `, ${block.indexVar}` : ''}${block.keyVar ? `, ${block.keyVar}` : ''}] of __entries) {`,
  )
  emitDomNodes(
    [block.templateNode],
    'frag',
    staticSubs,
    localVars,
    ctx,
    { id: 0 },
    lines,
    '    ',
    false,
  )
  lines.push(`  }`)
  lines.push(
    skipParam
      ? `  if (!__skipDom) ${block.varName}.replaceChildren(frag)`
      : `  ${block.varName}.replaceChildren(frag)`,
  )
  lines.push(`}`)
  return lines.join('\n')
}

function buildStaticSubs(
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

function extractForPatternBindings(pattern: string): Set<string> {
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

function emitDomNodes(
  nodes: TemplateChildNode[],
  parentVar: string,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  counter: { id: number },
  lines: string[],
  indent: string,
  inSvg: boolean,
): void {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    if (node.type === NODE_TYPES.COMMENT) continue

    if (node.type === NODE_TYPES.TEXT) {
      if (!node.content.trim() && node.content.includes('\n')) continue
      lines.push(
        `${indent}${parentVar}.appendChild(document.createTextNode(${JSON.stringify(node.content)}))`,
      )
      continue
    }

    if (node.type === NODE_TYPES.INTERPOLATION) {
      const exprCode = rwDynExpr(node.content.content.trim(), ctx, staticSubs, localVars)
      lines.push(
        `${indent}${parentVar}.appendChild(document.createTextNode(String(${exprCode} ?? '')))`,
      )
      continue
    }

    if (node.type === NODE_TYPES.ELEMENT) {
      const ifDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if',
      )
      if (ifDir) {
        const branches: Array<{ cond: string | null; el: TemplateElementNode }> = [
          { cond: ifDir.exp?.content.trim() ?? 'false', el: node },
        ]
        while (i + 1 < nodes.length) {
          const next = nodes[i + 1]!
          if (next.type === NODE_TYPES.TEXT && !next.content.trim()) {
            i++
            continue
          }
          if (next.type === NODE_TYPES.ELEMENT) {
            const elseIf = next.props.find(
              (p): p is TemplateDirectiveNode =>
                p.type === NODE_TYPES.DIRECTIVE && p.name === 'else-if',
            )
            const elseDir = next.props.find(
              (p): p is TemplateDirectiveNode =>
                p.type === NODE_TYPES.DIRECTIVE && p.name === 'else',
            )
            if (elseIf) {
              branches.push({ cond: elseIf.exp?.content.trim() ?? 'false', el: next })
              i++
              continue
            }
            if (elseDir) {
              branches.push({ cond: null, el: next })
              i++
              break
            }
          }
          break
        }
        branches.forEach((br, bIdx) => {
          const kw = bIdx === 0 ? 'if' : br.cond !== null ? 'else if' : 'else'
          const condCode =
            br.cond !== null ? ` (${rwDynExpr(br.cond, ctx, staticSubs, localVars)})` : ''
          lines.push(`${indent}${kw}${condCode} {`)
          emitSingleElement(
            br.el,
            parentVar,
            staticSubs,
            localVars,
            ctx,
            counter,
            lines,
            indent + '  ',
            inSvg,
          )
          lines.push(`${indent}}`)
        })
        continue
      }

      emitSingleElement(node, parentVar, staticSubs, localVars, ctx, counter, lines, indent, inSvg)
    }
  }
}

function emitSingleElement(
  el: TemplateElementNode,
  parentVar: string,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  counter: { id: number },
  lines: string[],
  indent: string,
  inSvg: boolean,
): void {
  if (el.tag === 'template') {
    emitDomNodes(el.children, parentVar, staticSubs, localVars, ctx, counter, lines, indent, inSvg)
    return
  }

  const isSvgNode = inSvg || el.tag.toLowerCase() === 'svg'
  const varName = `el${++counter.id}`
  lines.push(
    isSvgNode
      ? `${indent}const ${varName} = document.createElementNS('http://www.w3.org/2000/svg', ${JSON.stringify(el.tag)})`
      : `${indent}const ${varName} = document.createElement(${JSON.stringify(el.tag)})`,
  )
  if (ctx.scopeAttr && shouldScopeTemplateElement(el, ctx.scopeMatcher)) {
    lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(ctx.scopeAttr)}, '')`)
  }

  let staticClass = ''
  let staticStyle = ''
  let hasHtmlDirective = false

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'class') {
        staticClass = prop.value?.content ?? ''
        lines.push(`${indent}${varName}.setAttribute('class', ${JSON.stringify(staticClass)})`)
      } else if (prop.name === 'style') {
        staticStyle = prop.value?.content ?? ''
        lines.push(`${indent}${varName}.setAttribute('style', ${JSON.stringify(staticStyle)})`)
      } else if (prop.name === 'ref') {
        lines.push(
          `${indent}${varName}.setAttribute('data-ref', ${JSON.stringify(prop.value?.content ?? '')})`,
        )
      } else {
        lines.push(
          `${indent}${varName}.setAttribute(${JSON.stringify(prop.name)}, ${JSON.stringify(prop.value?.content ?? '')})`,
        )
      }
      continue
    }

    if (
      prop.name === 'if' ||
      prop.name === 'else-if' ||
      prop.name === 'else' ||
      prop.name === 'for'
    ) {
      continue
    }

    if (prop.name === 'bind') {
      if (!prop.arg) {
        const exprCode = rwDynExpr(prop.exp?.content.trim() ?? '{}', ctx, staticSubs, localVars)
        lines.push(
          `${indent}for (const [__k, __v] of Object.entries(${exprCode} ?? {})) { if (__v != null && __v !== false) ${varName}.setAttribute(__k, __v === true ? '' : String(__v)) }`,
        )
        continue
      }

      const attrName = prop.arg.content
      if (attrName === 'key') continue
      const exprCode = rwDynExpr(
        prop.exp?.content.trim() || toCamelCase(attrName),
        ctx,
        staticSubs,
        localVars,
      )

      if (attrName === 'class') {
        const basePart = staticClass ? `${JSON.stringify(staticClass)} + ' ' + ` : ''
        lines.push(`${indent}${varName}.className = (${basePart}__toClass(${exprCode})).trim()`)
      } else if (attrName === 'style') {
        const basePart = staticStyle ? `${JSON.stringify(staticStyle + '; ')} + ` : ''
        lines.push(
          `${indent}${varName}.setAttribute('style', (${basePart}__toStyle(${exprCode})).trim())`,
        )
      } else if (BOOLEAN_HTML_ATTRS.has(attrName)) {
        lines.push(
          `${indent}${varName}.toggleAttribute(${JSON.stringify(attrName)}, Boolean(${exprCode}))`,
        )
      } else {
        lines.push(
          `${indent}{ const __v = ${exprCode}; if (__v != null && __v !== false) ${varName}.setAttribute(${JSON.stringify(attrName)}, String(__v)) }`,
        )
      }
      continue
    }

    if (prop.name === 'show') {
      const exprCode = rwDynExpr(prop.exp?.content.trim() ?? 'true', ctx, staticSubs, localVars)
      lines.push(`${indent}${varName}.style.display = (${exprCode}) ? '' : 'none'`)
      continue
    }

    if (prop.name === 'html') {
      hasHtmlDirective = true
      const exprCode = rwDynExpr(prop.exp?.content.trim() ?? "''", ctx, staticSubs, localVars)
      lines.push(`${indent}${varName}.innerHTML = String(${exprCode} ?? '')`)
      continue
    }

    if (prop.name === 'on' && prop.arg && prop.exp) {
      const evtExpr = ctx.analyzed.useSignalRuntime
        ? rwDynExpr(
            prop.exp.content.trim(),
            ctx,
            staticSubs,
            new Set([...localVars, '$event']),
            true,
          )
        : prop.exp.content.trim()
      lines.push(
        `${indent}${buildEventListenerStatement(
          varName,
          prop.arg.content,
          evtExpr,
          prop.modifiers.map(getModifierName),
          ctx.analyzed.useSignalRuntime ? EMPTY_SET : ctx.computedNames,
          ctx.analyzed.useSignalRuntime ? EMPTY_SET : ctx.templateRefNames,
          staticSubs,
          localVars,
        )}`,
      )
    }
  }

  if (!hasHtmlDirective && el.children.length > 0) {
    emitDomNodes(
      el.children,
      varName,
      staticSubs,
      localVars,
      ctx,
      counter,
      lines,
      indent,
      isSvgNode,
    )
  }

  lines.push(`${indent}${parentVar}.appendChild(${varName})`)
}
