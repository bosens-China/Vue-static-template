import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { hasSvgChildren } from '../sfc/sfc-checker/constants.js'
import { escapeHtml, escapeTextNode } from '../utils/html.js'
import {
  bindDestructuredPattern,
  evaluateStaticExpression,
  isDynamicExpression,
} from '../utils/expr.js'
import { rewriteTemplateExpr } from '../codegen/signal-codegen.js'
import { buildForEntries, resolveStaticBranchCondition } from '../utils/initial-eval.js'
import {
  nextScopedCounter,
  registerElementRef,
  type ChildComponentCompiler,
  type RenderComponentOptions,
  type SlotEntry,
} from './context.js'
import { tryPrerenderDynamicFor, tryPrerenderDynamicIf } from './child-render.js'
import {
  buildStaticSubstitutions,
  checkDynamicTreeHelpers,
  findDirective,
  getRuntimeExcludedStaticNames,
  parseForDirective,
  stripDirectives,
  tryEvalInitialValue,
  warnIfUnkeyedEditableFor,
} from './render-helpers.js'
import { formatTemplateAnchorHtml, resolveDynamicHostWrapper } from './fallthrough/html-anchors.js'
import { renderElement } from './element-render.js'
import { inlineDynamicForItemElement, inlineDynamicIfBranches } from './inline/index.js'

export type { ChildComponentCompiler, RenderComponentOptions, SlotEntry }

export async function renderTemplateNodes(
  nodes: TemplateChildNode[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string> = new Set(),
  applyParentScope = false,
): Promise<string> {
  let html = ''
  const reactiveVars = opts.analyzed.reactiveVarNames

  const isMeaningful = (n: TemplateChildNode): boolean =>
    !(n.type === NODE_TYPES.TEXT && !n.content.trim()) && n.type !== NODE_TYPES.COMMENT
  const nonEmptyNodes = nodes.filter(isMeaningful)
  const isSingleElementRoot =
    nonEmptyNodes.length === 1 && nonEmptyNodes[0]!.type === NODE_TYPES.ELEMENT
  const firstMeaningfulIdx = nodes.findIndex(isMeaningful)
  let lastMeaningfulIdx = -1
  for (let k = nodes.length - 1; k >= 0; k--) {
    if (isMeaningful(nodes[k]!)) {
      lastMeaningfulIdx = k
      break
    }
  }
  let handledRootInstance = false

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!

    if (node.type === NODE_TYPES.COMMENT) continue

    if (node.type === NODE_TYPES.TEXT) {
      html += escapeTextNode(node.content)
      continue
    }

    if (node.type === NODE_TYPES.INTERPOLATION) {
      const expr = node.content.content.trim()
      html += opts.pageCtx.withRuntime(() => {
        if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, node.loc.start.line)
          return escapeHtml(val)
        }
        const bindId = `${opts.componentPrefix}-t-${nextScopedCounter(opts.bindings, 't')}`
        const varName = registerElementRef(opts.bindings, 'data-bind', bindId, expr)
        const excludedProps = getRuntimeExcludedStaticNames(opts.analyzed, opts.isRoot)
        const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)
        const runtimeExpr = rewriteTemplateExpr(expr, opts.analyzed, staticSubs)
        opts.bindings.textBindings.push({
          attrName: 'data-bind',
          attrValue: bindId,
          varName,
          expr: runtimeExpr,
        })
        const initialVal = tryEvalInitialValue(expr, scope, opts.analyzed, localStaticVars)
        return `<span data-bind="${bindId}">${escapeHtml(initialVal)}</span>`
      })
      continue
    }

    if (node.type === NODE_TYPES.ELEMENT) {
      if (!node.isVPre) {
        const ifDir = findDirective(node, 'if')
        if (ifDir) {
          const { branchHtml, consumedTo, appliedRoot } = await renderIfChain(
            nodes,
            i,
            scope,
            opts,
            localStaticVars,
            applyParentScope && i === firstMeaningfulIdx,
            lastMeaningfulIdx,
          )
          if (appliedRoot) handledRootInstance = true
          html += branchHtml
          i = consumedTo
          continue
        }

        const forDir = findDirective(node, 'for')
        if (forDir) {
          html += await renderForElement(node, forDir, scope, opts, localStaticVars)
          continue
        }
      }

      const inheritParent = applyParentScope && isSingleElementRoot
      const instAttr = inheritParent ? opts.instanceAttr : undefined
      if (inheritParent) handledRootInstance = true
      html += await renderElement(
        node,
        scope,
        opts,
        localStaticVars,
        inheritParent,
        instAttr,
        renderTemplateNodes,
      )
    }
  }

  if (applyParentScope && opts.instanceAttr && !handledRootInstance) {
    return `<div data-c="${opts.instanceAttr}" style="display: contents">${html}</div>`
  }
  return html
}

