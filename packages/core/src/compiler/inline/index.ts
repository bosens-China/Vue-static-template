import { buildForLocalVars, extractForPatternBindings } from '../../codegen/helpers/dynamic-for.js'
import { type AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { isDynamicExpression } from '../../utils/expr.js'
import type { DynamicIfBranch, RenderComponentOptions } from '../context.js'
import {
  findDirective,
  parseForDirective,
  resolveImportedComponent,
  type ParsedForExpr,
} from '../render-helpers.js'
import { buildChildInlineBaseContext } from './expr-rewrite.js'
import {
  mergeFallthroughPropsOntoSingleRoot,
  partitionInlinedCallSiteProps,
} from './fallthrough-merge.js'
import { rewriteAndExpandChildTemplateNodes, type ProvidedInlineSlot } from './rewrite-ast.js'
import {
  evaluateInlinedChildScope,
  markIsolatedInlinedElement,
  registerChildComponentCss,
  registerComponentImportedStyles,
  registerHoistedChildImports,
} from './scope-isolation.js'
import { prepareDynamicMountElement } from '../dynamic-mount/prepare.js'
import {
  checkStatelessInlinableComponent,
  resolveInlineChildFilePath,
  throwDynamicBlockComponentError,
} from './stateless-check.js'

interface InlineWalkContext {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  scope: Record<string, unknown>
  opts: RenderComponentOptions
  reactiveVars: ReadonlySet<string>
  localVars: ReadonlySet<string>
  /** Aliases of `v-for` loops inside the block: their values only exist while the emitted loop runs. */
  loopVars: ReadonlySet<string>
  blockKind: 'v-if' | 'v-for'
  visiting: ReadonlySet<string>
  ancestorReservedNames: ReadonlySet<string>
}

async function collectAndInlineProvidedSlots(
  el: TemplateElementNode,
  walkCtx: InlineWalkContext,
): Promise<Map<string, ProvidedInlineSlot>> {
  const slots = new Map<string, ProvidedInlineSlot>()
  const withSlotScope = (p: string | null): InlineWalkContext =>
    p
      ? {
          ...walkCtx,
          ancestorReservedNames: new Set([
            ...walkCtx.ancestorReservedNames,
            ...extractForPatternBindings(p),
          ]),
        }
      : walkCtx

  const tagSlotDir = findDirective(el, 'slot')
  if (tagSlotDir) {
    const propsParam = tagSlotDir.exp?.content.trim() ?? null
    const inlined = await inlineNodesInternal(el.children, withSlotScope(propsParam))
    slots.set(tagSlotDir.arg?.content ?? 'default', { propsParam, nodes: inlined })
    return slots
  }

  const defaultNodes: TemplateChildNode[] = []
  for (const child of el.children) {
    if (child.type === NODE_TYPES.ELEMENT && child.tag === 'template') {
      const slotDir = findDirective(child, 'slot')
      if (slotDir) {
        const propsParam = slotDir.exp?.content.trim() ?? null
        const inlined = await inlineNodesInternal(child.children, withSlotScope(propsParam))
        slots.set(slotDir.arg?.content ?? 'default', { propsParam, nodes: inlined })
        continue
      }
    }
    if (!(child.type === NODE_TYPES.TEXT && !child.content.trim())) {
      defaultNodes.push(child)
    }
  }
  if (defaultNodes.length > 0 && !slots.has('default')) {
    slots.set('default', {
      propsParam: null,
      nodes: await inlineNodesInternal(defaultNodes, walkCtx),
    })
  }
  return slots
}

async function inlineSingleComponentElement(
  el: TemplateElementNode,
  specifier: string,
  walkCtx: InlineWalkContext,
  resolvedPath?: string,
  isAsyncHydrate = false,
): Promise<TemplateChildNode[]> {
  const { opts, blockKind } = walkCtx
  const childFilePath = resolveInlineChildFilePath({
    tag: el.tag,
    specifier,
    resolvedPath,
    filePath: walkCtx.sfc.filePath,
    line: el.loc.start.line,
    resolver: opts.pageCtx.resolver,
  })
  const fail = (reason: string): never =>
    throwDynamicBlockComponentError({
      tag: el.tag,
      blockKind,
      reason,
      file: walkCtx.sfc.filePath,
      line: el.loc.start.line,
      column: el.loc.start.column,
    })
  if (isAsyncHydrate) fail('uses `defineAsyncComponent()` lazy hydration in a dynamic block')
  if (walkCtx.visiting.has(childFilePath)) fail('contains recursive self-reference')

  const childIdentity = opts.pageCtx.getIdentity(childFilePath)
  const { sfc: childSfc, analyzed: rawChildAnalyzed } = opts.pageCtx.loadAndParseSfc(childFilePath)
  const mountDynamic = (childAnalyzed: AnalyzedScript) =>
    prepareDynamicMountElement({ el, childFilePath, childSfc, childAnalyzed, blockKind, walkCtx })
  const check = checkStatelessInlinableComponent(childSfc, rawChildAnalyzed)
  if (!check.ok) return mountDynamic(rawChildAnalyzed)

  registerComponentImportedStyles(opts.pageCtx, childFilePath, rawChildAnalyzed)
  const compiledStyles = registerChildComponentCss(
    opts.pageCtx,
    childFilePath,
    childSfc,
    childIdentity,
    false,
  )
  const { baseChildScope, childAnalyzed } = await evaluateInlinedChildScope(
    opts.pageCtx,
    childFilePath,
    childSfc,
    rawChildAnalyzed,
  )
  const recheck = checkStatelessInlinableComponent(childSfc, childAnalyzed)
  if (!recheck.ok) return mountDynamic(childAnalyzed)

  const providedSlots = await collectAndInlineProvidedSlots(el, walkCtx)
  const { passedPropExprs, emitHandlers, controlDirectives, fallthroughProps, keyProp } =
    partitionInlinedCallSiteProps({
      el,
      parentAnalyzed: walkCtx.analyzed,
      childAnalyzed,
      emitHelpers: recheck.emitHelpers,
      parentReactiveVars: walkCtx.reactiveVars,
      parentLocalVars: walkCtx.localVars,
      parentScope: walkCtx.scope,
      parentFilePath: walkCtx.sfc.filePath,
      pageCtx: opts.pageCtx,
    })

  const baseRewriteCtx = buildChildInlineBaseContext({
    childFilePath,
    childAnalyzed,
    baseChildScope,
    passedPropExprs,
    emitHandlers,
    emitHelpers: recheck.emitHelpers,
    providedSlots,
    hoistedImportRenames: registerHoistedChildImports({
      childFilePath,
      childAnalyzed,
      baseChildScope,
      hostOpts: opts,
      ancestorReservedNames: walkCtx.ancestorReservedNames,
    }),
  })

  const nextAncestorReserved = new Set<string>([
    ...walkCtx.ancestorReservedNames,
    ...baseRewriteCtx.exprMap.keys(),
    ...(childAnalyzed.hygiene?.allUsed ?? []),
  ])

  const childTemplateNodes = childSfc.templateAst
    ? await inlineNodesInternal(childSfc.templateAst.children, {
        sfc: childSfc,
        analyzed: childAnalyzed,
        scope: baseChildScope,
        opts,
        reactiveVars: childAnalyzed.reactiveVarNames,
        localVars: new Set(),
        loopVars: new Set(),
        blockKind,
        visiting: new Set([...walkCtx.visiting, childFilePath]),
        ancestorReservedNames: nextAncestorReserved,
      })
    : []

  const isMeaningful = (n: TemplateChildNode): boolean =>
    !(n.type === NODE_TYPES.TEXT && !n.content.trim()) && n.type !== NODE_TYPES.COMMENT
  const meaningfulRoots = childTemplateNodes.filter(isMeaningful)
  const isSingleElementRoot =
    meaningfulRoots.length === 1 && meaningfulRoots[0]!.type === NODE_TYPES.ELEMENT

  const expanded = rewriteAndExpandChildTemplateNodes(
    childTemplateNodes,
    {
      ...baseRewriteCtx,
      childScopeAttr: compiledStyles.scopedMatcher ? childIdentity.scopeAttr : null,
      childScopedMatcher: compiledStyles.scopedMatcher ?? null,
      childSlottedMatcher: compiledStyles.slottedMatcher ?? null,
    },
    new Set(),
    !isSingleElementRoot,
  )

  const expandedMeaningful = expanded.filter(isMeaningful)
  if (expandedMeaningful.length === 1 && expandedMeaningful[0]!.type === NODE_TYPES.ELEMENT) {
    const singleRoot = expandedMeaningful[0]!
    if (!isSingleElementRoot) markIsolatedInlinedElement(singleRoot)
    mergeFallthroughPropsOntoSingleRoot(singleRoot, fallthroughProps)
    if (keyProp) singleRoot.props.unshift(keyProp)
    if (controlDirectives.length > 0) singleRoot.props.unshift(...controlDirectives)
    return [singleRoot]
  }

  if (keyProp || controlDirectives.length > 0) {
    return [
      {
        type: NODE_TYPES.ELEMENT,
        tag: 'template',
        tagType: 0,
        props: [...controlDirectives, ...(keyProp ? [keyProp] : [])],
        children: expanded,
        isSelfClosing: false,
        loc: el.loc,
      },
    ]
  }
  return expanded
}

async function inlineNodesInternal(
  nodes: readonly TemplateChildNode[],
  walkCtx: InlineWalkContext,
): Promise<TemplateChildNode[]> {
  const out: TemplateChildNode[] = []
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT || node.isVPre) {
      out.push(node)
      continue
    }
    const forDir = findDirective(node, 'for')
    let nodeWalkCtx = walkCtx
    if (forDir) {
      const parsed = parseForDirective(forDir, walkCtx.sfc.filePath)
      const isDyn = walkCtx.opts.pageCtx.withRuntime(() =>
        isDynamicExpression(parsed.sourceExpr, walkCtx.reactiveVars, walkCtx.localVars),
      )
      const addFor = (base: ReadonlySet<string>) =>
        buildForLocalVars(base, parsed.valuePattern, parsed.indexVar, parsed.keyVar)
      nodeWalkCtx = isDyn
        ? {
            ...walkCtx,
            ancestorReservedNames: addFor(walkCtx.ancestorReservedNames),
            reactiveVars: addFor(walkCtx.reactiveVars),
          }
        : {
            ...walkCtx,
            ancestorReservedNames: addFor(walkCtx.ancestorReservedNames),
            localVars: addFor(walkCtx.localVars),
            loopVars: addFor(walkCtx.loopVars),
          }
    }
    const imported = resolveImportedComponent(node.tag, walkCtx.analyzed)
    if (imported) {
      out.push(
        ...(await inlineSingleComponentElement(
          node,
          imported.specifier,
          nodeWalkCtx,
          imported.resolvedPath,
          Boolean(imported.hydrateStrategy),
        )),
      )
      continue
    }
    if (node.children.length === 0) {
      out.push(node)
      continue
    }
    out.push({ ...node, children: await inlineNodesInternal(node.children, nodeWalkCtx) })
  }
  return out
}

