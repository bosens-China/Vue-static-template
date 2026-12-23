import type { DynamicForBlock } from '../../../compiler/context.js'
import { getDynamicMountSpec, hasDynamicMountNodes } from '../../../compiler/dynamic-mount/types.js'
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
import {
  emitDynamicMountInUnkeyed,
  emitUnkeyedDirectMountAdoptBlock,
} from '../dynamic-mount/emit-mount.js'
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

interface UnkeyedEmitEnv {
  staticSubs: ReadonlyMap<string, unknown>
  ctx: DynamicRenderCodegenContext
  domHelpers: DomHelperNames
  lines: string[]
  stopsExpr: string | null
}

function rwDynExpr(
  raw: string,
  ctx: DynamicRenderCodegenContext,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars?: ReadonlySet<string>,
  isEvent: boolean | 'callback' = false,
): string {
  return rewriteTemplateExpr(raw, ctx.analyzed, staticSubs, localVars, isEvent)
}

export interface GeneratedUnkeyedForBundle {
  stateInitLines: string[]
  fnCode: string
  stopCode?: string
}

export function generateUnkeyedForBundle(params: {
  block: DynamicForBlock
  fnName: string
  hostElVar: string
  canSkipInitial: boolean
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  ctx: DynamicRenderCodegenContext
  hoistedHelpers?: string[]
  templateCache?: Map<string, string>
}): GeneratedUnkeyedForBundle {
  const { block, fnName, hostElVar, canSkipInitial, allocator, domHelpers, ctx } = params
  const { hoistedHelpers, templateCache } = params
  const staticSubs = buildStaticSubstitutions(
    block.staticScope,
    ctx.reactiveVarNames,
    ctx.excludedStaticNames,
  )
  const localVars = buildForLocalVars(EMPTY_SET, block.valueVar, block.indexVar, block.keyVar)
  const hasMounts = hasDynamicMountNodes([block.templateNode])
  const stateVar = hasMounts ? allocator.allocateNumbered('__forState') : ''
  const stateInitLines = hasMounts ? [`const ${stateVar} = { stops: [], hydrated: false }`] : []
  const stopsExpr = hasMounts ? `${stateVar}.stops` : null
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
  const directSpec = hasMounts ? getDynamicMountSpec(block.templateNode) : undefined
  const rwFor = (
    raw: string,
    lcs: ReadonlySet<string> = localVars,
    isEvt: boolean | 'callback' = false,
  ) => rwDynExpr(raw, blockCtx, staticSubs, lcs, isEvt)
  if (
    directSpec &&
    !block.templateNode.props.some((p) => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if')
  ) {
    lines.push(
      ...emitUnkeyedDirectMountAdoptBlock({
        block,
        spec: directSpec,
        hostElVar,
        stateVar,
        entriesVar,
        patternHead,
        useAnchor: Boolean(ctx.needsAnchorHelper),
        staticSubs,
        localVars,
        ctx: blockCtx,
        alloc: fnAlloc,
        domHelpers,
        rwExpr: rwFor,
      }),
    )
  }
  if (hasMounts) lines.push(`  for (const __s of ${stateVar}.stops) __s(); ${stateVar}.stops = []`)
  if (skipParam) {
    const trackLines: string[] = []
    emitUnkeyedTrackNodes(
      [block.templateNode],
      staticSubs,
      localVars,
      blockCtx,
      fnAlloc.fork(localVars),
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
    rwExpr: rwFor,
    hoistedHelpers,
    templateCache,
  })
  if (!usedClone) {
    const env: UnkeyedEmitEnv = { staticSubs, ctx: blockCtx, domHelpers, lines, stopsExpr }
    emitDomNodes([block.templateNode], fragVar, localVars, fnAlloc, env, '    ', false)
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
  const stopCode = hasMounts
    ? `for (const __s of ${stateVar}.stops) __s(); ${stateVar}.stops = []`
    : undefined
  return { stateInitLines, fnCode: lines.join('\n'), ...(stopCode ? { stopCode } : {}) }
}

export function generateUnkeyedForFunction(
  params: Parameters<typeof generateUnkeyedForBundle>[0],
): string {
  return generateUnkeyedForBundle(params).fnCode
}

function emitDomNodes(
  nodes: TemplateChildNode[],
  parentVar: string,
  localVars: ReadonlySet<string>,
  alloc: IdentifierAllocator,
  env: UnkeyedEmitEnv,
  indent: string,
  inSvg: boolean,
): void {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    if (node.type === NODE_TYPES.COMMENT) continue
    if (node.type === NODE_TYPES.TEXT) {
      if (!node.content.trim() && node.content.includes('\n')) continue
      env.lines.push(
        `${indent}${parentVar}.appendChild(document.createTextNode(${JSON.stringify(node.content)}))`,
      )
      continue
    }
    if (node.type === NODE_TYPES.INTERPOLATION) {
      const exprCode = rwDynExpr(node.content.content.trim(), env.ctx, env.staticSubs, localVars)
      env.lines.push(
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
            br.cond !== null ? ` (${rwDynExpr(br.cond, env.ctx, env.staticSubs, localVars)})` : ''
          env.lines.push(`${indent}${kw}${condCode} {`)
          emitElementOrFor(br.el, parentVar, localVars, alloc, env, indent + '  ', inSvg)
          env.lines.push(`${indent}}`)
        })
        continue
      }
      emitElementOrFor(node, parentVar, localVars, alloc, env, indent, inSvg)
    }
  }
}

