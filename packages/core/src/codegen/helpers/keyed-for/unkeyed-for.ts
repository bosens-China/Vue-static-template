import type { DynamicForBlock } from '../../../compiler/context.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import { extractRootRefsFromExpr } from '../../../compiler/fallthrough/model.js'
import { buildStaticSubstitutions } from '../../../compiler/render-helpers.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../../sfc/parse.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { rewriteTemplateExpr } from '../../signal-codegen.js'
import {
  buildForLocalVars,
  collectNestedIfChain,
  emitNestedForLoop,
  findForDirective,
} from '../dynamic-for.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import { emitDynamicElementPropsAndDirectives } from '../listeners.js'
import { wrapNullishFallback } from '../shared-transform.js'
import {
  buildDynamicTemplateRefQuerySyncLines,
  collectMatchingDynamicTemplateRefs,
} from '../template-ref/index.js'
import { tryEmitTemplateClonedUnkeyedRow } from './template-clone.js'
import { emitUnkeyedTrackNodes } from './unkeyed-track.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

function rwDynExpr(
  raw: string,
  ctx: DynamicRenderCodegenContext,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars?: ReadonlySet<string>,
  isEvent = false,
): string {
  return rewriteTemplateExpr(raw, ctx.analyzed, staticSubs, localVars, isEvent)
}

export function generateUnkeyedForFunction(params: {
  block: DynamicForBlock
  fnName: string
  hostElVar: string
  canSkipInitial: boolean
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  ctx: DynamicRenderCodegenContext
  hoistedHelpers?: string[]
  templateCache?: Map<string, string>
}): string {
  const {
    block,
    fnName,
    hostElVar,
    canSkipInitial,
    allocator,
    domHelpers,
    ctx,
    hoistedHelpers,
    templateCache,
  } = params
  const staticSubs = buildStaticSubstitutions(
    block.staticScope,
    ctx.reactiveVarNames,
    ctx.excludedStaticNames,
  )
  const localVars = buildForLocalVars(EMPTY_SET, block.valueVar, block.indexVar, block.keyVar)
  const fnAlloc = allocator.fork(localVars)
  const fragVar = fnAlloc.allocate('frag')
  const sourceCode = rwDynExpr(block.sourceExpr, ctx, staticSubs)
  const skipParam = ctx.analyzed.useSignalRuntime && canSkipInitial ? '__skipDom = false' : ''
  const blockCtx: DynamicRenderCodegenContext = {
    ...ctx,
    enclosingForRootRefs: extractRootRefsFromExpr(block.sourceExpr, ctx.analyzed),
    slottedScopes: block.slottedScopes,
  }

  const srcVar = fnAlloc.isTaken('__source') ? fnAlloc.allocate('__source') : '__source'
  const entriesVar = fnAlloc.isTaken('__entries') ? fnAlloc.allocate('__entries') : '__entries'
  fnAlloc.reserve(srcVar)
  fnAlloc.reserve(entriesVar)

  const lines: string[] = [
    `function ${fnName}(${skipParam}) {`,
    `  if (!${hostElVar}) return`,
    `  const ${srcVar} = ${sourceCode}`,
    `  const ${entriesVar} = typeof ${srcVar} === 'number' ? Array.from({ length: ${srcVar} }, (_, i) => [i + 1, i, i]) : Array.isArray(${srcVar}) ? ${srcVar}.map((v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar}[Symbol.iterator] === 'function' ? Array.from(${srcVar}, (v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar} === 'object' ? Object.entries(${srcVar}).map(([k, v], i) => [v, k, i]) : []`,
  ]

  const patternHead = `[${block.valueVar}${block.indexVar ? `, ${block.indexVar}` : ''}${block.keyVar ? `, ${block.keyVar}` : ''}]`
  if (skipParam) {
    const trackLines: string[] = []
    const trackAlloc = fnAlloc.fork(localVars)
    emitUnkeyedTrackNodes(
      [block.templateNode],
      staticSubs,
      localVars,
      blockCtx,
      trackAlloc,
      trackLines,
      '      ',
    )
    if (trackLines.length > 0) {
      lines.push(
        `  if (__skipDom) {`,
        `    for (const ${patternHead} of ${entriesVar}) {`,
        ...trackLines,
        `    }`,
        `    return`,
        `  }`,
      )
    } else {
      lines.push(`  if (__skipDom) return`)
    }
  }

  lines.push(
    `  const ${fragVar} = document.createDocumentFragment()`,
    `  for (const ${patternHead} of ${entriesVar}) {`,
  )
  const usedClone = tryEmitTemplateClonedUnkeyedRow({
    rootEl: block.templateNode,
    parentVar: fragVar,
    staticSubs,
    locals: localVars,
    ctx: blockCtx,
    alloc: fnAlloc,
    moduleAllocator: allocator,
    domHelpers,
    lines,
    indent: '    ',
    rwExpr: (raw, locals = localVars, isEvent = false) =>
      rwDynExpr(raw, blockCtx, staticSubs, locals, isEvent),
    hoistedHelpers,
    templateCache,
  })
  if (!usedClone) {
    emitDomNodes(
      [block.templateNode],
      fragVar,
      staticSubs,
      localVars,
      blockCtx,
      fnAlloc,
      domHelpers,
      lines,
      '    ',
      false,
    )
  }
  const mountCall = ctx.needsAnchorHelper
    ? `${domHelpers.replaceAnchor}(${hostElVar}, ${fragVar})`
    : `${hostElVar}.replaceChildren(${fragVar})`
  const dynRefs = ctx.analyzed.useSignalRuntime
    ? collectMatchingDynamicTemplateRefs([block.templateNode], ctx.analyzed)
    : []
  const refSyncLines = buildDynamicTemplateRefQuerySyncLines(
    dynRefs,
    ctx.queryRoot ?? 'document',
    '  ',
  )
  lines.push(`  }`, `  ${mountCall}`, ...refSyncLines, `}`)
  return lines.join('\n')
}

