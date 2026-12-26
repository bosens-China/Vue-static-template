import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { isDynamicExpression } from '../../utils/expr.js'
import type { CompilePageContext, RenderComponentOptions, SlotEntry } from '../context.js'
import { findDirective, resolveImportedComponent } from '../render-helpers.js'
import { collectSlots } from '../variants/slot-for.js'

export interface DynamicMountWalkInfo {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  scope: Record<string, unknown>
  opts: RenderComponentOptions
  reactiveVars: ReadonlySet<string>
  localVars: ReadonlySet<string>
  loopVars: ReadonlySet<string>
  visiting: ReadonlySet<string>
}

/** A mounted child receives loop aliases as runtime props, unlike inlined templates that keep the loop. */
export function exposeLoopVars(walkCtx: DynamicMountWalkInfo): DynamicMountWalkInfo {
  const { loopVars, localVars, reactiveVars } = walkCtx
  if (loopVars.size === 0) return walkCtx
  return {
    ...walkCtx,
    reactiveVars: new Set([...reactiveVars, ...loopVars]),
    localVars: new Set([...localVars].filter((name) => !loopVars.has(name))),
  }
}

export type DynamicMountCheckResult =
  | { ok: true; rootTag: string; staticSlots?: Map<string, SlotEntry> }
  | { ok: false; reason: string }

function isMeaningful(node: TemplateChildNode): boolean {
  return (
    !(node.type === NODE_TYPES.TEXT && !node.content.trim()) && node.type !== NODE_TYPES.COMMENT
  )
}

function hasDynamicSlotNameInTemplate(nodes: readonly TemplateChildNode[]): boolean {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (node.tag === 'slot') {
      for (const p of node.props) {
        if (
          p.type === NODE_TYPES.DIRECTIVE &&
          p.name === 'bind' &&
          (!p.arg || p.arg.content === 'name')
        ) {
          return true
        }
      }
    }
    if (node.children.length > 0 && hasDynamicSlotNameInTemplate(node.children)) return true
  }
  return false
}

function findUnsupportedCallSiteSlotReason(
  nodes: readonly TemplateChildNode[],
  walkCtx: DynamicMountWalkInfo,
): string | null {
  for (const node of nodes) {
    if (node.type === NODE_TYPES.COMMENT || node.type === NODE_TYPES.TEXT) continue
    if (node.type === NODE_TYPES.INTERPOLATION) {
      const expr = node.content.content.trim()
      if (isDynamicExpression(expr, walkCtx.reactiveVars, walkCtx.localVars)) {
        return 'passes dynamic slot content to a stateful component inside a dynamic block'
      }
      continue
    }
    if (node.type === NODE_TYPES.ELEMENT) {
      if (resolveImportedComponent(node.tag, walkCtx.analyzed)) {
        return 'passes component slot content to a stateful component inside a dynamic block'
      }
      for (const prop of node.props) {
        if (prop.type !== NODE_TYPES.DIRECTIVE) continue
        if (prop.name === 'slot' && prop.exp?.content.trim()) {
          return 'passes scoped slot content to a stateful component inside a dynamic block'
        }
        if (prop.name === 'on' || prop.name === 'model' || prop.name === 'show') {
          return 'passes interactive slot content to a stateful component inside a dynamic block'
        }
        if (prop.exp?.content.trim()) {
          const expr = prop.exp.content.trim()
          if (isDynamicExpression(expr, walkCtx.reactiveVars, walkCtx.localVars)) {
            return 'passes dynamic slot content to a stateful component inside a dynamic block'
          }
        }
      }
      const nested = findUnsupportedCallSiteSlotReason(node.children, walkCtx)
      if (nested) return nested
    }
  }
  return null
}

function resolveSingleElementRootTag(
  childSfc: ParsedSfc,
  childAnalyzed: AnalyzedScript,
  childFilePath: string,
  pageCtx: CompilePageContext,
  seen: Set<string>,
): { ok: true; rootTag: string } | { ok: false; reason: string } {
  if (!childSfc.templateAst) {
    return {
      ok: false,
      reason: 'has an empty template; stateful components must have a single root element',
    }
  }
  const meaningful = childSfc.templateAst.children.filter(isMeaningful)
  if (meaningful.length !== 1 || meaningful[0]!.type !== NODE_TYPES.ELEMENT) {
    return {
      ok: false,
      reason: 'must have a single root element to be mounted dynamically inside a reactive block',
    }
  }
  const root = meaningful[0]!
  if (root.tag === 'template' || root.tag === 'slot') {
    return {
      ok: false,
      reason: `uses a \`<${root.tag}>\` root; stateful components must have a single concrete root element`,
    }
  }
  if (findDirective(root, 'if') || findDirective(root, 'for')) {
    return {
      ok: false,
      reason: 'has `v-if` or `v-for` on its root element; wrap it in a single root element',
    }
  }
  const nestedComp = resolveImportedComponent(root.tag, childAnalyzed)
  if (nestedComp) {
    if (nestedComp.hydrateStrategy) {
      return { ok: false, reason: 'wraps a lazy `defineAsyncComponent()` at its root' }
    }
    const nextPath =
      nestedComp.resolvedPath ??
      pageCtx.resolver?.resolveImport(nestedComp.specifier, childFilePath)
    if (!nextPath || seen.has(nextPath)) {
      return { ok: false, reason: 'has an unresolvable or recursive root component' }
    }
    seen.add(nextPath)
    const loaded = pageCtx.loadAndParseSfc(nextPath)
    return resolveSingleElementRootTag(loaded.sfc, loaded.analyzed, nextPath, pageCtx, seen)
  }
  return { ok: true, rootTag: root.tag }
}

export function checkDynamicStatefulMountable(
  el: TemplateElementNode,
  childSfc: ParsedSfc,
  childAnalyzed: AnalyzedScript,
  childFilePath: string,
  walkCtx: DynamicMountWalkInfo,
): DynamicMountCheckResult {
  if (childSfc.templateAst && hasDynamicSlotNameInTemplate(childSfc.templateAst.children)) {
    return { ok: false, reason: 'uses dynamic `<slot :name>`' }
  }

  const rootRes = resolveSingleElementRootTag(
    childSfc,
    childAnalyzed,
    childFilePath,
    walkCtx.opts.pageCtx,
    new Set([childFilePath]),
  )
  if (!rootRes.ok) return rootRes

  const tagSlotDir = findDirective(el, 'slot')
  if (tagSlotDir?.exp?.content.trim()) {
    return {
      ok: false,
      reason: 'passes scoped slot content to a stateful component inside a dynamic block',
    }
  }

  const meaningfulChildren = el.children.filter(isMeaningful)
  if (meaningfulChildren.length > 0) {
    const slotReason = walkCtx.opts.pageCtx.withRuntime(() =>
      findUnsupportedCallSiteSlotReason(meaningfulChildren, walkCtx),
    )
    if (slotReason) return { ok: false, reason: slotReason }
    const staticSlots = collectSlots(el, walkCtx.scope, walkCtx.opts, walkCtx.localVars)
    return { ok: true, rootTag: rootRes.rootTag, staticSlots }
  }

  return { ok: true, rootTag: rootRes.rootTag }
}
