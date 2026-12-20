import type { AnalyzedScript } from '../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { shouldScopeTemplateElement, type ScopedCssMatcher } from '../utils/css-match.js'
import type { DynamicForBlock, DynamicIfBlock } from '../compiler/context.js'
import { buildStaticSubstitutions } from '../compiler/render-helpers.js'
import { extractRootRefsFromExpr } from '../compiler/fallthrough/model.js'
import type { SlottedScopeEntry } from '../compiler/variants/binding-types.js'
import {
  buildForLocalVars,
  collectNestedIfChain,
  emitForLoopHeader,
  emitNestedForLoop,
  findForDirective,
} from './helpers/dynamic-for.js'
import { emitDynamicElementPropsAndDirectives } from './helpers/listeners.js'
import { wrapNullishFallback } from './helpers/shared-transform.js'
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
  filePath?: string
  needsAnchorHelper?: boolean
  enclosingForRootRefs?: readonly string[]
  slottedScopes?: readonly SlottedScopeEntry[]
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

function formatHostMountLine(hostVar: string, skipParam: string, useAnchorHelper: boolean): string {
  const call = useAnchorHelper
    ? `__replaceAnchor(${hostVar}, frag)`
    : `${hostVar}.replaceChildren(frag)`
  return skipParam ? `  if (!__skipDom) ${call}` : `  ${call}`
}

export function generateDynamicIfFunction(
  block: DynamicIfBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const skipParam = ctx.analyzed.useSignalRuntime && block.prerendered ? '__skipDom = false' : ''
  const blockCtx: DynamicRenderCodegenContext = block.slottedScopes?.length
    ? { ...ctx, slottedScopes: block.slottedScopes }
    : ctx
  const lines: string[] = [
    `function ${fnName}(${skipParam}) {`,
    `  if (!${block.varName}) return`,
    `  const frag = document.createDocumentFragment()`,
  ]

  block.branches.forEach((branch, index) => {
    const staticSubs = buildStaticSubstitutions(
      branch.staticScope,
      ctx.reactiveVarNames,
      ctx.excludedStaticNames,
    )
    const keyword = index === 0 ? 'if' : branch.condition !== null ? 'else if' : 'else'
    const cond =
      branch.condition !== null ? ` (${rwDynExpr(branch.condition, blockCtx, staticSubs)})` : ''
    lines.push(`  ${keyword}${cond} {`)
    emitDomNodes(
      branch.nodes,
      'frag',
      staticSubs,
      new Set(),
      blockCtx,
      { id: 0 },
      lines,
      '    ',
      false,
    )
    lines.push(`  }`)
  })

  lines.push(formatHostMountLine(block.varName, skipParam, Boolean(ctx.needsAnchorHelper)), `}`)
  return lines.join('\n')
}

