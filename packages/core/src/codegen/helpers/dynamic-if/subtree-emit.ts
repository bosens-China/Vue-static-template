import { getDynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import { emitDynamicMountInSubtree } from '../dynamic-mount/emit-mount.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../../sfc/parse.js'
import { isSvgOnlyTag } from '../../../sfc/sfc-checker/constants.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { collectNestedIfChain, findForDirective } from '../dynamic-for.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import { resolveRowKeyExpr } from '../keyed-for/codegen.js'
import { emitInlineKeyedFor } from '../keyed-for/inline-keyed.js'
import { emitFineGrainedAttrsAndDirectives, emitVPreFineGrainedElement } from './subtree-attrs.js'
import { emitSoleChildUnkeyedFor } from './sole-for.js'
import { allocateBranchKeep } from './branch-keep.js'
import {
  consumeContiguousTextRun,
  emitNestedDynamicRange,
  emitPlainImperativeElementOrFor,
  isPureTextOnlyChildren,
  mergeUnionDeps,
} from './subtree-text.js'

export interface FineGrainedBinding {
  code: string
  deps: Set<string>
  cleanupCode?: string
}

export interface SubtreeEmitState {
  ctx: DynamicRenderCodegenContext
  staticSubs: ReadonlyMap<string, unknown>
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  collectDeps: (rawExpr: string, locals: ReadonlySet<string>) => Set<string>
  rwExpr: (rawExpr: string, locals: ReadonlySet<string>, isEvent?: boolean | 'callback') => string
  refUpdateFnMap: ReadonlyMap<string, string>
  createLines: string[]
  adoptLines: string[]
  sharedBuilders?: Array<(emitAdopt: boolean) => string[]>
  bindings: FineGrainedBinding[]
  disposables?: string[]
  canAdopt: boolean
  needsKeyedForHelper?: boolean
  keyedRowSlices?: string[]
  usesKeyedRowFrag?: boolean
  deferInitialSyncToEffect?: boolean
  templateRefSyncs?: Array<{ refVarName: string; elVarName: string }>
  postMountLines?: string[]
}

export function emitSubtreeNodes(
  nodes: readonly TemplateChildNode[],
  parentVar: string,
  adoptSourceExpr: string | null,
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
  indent: string,
  inSvg: boolean,
  topRootVarsOut?: string[],
): void {
  let childElementIdx = 0
  let lastElVar: string | null = null

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    if (node.type === NODE_TYPES.COMMENT) continue

    if (node.type === NODE_TYPES.TEXT || node.type === NODE_TYPES.INTERPOLATION) {
      const run = consumeContiguousTextRun(nodes, i, locals, state)
      if (!run) continue
      i = run.endIndex
      if (run.exprCode === "''" && !run.isDynamic) continue

      const isKeyedRowTop = Boolean(topRootVarsOut && state.keyedRowSlices)
      if (!run.isDynamic) {
        if (isKeyedRowTop) {
          state.canAdopt = false
          state.usesKeyedRowFrag = true
          const textVar = state.allocator.allocateNumbered('t')
          state.createLines.push(
            `${indent}const ${textVar} = document.createTextNode(${run.exprCode})`,
          )
          state.keyedRowSlices!.push(textVar)
        } else {
          state.createLines.push(
            `${indent}${parentVar}.appendChild(document.createTextNode(${run.exprCode}))`,
          )
        }
        continue
      }

      if (topRootVarsOut || !run.hasNonEmptyStaticText) state.canAdopt = false
      const textVar = state.allocator.allocateNumbered('t')
      state.createLines.push(`${indent}const ${textVar} = document.createTextNode(${run.exprCode})`)
      if (isKeyedRowTop) {
        state.usesKeyedRowFrag = true
        state.keyedRowSlices!.push(textVar)
      } else {
        state.createLines.push(`${indent}${parentVar}.appendChild(${textVar})`)
      }
      if (adoptSourceExpr && state.canAdopt) {
        const adoptTextExpr = lastElVar
          ? `${lastElVar}?.nextSibling?.nodeType === 3 ? ${lastElVar}.nextSibling : null`
          : `${adoptSourceExpr}?.firstChild?.nodeType === 3 ? ${adoptSourceExpr}.firstChild : null`
        state.adoptLines.push(`${indent}const ${textVar} = ${adoptTextExpr}`)
      }
      state.bindings.push({
        code: `{ const __t = ${run.exprCode}; if (${textVar} && ${textVar}.textContent !== __t) ${textVar}.textContent = __t }`,
        deps: run.deps,
      })
      continue
    }

    if (node.type === NODE_TYPES.ELEMENT) {
      const ifDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if',
      )
      if (ifDir) {
        state.canAdopt = false
        const { branches, nextIndex } = collectNestedIfChain([...nodes], i, ifDir, node)
        i = nextIndex
        const keep = allocateBranchKeep(branches, locals, state)
        emitNestedDynamicRange(
          parentVar,
          state,
          indent,
          topRootVarsOut,
          (fragVar, rangeDeps, rangeIndent, stopsVar, markHasStops) => {
            const out: string[] = []
            branches.forEach((br, bIdx) => {
              if (br.cond !== null) mergeUnionDeps(rangeDeps, state.collectDeps(br.cond, locals))
              const kw = bIdx === 0 ? 'if' : br.cond !== null ? 'else if' : 'else'
              const cond = keep
                ? `${keep.nextVar} === ${bIdx}`
                : state.rwExpr(br.cond ?? '', locals)
              const condCode = br.cond !== null ? ` (${cond})` : ''
              out.push(`${rangeIndent}${kw}${condCode} {`)
              emitPlainImperativeElementOrFor(
                br.el,
                fragVar,
                locals,
                state,
                out,
                rangeIndent + '  ',
                inSvg,
                rangeDeps,
                stopsVar,
                markHasStops,
                keep?.patchVar,
              )
              out.push(`${rangeIndent}}`)
            })
            return out
          },
          branches.map((br) => br.el),
          keep,
        )
        continue
      }

      const forDir = findForDirective(node)
      if (forDir) {
        state.canAdopt = false
        const keyRawExpr = resolveRowKeyExpr(node)
        if (keyRawExpr !== null && forDir.exp?.content.trim()) {
          const isKeyedRowTop = Boolean(topRootVarsOut && state.keyedRowSlices)
          const ancVar = state.allocator.allocateNumbered('__kAnc')
          state.createLines.push(
            `${indent}const ${ancVar} = document.createComment ? document.createComment('') : document.createTextNode('')`,
            `${indent}${ancVar}.__isAnchor = true`,
            `${indent}${parentVar}.appendChild(${ancVar})`,
          )
          if (isKeyedRowTop) {
            state.usesKeyedRowFrag = true
            state.keyedRowSlices!.push(ancVar, `...(${ancVar}.__vn ?? [])`)
          }
          emitInlineKeyedFor({
            forEl: node,
            forDir,
            keyRawExpr,
            hostExpr: ancVar,
            locals,
            state,
            indent,
            inSvg,
            allowHydrate: false,
            isCommentAnchor: true,
          })
          continue
        }
        emitNestedDynamicRange(
          parentVar,
          state,
          indent,
          topRootVarsOut,
          (fragVar, rangeDeps, rangeIndent, stopsVar, markHasStops) => {
            const out: string[] = []
            emitPlainImperativeElementOrFor(
              node,
              fragVar,
              locals,
              state,
              out,
              rangeIndent,
              inSvg,
              rangeDeps,
              stopsVar,
              markHasStops,
            )
            return out
          },
          [node],
        )
        continue
      }

      if (node.tag === 'template') {
        state.canAdopt = false
        emitSubtreeNodes(
          node.children,
          parentVar,
          null,
          locals,
          state,
          indent,
          inSvg,
          topRootVarsOut,
        )
        continue
      }

      const elemAdoptExpr = adoptSourceExpr
        ? topRootVarsOut
          ? `${adoptSourceExpr}[${childElementIdx}]`
          : `${adoptSourceExpr}?.children?.[${childElementIdx}]`
        : null
      const mountSpec = getDynamicMountSpec(node)
      const elVar = mountSpec
        ? emitDynamicMountInSubtree({
            el: node,
            spec: mountSpec,
            parentVar,
            adoptExpr: elemAdoptExpr,
            locals,
            state,
            indent,
            isTopRoot: Boolean(topRootVarsOut),
          })
        : emitFineGrainedElement(
            node,
            parentVar,
            elemAdoptExpr,
            locals,
            state,
            indent,
            inSvg,
            Boolean(topRootVarsOut),
          )
      if (topRootVarsOut) {
        topRootVarsOut.push(elVar)
        state.keyedRowSlices?.push(elVar)
      }
      lastElVar = elVar
      childElementIdx++
    }
  }
}