export async function inlineStatelessComponentsInNodes(
  nodes: readonly TemplateChildNode[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  blockKind: 'v-if' | 'v-for',
  reactiveVars: ReadonlySet<string> = opts.analyzed.reactiveVarNames,
): Promise<TemplateChildNode[]> {
  return inlineNodesInternal(nodes, {
    sfc: opts.sfc,
    analyzed: opts.analyzed,
    scope,
    opts,
    reactiveVars,
    localVars: localStaticVars,
    loopVars: new Set(),
    blockKind,
    visiting: new Set([opts.sfc.filePath]),
    ancestorReservedNames: new Set([...reactiveVars, ...localStaticVars]),
  })
}

export async function inlineStatelessComponentsInSingleElement(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  blockKind: 'v-if' | 'v-for',
  reactiveVars: ReadonlySet<string> = opts.analyzed.reactiveVarNames,
): Promise<TemplateElementNode> {
  const inlined = await inlineStatelessComponentsInNodes(
    [el],
    scope,
    opts,
    localStaticVars,
    blockKind,
    reactiveVars,
  )
  if (inlined.length === 1 && inlined[0]!.type === NODE_TYPES.ELEMENT) return inlined[0]!
  return {
    type: NODE_TYPES.ELEMENT,
    tag: 'template',
    tagType: 0,
    props: [],
    children: inlined,
    isSelfClosing: false,
    loc: el.loc,
  }
}

export async function inlineDynamicIfBranches(
  chain: ReadonlyArray<{ condition: string | null }>,
  strippedEls: readonly TemplateElementNode[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
): Promise<{ branches: DynamicIfBranch[]; branchTopEls: TemplateElementNode[] }> {
  const branches: DynamicIfBranch[] = []
  for (let idx = 0; idx < chain.length; idx++) {
    const nodes = await inlineStatelessComponentsInNodes(
      [strippedEls[idx]!],
      scope,
      opts,
      localStaticVars,
      'v-if',
    )
    branches.push({ condition: chain[idx]!.condition, nodes, staticScope: { ...scope } })
  }
  const branchTopEls = branches.flatMap((b) =>
    b.nodes.filter((n): n is TemplateElementNode => n.type === NODE_TYPES.ELEMENT),
  )
  return { branches, branchTopEls }
}

export async function inlineDynamicForItemElement(
  strippedEl: TemplateElementNode,
  parsed: ParsedForExpr,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
): Promise<TemplateElementNode> {
  const reactiveVars = buildForLocalVars(
    opts.analyzed.reactiveVarNames,
    parsed.valuePattern,
    parsed.indexVar,
    parsed.keyVar,
  )
  return inlineStatelessComponentsInSingleElement(
    strippedEl,
    scope,
    opts,
    localStaticVars,
    'v-for',
    reactiveVars,
  )
}