export function generateDynamicForFunction(
  block: DynamicForBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const staticSubs = buildStaticSubstitutions(
    block.staticScope,
    ctx.reactiveVarNames,
    ctx.excludedStaticNames,
  )
  const sourceCode = rwDynExpr(block.sourceExpr, ctx, staticSubs)
  const skipParam = ctx.analyzed.useSignalRuntime && block.prerendered ? '__skipDom = false' : ''
  const localVars = buildForLocalVars(EMPTY_SET, block.valueVar, block.indexVar, block.keyVar)
  const blockCtx: DynamicRenderCodegenContext = {
    ...ctx,
    enclosingForRootRefs: extractRootRefsFromExpr(block.sourceExpr, ctx.analyzed),
    slottedScopes: block.slottedScopes,
  }

  const lines: string[] = [
    `function ${fnName}(${skipParam}) {`,
    `  if (!${block.varName}) return`,
    `  const frag = document.createDocumentFragment()`,
  ]
  emitForLoopHeader(lines, '  ', sourceCode, block.valueVar, block.indexVar, block.keyVar)
  emitDomNodes(
    [block.templateNode],
    'frag',
    staticSubs,
    localVars,
    blockCtx,
    { id: 0 },
    lines,
    '    ',
    false,
  )
  lines.push(
    `  }`,
    formatHostMountLine(block.varName, skipParam, Boolean(ctx.needsAnchorHelper)),
    `}`,
  )
  return lines.join('\n')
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
        `${indent}${parentVar}.appendChild(document.createTextNode(String(${wrapNullishFallback(exprCode, "''")})))`,
      )
      continue
    }

    if (node.type === NODE_TYPES.ELEMENT) {
      const ifDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if',
      )
      if (ifDir) {
        const { branches, nextIndex } = collectNestedIfChain(nodes, i, ifDir, node)
        i = nextIndex
        branches.forEach((br, bIdx) => {
          const kw = bIdx === 0 ? 'if' : br.cond !== null ? 'else if' : 'else'
          const condCode =
            br.cond !== null ? ` (${rwDynExpr(br.cond, ctx, staticSubs, localVars)})` : ''
          lines.push(`${indent}${kw}${condCode} {`)
          emitElementOrFor(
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

      emitElementOrFor(node, parentVar, staticSubs, localVars, ctx, counter, lines, indent, inSvg)
    }
  }
}

function emitElementOrFor(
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
  const forDir = findForDirective(el)
  if (forDir) {
    emitNestedForLoop({
      forDir,
      localVars,
      counter,
      lines,
      indent,
      rewriteExpr: (raw, locals) => rwDynExpr(raw, ctx, staticSubs, locals),
      emitBody: (nextLocalVars, bodyIndent, nestedSourceExpr) => {
        const innerRootRefs = extractRootRefsFromExpr(
          nestedSourceExpr,
          ctx.analyzed,
          localVars,
          ctx.enclosingForRootRefs,
        )
        emitSingleElement(
          el,
          parentVar,
          staticSubs,
          nextLocalVars,
          {
            ...ctx,
            enclosingForRootRefs:
              innerRootRefs.length > 0 ? innerRootRefs : ctx.enclosingForRootRefs,
          },
          counter,
          lines,
          bodyIndent,
          inSvg,
        )
      },
    })
    return
  }

  emitSingleElement(el, parentVar, staticSubs, localVars, ctx, counter, lines, indent, inSvg)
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

  const tagLower = el.tag.toLowerCase()
  const isSvgNode = inSvg || tagLower === 'svg'
  const varName = `el${++counter.id}`
  lines.push(
    isSvgNode
      ? `${indent}const ${varName} = document.createElementNS('http://www.w3.org/2000/svg', ${JSON.stringify(el.tag)})`
      : `${indent}const ${varName} = document.createElement(${JSON.stringify(el.tag)})`,
  )
  if (ctx.scopeAttr && shouldScopeTemplateElement(el, ctx.scopeMatcher)) {
    lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(ctx.scopeAttr)}, '')`)
  }
  for (const s of ctx.slottedScopes ?? []) {
    if (shouldScopeTemplateElement(el, s.matcher)) {
      lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(s.attr)}, '')`)
    }
  }

  const { hasHtmlDirective, deferredModelSyncLines, deferredModelListenerLines } =
    emitDynamicElementPropsAndDirectives({
      el,
      tagLower,
      varName,
      indent,
      filePath: ctx.filePath,
      analyzed: ctx.analyzed,
      computedNames: ctx.computedNames,
      templateRefNames: ctx.templateRefNames,
      staticSubs,
      localVars,
      enclosingForRootRefs: ctx.enclosingForRootRefs,
      lines,
      rwExpr: (raw, locals = localVars, isEvent = false) =>
        rwDynExpr(raw, ctx, staticSubs, locals, isEvent),
    })

  if (!hasHtmlDirective && el.children.length > 0) {
    emitDomNodes(
      el.children,
      varName,
      staticSubs,
      localVars,
      { ...ctx, slottedScopes: undefined },
      counter,
      lines,
      indent,
      isSvgNode && tagLower !== 'foreignobject',
    )
  }

  lines.push(...deferredModelSyncLines, ...deferredModelListenerLines)
  lines.push(`${indent}${parentVar}.appendChild(${varName})`)
}