async function renderIfChain(
  nodes: TemplateChildNode[],
  startIndex: number,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  canInheritRoot = false,
  lastMeaningfulIdx = -1,
): Promise<{ branchHtml: string; consumedTo: number; appliedRoot: boolean }> {
  const firstEl = nodes[startIndex] as TemplateElementNode
  const firstIf = findDirective(firstEl, 'if')!

  const chain: Array<{ condition: string | null; el: TemplateElementNode }> = [
    { condition: firstIf.exp?.content.trim() ?? 'false', el: firstEl },
  ]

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
      const elseIf = findDirective(next, 'else-if')
      const elseDir = findDirective(next, 'else')
      if (elseIf) {
        chain.push({ condition: elseIf.exp?.content.trim() ?? 'false', el: next })
        cursor++
        continue
      }
      if (elseDir) {
        chain.push({ condition: null, el: next })
        cursor++
        break
      }
    }
    break
  }

  const staticEvals = opts.pageCtx.withRuntime(() =>
    chain.map((b) =>
      b.condition === null
        ? true
        : resolveStaticBranchCondition(
            b.condition,
            scope,
            opts.analyzed.reactiveVarNames,
            localStaticVars,
            opts.sfc.filePath,
            b.el.loc.start.line,
          ),
    ),
  )
  const firstTrueStaticIdx = staticEvals.findIndex((v) => v === true)
  const firstDynamicIdx = staticEvals.findIndex((v) => v === null)
  const isDynamic =
    firstDynamicIdx !== -1 && (firstTrueStaticIdx === -1 || firstDynamicIdx < firstTrueStaticIdx)

  if (isDynamic) {
    const liveChain = chain.flatMap((b, k) =>
      staticEvals[k] === false || (firstTrueStaticIdx !== -1 && k > firstTrueStaticIdx)
        ? []
        : [staticEvals[k] === true ? { condition: null, el: b.el } : b],
    )
    const hostId = `${opts.componentPrefix}-if-${nextScopedCounter(opts.bindings, 'if')}`
    const varName = registerElementRef(opts.bindings, 'data-if', hostId, hostId)
    const strippedEls = liveChain.map((b) =>
      stripDirectives(b.el, new Set(['if', 'else-if', 'else'])),
    )
    const { branches, branchTopEls } = await inlineDynamicIfBranches(
      liveChain,
      strippedEls,
      scope,
      opts,
      localStaticVars,
    )
    const prerender = await tryPrerenderDynamicIf(
      branches,
      scope,
      opts,
      localStaticVars,
      renderTemplateNodes,
    )
    opts.bindings.dynamicIfBlocks.push({
      hostId,
      varName,
      branches,
      prerendered: prerender.ok,
      prerenderedBranchIndex: prerender.branchIndex,
      ...(prerender.adoptable ? { adoptableBranchIndex: prerender.branchIndex } : {}),
      ...(hasSvgChildren(opts.parentTag) ? { inSvg: true } : {}),
      ...(opts.slottedScopes?.length ? { slottedScopes: opts.slottedScopes } : {}),
    })
    checkDynamicTreeHelpers(branchTopEls, opts.bindings)
    const wrapper = resolveDynamicHostWrapper(branchTopEls, opts.parentTag, false)
    if (wrapper.kind === 'template') {
      opts.bindings.needsAnchorHelper = true
      return {
        branchHtml: formatTemplateAnchorHtml('data-if', hostId, prerender.html),
        consumedTo: cursor,
        appliedRoot: false,
      }
    }
    const styleAttr = wrapper.displayContents ? ' style="display: contents"' : ''
    return {
      branchHtml: `<${wrapper.tag} data-if="${hostId}"${styleAttr}>${prerender.html}</${wrapper.tag}>`,
      consumedTo: cursor,
      appliedRoot: false,
    }
  }

  const isSoleRootChain = canInheritRoot && cursor >= lastMeaningfulIdx
  for (let bIdx = 0; bIdx < chain.length; bIdx++) {
    const branch = chain[bIdx]!
    const matches = staticEvals[bIdx] === true
    if (matches) {
      const stripped = stripDirectives(branch.el, new Set(['if', 'else-if', 'else']))
      const forDir = findDirective(stripped, 'for')
      const applyRoot = isSoleRootChain && !forDir
      const instAttr = applyRoot ? opts.instanceAttr : undefined
      const branchHtml = forDir
        ? await renderForElement(stripped, forDir, scope, opts, localStaticVars)
        : await renderElement(
            stripped,
            scope,
            opts,
            localStaticVars,
            applyRoot,
            instAttr,
            renderTemplateNodes,
          )
      return { branchHtml, consumedTo: cursor, appliedRoot: applyRoot }
    }
  }

  return { branchHtml: '', consumedTo: cursor, appliedRoot: false }
}