export function emitFineGrainedElement(
  el: TemplateElementNode,
  parentVar: string,
  adoptExpr: string | null,
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
  indent: string,
  inSvg: boolean,
  isTopRoot: boolean,
): string {
  const tagLower = el.tag.toLowerCase()
  const isSvgNode = inSvg || isSvgOnlyTag(tagLower)
  const varName = state.allocator.allocateNumbered('el')

  if (el.isVPre) {
    return emitVPreFineGrainedElement(el, varName, parentVar, adoptExpr, state, indent, isTopRoot)
  }

  state.createLines.push(
    isSvgNode
      ? `${indent}const ${varName} = document.createElementNS('http://www.w3.org/2000/svg', ${JSON.stringify(el.tag)})`
      : `${indent}const ${varName} = document.createElement(${JSON.stringify(el.tag)})`,
  )
  if (adoptExpr) state.adoptLines.push(`${indent}const ${varName} = ${adoptExpr}`)

  const isolated = isIsolatedInlinedElement(el)
  if (!isolated && state.ctx.scopeAttr && shouldScopeTemplateElement(el, state.ctx.scopeMatcher)) {
    state.createLines.push(
      `${indent}${varName}.setAttribute(${JSON.stringify(state.ctx.scopeAttr)}, '')`,
    )
  }
  if (!isolated && isTopRoot) {
    for (const s of state.ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(el, s.matcher)) {
        state.createLines.push(`${indent}${varName}.setAttribute(${JSON.stringify(s.attr)}, '')`)
      }
    }
  }

  const { hasHtmlDirective, modelSyncLines, listenerLines } = emitFineGrainedAttrsAndDirectives(
    el,
    tagLower,
    varName,
    locals,
    state,
    indent,
  )

  const meaningful = el.children.filter(
    (c) => !(c.type === NODE_TYPES.TEXT && !c.content.trim()) && c.type !== NODE_TYPES.COMMENT,
  )
  const soleChildFor =
    !hasHtmlDirective &&
    meaningful.length === 1 &&
    meaningful[0]!.type === NODE_TYPES.ELEMENT &&
    !meaningful[0]!.props.some((p) => p.type === NODE_TYPES.DIRECTIVE && p.name === 'if')
      ? findForDirective(meaningful[0]!)
      : undefined

  if (soleChildFor && meaningful[0]!.type === NODE_TYPES.ELEMENT) {
    const childForEl = meaningful[0]!
    const keyRawExpr = resolveRowKeyExpr(childForEl)
    if (keyRawExpr !== null && soleChildFor.exp?.content.trim()) {
      emitInlineKeyedFor({
        forEl: childForEl,
        forDir: soleChildFor,
        keyRawExpr,
        hostExpr: varName,
        locals,
        state,
        indent,
        inSvg: isSvgNode && tagLower !== 'foreignobject',
        allowHydrate: state.canAdopt,
        isCommentAnchor: false,
      })
    } else {
      emitSoleChildUnkeyedFor({
        childForEl,
        hostVar: varName,
        locals,
        state,
        indent,
        inSvg: isSvgNode && tagLower !== 'foreignobject',
      })
    }
  } else if (!hasHtmlDirective && el.children.length > 0) {
    if (isPureTextOnlyChildren(el.children)) {
      const run = consumeContiguousTextRun(el.children, 0, locals, state)
      if (run && (run.exprCode !== "''" || run.isDynamic)) {
        state.createLines.push(
          `${indent}${varName}.appendChild(document.createTextNode(${run.exprCode}))`,
        )
        if (run.isDynamic) {
          state.bindings.push({
            code: `{ const __t = ${run.exprCode}; if (${varName} && ${varName}.textContent !== __t) ${varName}.textContent = __t }`,
            deps: run.deps,
          })
        }
      }
    } else {
      emitSubtreeNodes(
        el.children,
        varName,
        adoptExpr ? varName : null,
        locals,
        state,
        indent,
        isSvgNode && tagLower !== 'foreignobject',
      )
    }
  }

  state.createLines.push(...modelSyncLines, ...listenerLines)
  state.adoptLines.push(...listenerLines)
  if (!isTopRoot || parentVar !== '__roots') {
    state.createLines.push(`${indent}${parentVar}.appendChild(${varName})`)
  }
  return varName
}