function emitDomNodes(
  nodes: TemplateChildNode[],
  parentVar: string,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  domHelpers: DomHelperNames,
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
            alloc,
            domHelpers,
            lines,
            indent + '  ',
            inSvg,
          )
          lines.push(`${indent}}`)
        })
        continue
      }
      emitElementOrFor(
        node,
        parentVar,
        staticSubs,
        localVars,
        ctx,
        alloc,
        domHelpers,
        lines,
        indent,
        inSvg,
      )
    }
  }
}

function emitElementOrFor(
  el: TemplateElementNode,
  parentVar: string,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  domHelpers: DomHelperNames,
  lines: string[],
  indent: string,
  inSvg: boolean,
): void {
  const forDir = findForDirective(el)
  if (forDir) {
    const loopNum = Number(/\d+$/.exec(alloc.allocateNumbered('__lp'))?.[0] ?? 1)
    const counter = { id: loopNum - 1 }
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
          alloc.fork(nextLocalVars),
          domHelpers,
          lines,
          bodyIndent,
          inSvg,
        )
      },
    })
    return
  }
  emitSingleElement(
    el,
    parentVar,
    staticSubs,
    localVars,
    ctx,
    alloc,
    domHelpers,
    lines,
    indent,
    inSvg,
  )
}

function emitSingleElement(
  el: TemplateElementNode,
  parentVar: string,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  domHelpers: DomHelperNames,
  lines: string[],
  indent: string,
  inSvg: boolean,
): void {
  if (el.tag === 'template') {
    emitDomNodes(
      el.children,
      parentVar,
      staticSubs,
      localVars,
      ctx,
      alloc,
      domHelpers,
      lines,
      indent,
      inSvg,
    )
    return
  }
  const tagLower = el.tag.toLowerCase()
  const isSvgNode = inSvg || tagLower === 'svg'
  const varName = alloc.allocateNumbered('el')
  lines.push(
    isSvgNode
      ? `${indent}const ${varName} = document.createElementNS('http://www.w3.org/2000/svg', ${JSON.stringify(el.tag)})`
      : `${indent}const ${varName} = document.createElement(${JSON.stringify(el.tag)})`,
  )
  const isolated = isIsolatedInlinedElement(el)
  if (!isolated && ctx.scopeAttr && shouldScopeTemplateElement(el, ctx.scopeMatcher)) {
    lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(ctx.scopeAttr)}, '')`)
  }
  if (!isolated) {
    for (const s of ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(el, s.matcher)) {
        lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(s.attr)}, '')`)
      }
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
      refUpdateFnMap: ctx.refUpdateFnMap,
      mutatedRefs: ctx.mutatedRefs,
      domHelpers,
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
      alloc,
      domHelpers,
      lines,
      indent,
      isSvgNode && tagLower !== 'foreignobject',
    )
  }
  lines.push(...deferredModelSyncLines, ...deferredModelListenerLines)
  lines.push(`${indent}${parentVar}.appendChild(${varName})`)
}
