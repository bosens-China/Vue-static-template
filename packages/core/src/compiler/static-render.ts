import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { escapeHtml, escapeTextNode } from '../utils/html.js'
import {
  bindDestructuredPattern,
  evaluateStaticExpression,
  isDynamicExpression,
} from '../utils/expr.js'
import { rewriteTemplateExpr } from '../codegen/signal-codegen.js'
import { buildForEntries } from '../utils/initial-eval.js'
import {
  nextScopedCounter,
  registerElementRef,
  type ChildComponentCompiler,
  type DynamicIfBranch,
  type RenderComponentOptions,
  type SlotEntry,
} from './context.js'
import { tryPrerenderDynamicFor, tryPrerenderDynamicIf } from './child-render.js'
import {
  buildStaticSubstitutions,
  checkDynamicTreeHelpers,
  collectPropDerivedNames,
  findDirective,
  parseForExpression,
  stripDirectives,
  tryEvalInitialValue,
} from './render-helpers.js'
import { renderElement } from './element-render.js'

export type { ChildComponentCompiler, RenderComponentOptions, SlotEntry }

const INLINE_HOST_TAGS = new Set(
  'a,abbr,b,button,cite,code,em,i,img,input,kbd,label,mark,output,q,select,small,span,strong,sub,sup,svg,textarea,time'.split(
    ',',
  ),
)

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
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, node.loc.start.line)
        html += escapeHtml(val)
      } else {
        const bindId = `${opts.componentPrefix}-t-${nextScopedCounter(opts.bindings, 't')}`
        const varName = registerElementRef(opts.bindings, 'data-bind', bindId, expr)
        const excludedProps = opts.isRoot ? undefined : getChildRuntimeExcluded(opts.analyzed)
        const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)
        const runtimeExpr = rewriteTemplateExpr(expr, opts.analyzed, staticSubs)
        opts.bindings.textBindings.push({
          attrName: 'data-bind',
          attrValue: bindId,
          varName,
          expr: runtimeExpr,
        })
        const initialVal = tryEvalInitialValue(expr, scope, opts.analyzed)
        html += `<span data-bind="${bindId}">${escapeHtml(initialVal)}</span>`
      }
      continue
    }

    if (node.type === NODE_TYPES.ELEMENT) {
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

  const isDynamic = chain.some(
    (b) =>
      b.condition !== null &&
      isDynamicExpression(b.condition, opts.analyzed.reactiveVarNames, localStaticVars),
  )

  if (isDynamic) {
    const hostId = `${opts.componentPrefix}-if-${nextScopedCounter(opts.bindings, 'if')}`
    const varName = registerElementRef(opts.bindings, 'data-if', hostId, hostId)
    const branches: DynamicIfBranch[] = chain.map((b) => ({
      condition: b.condition,
      nodes: [stripDirectives(b.el, new Set(['if', 'else-if', 'else']))],
      staticScope: { ...scope },
    }))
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
    })
    checkDynamicTreeHelpers(
      chain.map((c) => c.el),
      opts.bindings,
    )
    const hostTag = INLINE_HOST_TAGS.has(firstEl.tag.toLowerCase()) ? 'span' : 'div'
    return {
      branchHtml: `<${hostTag} data-if="${hostId}">${prerender.html}</${hostTag}>`,
      consumedTo: cursor,
      appliedRoot: false,
    }
  }

  const isSoleRootChain = canInheritRoot && cursor >= lastMeaningfulIdx
  for (const branch of chain) {
    const matches =
      branch.condition === null
        ? true
        : Boolean(
            evaluateStaticExpression(
              branch.condition,
              scope,
              opts.sfc.filePath,
              branch.el.loc.start.line,
            ),
          )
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
  const raw = forDir.exp?.content.trim() ?? ''
  const parsed = parseForExpression(raw, opts.sfc.filePath, forDir.loc.start.line)
  const strippedEl = stripDirectives(el, new Set(['for']))

  if (isDynamicExpression(parsed.sourceExpr, opts.analyzed.reactiveVarNames, localStaticVars)) {
    const listId = `${opts.componentPrefix}-list-${nextScopedCounter(opts.bindings, 'list')}`
    const varName = registerElementRef(opts.bindings, 'data-list', listId, listId)
    const prerender = await tryPrerenderDynamicFor(
      strippedEl,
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
      templateNode: strippedEl,
      staticScope: { ...scope },
      prerendered: prerender.ok,
    })
    checkDynamicTreeHelpers([strippedEl], opts.bindings)
    const hostTag = INLINE_HOST_TAGS.has(strippedEl.tag.toLowerCase()) ? 'span' : 'div'
    return `<${hostTag} data-list="${listId}" style="display: contents">${prerender.html}</${hostTag}>`
  }

  const sourceVal = evaluateStaticExpression(
    parsed.sourceExpr,
    scope,
    opts.sfc.filePath,
    forDir.loc.start.line,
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
  parsed: ReturnType<typeof parseForExpression>,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  line?: number,
): Promise<string> {
  let out = ''
  for (const entry of entries) {
    const itemScope: Record<string, unknown> = { ...scope }
    const bound = bindDestructuredPattern(parsed.valuePattern, entry.val, opts.sfc.filePath, line)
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

function getChildRuntimeExcluded(analyzed: AnalyzedScript): Set<string> {
  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed)
  return new Set([...propNames, ...propDerivedConsts.keys()])
}
