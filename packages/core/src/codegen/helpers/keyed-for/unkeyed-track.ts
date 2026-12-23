import { getDynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../../sfc/parse.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { rewriteTemplateExpr } from '../../signal-codegen.js'
import { collectNestedIfChain, emitNestedForLoop, findForDirective } from '../dynamic-for.js'
import type { IdentifierAllocator } from '../hygiene/index.js'

function rwTrackExpr(
  raw: string,
  ctx: DynamicRenderCodegenContext,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars?: ReadonlySet<string>,
): string {
  return rewriteTemplateExpr(raw, ctx.analyzed, staticSubs, localVars, false)
}

function emitTrackSingleElement(
  el: TemplateElementNode,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  lines: string[],
  indent: string,
): void {
  const mountSpec = getDynamicMountSpec(el)
  if (mountSpec) {
    for (const rp of mountSpec.runtimeProps) {
      if (rp.isDynamic && rp.rawExpr) {
        lines.push(`${indent}void (${rwTrackExpr(rp.rawExpr, ctx, staticSubs, localVars)})`)
      }
    }
  }
  for (const p of el.props) {
    if (p.type !== NODE_TYPES.DIRECTIVE || !p.exp) continue
    if (
      p.name === 'for' ||
      p.name === 'if' ||
      p.name === 'else-if' ||
      p.name === 'else' ||
      p.name === 'on' ||
      p.name === 'slot'
    ) {
      continue
    }
    if (p.arg?.content === 'key') continue
    const raw = p.exp.content.trim()
    if (raw) lines.push(`${indent}void (${rwTrackExpr(raw, ctx, staticSubs, localVars)})`)
  }
  emitUnkeyedTrackNodes(el.children, staticSubs, localVars, ctx, alloc, lines, indent)
}

function emitTrackElementOrFor(
  el: TemplateElementNode,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  lines: string[],
  indent: string,
): void {
  const forDir = findForDirective(el)
  if (forDir) {
    const loopNum = Number(/\d+$/.exec(alloc.allocateNumbered('__tlp'))?.[0] ?? 1)
    emitNestedForLoop({
      forDir,
      localVars,
      counter: { id: loopNum - 1 },
      lines,
      indent,
      rewriteExpr: (raw, locals) => rwTrackExpr(raw, ctx, staticSubs, locals),
      emitBody: (nextLocals, bodyIndent) =>
        emitTrackSingleElement(
          el,
          staticSubs,
          nextLocals,
          ctx,
          alloc.fork(nextLocals),
          lines,
          bodyIndent,
        ),
    })
    return
  }
  emitTrackSingleElement(el, staticSubs, localVars, ctx, alloc, lines, indent)
}

export function emitUnkeyedTrackNodes(
  nodes: TemplateChildNode[],
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string>,
  ctx: DynamicRenderCodegenContext,
  alloc: IdentifierAllocator,
  lines: string[],
  indent: string,
): void {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    if (node.type === NODE_TYPES.INTERPOLATION) {
      const raw = node.content.content.trim()
      if (raw) lines.push(`${indent}void (${rwTrackExpr(raw, ctx, staticSubs, localVars)})`)
    } else if (node.type === NODE_TYPES.ELEMENT) {
      const ifDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if',
      )
      if (ifDir) {
        const { branches, nextIndex } = collectNestedIfChain(nodes, i, ifDir, node)
        i = nextIndex
        branches.forEach((br, bIdx) => {
          const kw = bIdx === 0 ? 'if' : br.cond !== null ? 'else if' : 'else'
          const condCode =
            br.cond !== null ? ` (${rwTrackExpr(br.cond, ctx, staticSubs, localVars)})` : ''
          lines.push(`${indent}${kw}${condCode} {`)
          emitTrackElementOrFor(br.el, staticSubs, localVars, ctx, alloc, lines, indent + '  ')
          lines.push(`${indent}}`)
        })
        continue
      }
      emitTrackElementOrFor(node, staticSubs, localVars, ctx, alloc, lines, indent)
    }
  }
}