async function renderForElement(
  el: TemplateElementNode,
  forDir: TemplateDirectiveNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
): Promise<string> {
  const { parsed, isDyn } = opts.pageCtx.withRuntime(() => {
    const p = parseForDirective(forDir, opts.sfc.filePath)
    return {
      parsed: p,
      isDyn: isDynamicExpression(p.sourceExpr, opts.analyzed.reactiveVarNames, localStaticVars),
    }
  })
  const strippedEl = stripDirectives(el, new Set(['for']))

  if (isDyn) {
    const inlinedForEl = await inlineDynamicForItemElement(
      strippedEl,
      parsed,
      scope,
      opts,
      localStaticVars,
    )
    const listId = `${opts.componentPrefix}-list-${nextScopedCounter(opts.bindings, 'list')}`
    const varName = registerElementRef(opts.bindings, 'data-list', listId, listId)
    const prerender = await tryPrerenderDynamicFor(
      inlinedForEl,
      parsed,
      scope,
      opts,
      localStaticVars,
      renderForEntriesHtml,
      forDir.loc.start.line,
    )
    opts.bindings.dynamicForBlocks.push({
      listId,
      varName,
      sourceExpr: parsed.sourceExpr,
      valueVar: parsed.valuePattern,
      indexVar: parsed.indexVar,
      keyVar: parsed.keyVar,
      templateNode: inlinedForEl,
      staticScope: { ...scope },
      prerendered: prerender.ok,
      ...(hasSvgChildren(opts.parentTag) ? { inSvg: true } : {}),
      ...(opts.slottedScopes?.length ? { slottedScopes: opts.slottedScopes } : {}),
    })
    warnIfUnkeyedEditableFor(inlinedForEl, opts.pageCtx, opts.sfc.filePath, forDir.loc.start.line)
    checkDynamicTreeHelpers([inlinedForEl], opts.bindings)
    const wrapper = resolveDynamicHostWrapper([inlinedForEl], opts.parentTag, true)
    if (wrapper.kind === 'template') {
      opts.bindings.needsAnchorHelper = true
      return formatTemplateAnchorHtml('data-list', listId, prerender.html)
    }
    return `<${wrapper.tag} data-list="${listId}"${wrapper.displayContents ? ' style="display: contents"' : ''}>${prerender.html}</${wrapper.tag}>`
  }

  const sourceVal = opts.pageCtx.withRuntime(() =>
    evaluateStaticExpression(parsed.sourceExpr, scope, opts.sfc.filePath, forDir.loc.start.line),
  )

  return renderForEntriesHtml(
    strippedEl,
    buildForEntries(sourceVal),
    parsed,
    scope,
    opts,
    localStaticVars,
    forDir.loc.start.line,
  )
}

export async function renderForEntriesHtml(
  strippedEl: TemplateElementNode,
  entries: ReturnType<typeof buildForEntries>,
  parsed: ReturnType<typeof parseForDirective>,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  line?: number,
): Promise<string> {
  let out = ''
  for (const entry of entries) {
    const itemScope: Record<string, unknown> = { ...scope }
    const bound = opts.pageCtx.withRuntime(() =>
      bindDestructuredPattern(parsed.valuePattern, entry.val, opts.sfc.filePath, line),
    )
    Object.assign(itemScope, bound)
    const nextLocals = new Set(localStaticVars)
    for (const k of Object.keys(bound)) nextLocals.add(k)
    if (parsed.indexVar) {
      itemScope[parsed.indexVar] = entry.idx
      nextLocals.add(parsed.indexVar)
    }
    if (parsed.keyVar) {
      itemScope[parsed.keyVar] = entry.third
      nextLocals.add(parsed.keyVar)
    }
    out += await renderElement(
      strippedEl,
      itemScope,
      opts,
      nextLocals,
      false,
      undefined,
      renderTemplateNodes,
    )
  }
  return out
}