function emitElementOrFor(
  el: TemplateElementNode,
  parentVar: string,
  localVars: ReadonlySet<string>,
  alloc: IdentifierAllocator,
  env: UnkeyedEmitEnv,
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
      lines: env.lines,
      indent,
      rewriteExpr: (raw, locals) => rwDynExpr(raw, env.ctx, env.staticSubs, locals),
      emitBody: (nextLocalVars, bodyIndent, nestedSourceExpr) => {
        const innerRootRefs = extractRootRefsFromExpr(
          nestedSourceExpr,
          env.ctx.analyzed,
          localVars,
          env.ctx.enclosingForRootRefs,
        )
        const nextEnv: UnkeyedEmitEnv = {
          ...env,
          ctx: {
            ...env.ctx,
            enclosingForRootRefs:
              innerRootRefs.length > 0 ? innerRootRefs : env.ctx.enclosingForRootRefs,
          },
        }
        emitSingleElement(
          el,
          parentVar,
          nextLocalVars,
          alloc.fork(nextLocalVars),
          nextEnv,
          bodyIndent,
          inSvg,
        )
      },
    })
    return
  }
  emitSingleElement(el, parentVar, localVars, alloc, env, indent, inSvg)
}

function emitSingleElement(
  el: TemplateElementNode,
  parentVar: string,
  localVars: ReadonlySet<string>,
  alloc: IdentifierAllocator,
  env: UnkeyedEmitEnv,
  indent: string,
  inSvg: boolean,
): void {
  const mountSpec = getDynamicMountSpec(el)
  if (mountSpec) {
    emitDynamicMountInUnkeyed({
      el,
      spec: mountSpec,
      parentVar,
      adoptExpr: null,
      stopsExpr: env.stopsExpr,
      staticSubs: env.staticSubs,
      localVars,
      ctx: env.ctx,
      alloc,
      domHelpers: env.domHelpers,
      lines: env.lines,
      indent,
      rwExpr: (raw, lcs = localVars, isEvt = false) =>
        rwDynExpr(raw, env.ctx, env.staticSubs, lcs, isEvt),
    })
    return
  }
  if (el.tag === 'template') {
    emitDomNodes(el.children, parentVar, localVars, alloc, env, indent, inSvg)
    return
  }
  const tagLower = el.tag.toLowerCase()
  const isSvgNode = inSvg || tagLower === 'svg'
  const varName = alloc.allocateNumbered('el')
  env.lines.push(
    isSvgNode
      ? `${indent}const ${varName} = document.createElementNS('http://www.w3.org/2000/svg', ${JSON.stringify(el.tag)})`
      : `${indent}const ${varName} = document.createElement(${JSON.stringify(el.tag)})`,
  )
  const isolated = isIsolatedInlinedElement(el)
  if (!isolated && env.ctx.scopeAttr && shouldScopeTemplateElement(el, env.ctx.scopeMatcher)) {
    env.lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(env.ctx.scopeAttr)}, '')`)
  }
  if (!isolated) {
    for (const s of env.ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(el, s.matcher)) {
        env.lines.push(`${indent}${varName}.setAttribute(${JSON.stringify(s.attr)}, '')`)
      }
    }
  }
  const { hasHtmlDirective, deferredModelSyncLines, deferredModelListenerLines } =
    emitDynamicElementPropsAndDirectives({
      el,
      tagLower,
      varName,
      indent,
      filePath: env.ctx.filePath,
      analyzed: env.ctx.analyzed,
      computedNames: env.ctx.computedNames,
      templateRefNames: env.ctx.templateRefNames,
      staticSubs: env.staticSubs,
      localVars,
      enclosingForRootRefs: env.ctx.enclosingForRootRefs,
      refUpdateFnMap: env.ctx.refUpdateFnMap,
      mutatedRefs: env.ctx.mutatedRefs,
      domHelpers: env.domHelpers,
      lines: env.lines,
      rwExpr: (raw, locals = localVars, isEvent = false) =>
        rwDynExpr(raw, env.ctx, env.staticSubs, locals, isEvent),
    })
  if (!hasHtmlDirective && el.children.length > 0) {
    emitDomNodes(
      el.children,
      varName,
      localVars,
      alloc,
      { ...env, ctx: { ...env.ctx, slottedScopes: undefined } },
      indent,
      isSvgNode && tagLower !== 'foreignobject',
    )
  }
  env.lines.push(...deferredModelSyncLines, ...deferredModelListenerLines)
  env.lines.push(`${indent}${parentVar}.appendChild(${varName})`)
}
