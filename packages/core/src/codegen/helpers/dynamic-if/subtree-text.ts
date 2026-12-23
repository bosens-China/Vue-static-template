import { getDynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import { extractRootRefsFromExpr } from '../../../compiler/fallthrough/model.js'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../../../sfc/parse.js'
import { extractFreeIdentifiers } from '../../../utils/ast.js'
import { isDynamicExpression } from '../../../utils/expr.js'
import { emitDynamicMountInSubtree } from '../dynamic-mount/emit-mount.js'
import { emitNestedForLoop, findForDirective } from '../dynamic-for.js'
import { emitBranchKeep, hasFixedTopNodes, type BranchKeep } from './branch-keep.js'
import { wrapNullishFallback } from '../shared-transform.js'
import {
  buildDynamicTemplateRefNullStmts,
  buildDynamicTemplateRefQuerySyncLines,
  collectMatchingDynamicTemplateRefs,
} from '../template-ref/index.js'
import { emitFineGrainedElement, emitSubtreeNodes, type SubtreeEmitState } from './subtree-emit.js'

export function isSubtreeExprDynamic(
  raw: string,
  reactiveVarNames: ReadonlySet<string>,
  locals: ReadonlySet<string>,
): boolean {
  if (locals.size > 0) {
    for (const id of extractFreeIdentifiers(raw)) {
      if (locals.has(id)) return true
    }
  }
  return isDynamicExpression(raw, reactiveVarNames, locals)
}

export function mergeUnionDeps(target: Set<string>, source: Iterable<string>): void {
  for (const d of source) target.add(d)
}

export interface ContiguousTextRun {
  exprCode: string
  isDynamic: boolean
  hasNonEmptyStaticText: boolean
  deps: Set<string>
  endIndex: number
}

export function consumeContiguousTextRun(
  nodes: readonly TemplateChildNode[],
  startIndex: number,
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
): ContiguousTextRun | null {
  const parts: string[] = []
  const deps = new Set<string>()
  let isDynamic = false
  let hasNonEmptyStaticText = false
  let cursor = startIndex - 1

  for (let i = startIndex; i < nodes.length; i++) {
    const n = nodes[i]!
    if (n.type === NODE_TYPES.COMMENT) {
      cursor = i
      continue
    }
    if (n.type === NODE_TYPES.TEXT) {
      cursor = i
      if (!n.content.trim() && n.content.includes('\n')) continue
      if (n.content.length > 0) {
        hasNonEmptyStaticText = true
        parts.push(JSON.stringify(n.content))
      }
      continue
    }
    if (n.type === NODE_TYPES.INTERPOLATION) {
      cursor = i
      const raw = n.content.content.trim()
      if (isSubtreeExprDynamic(raw, state.ctx.reactiveVarNames, locals)) {
        isDynamic = true
        mergeUnionDeps(deps, state.collectDeps(raw, locals))
      }
      const rw = state.rwExpr(raw, locals)
      parts.push(`String(${wrapNullishFallback(rw, "''")})`)
      continue
    }
    break
  }

  if (cursor < startIndex) return null
  return {
    exprCode: parts.length === 0 ? "''" : parts.length === 1 ? parts[0]! : parts.join(' + '),
    isDynamic,
    hasNonEmptyStaticText,
    deps,
    endIndex: cursor,
  }
}

export function isPureTextOnlyChildren(nodes: readonly TemplateChildNode[]): boolean {
  let hasTextOrInterp = false
  for (const n of nodes) {
    if (n.type === NODE_TYPES.COMMENT) continue
    if (n.type === NODE_TYPES.ELEMENT) return false
    if (n.type === NODE_TYPES.TEXT && !n.content.trim() && n.content.includes('\n')) continue
    hasTextOrInterp = true
  }
  return hasTextOrInterp
}

export function emitNestedDynamicRange(
  parentVar: string,
  state: SubtreeEmitState,
  indent: string,
  topRootVarsOut: string[] | undefined,
  buildFragBody: (
    fragVar: string,
    depsOut: Set<string>,
    bodyIndent: string,
    stopsVar: string,
    markHasStops: () => void,
  ) => string[],
  rangeNodes?: readonly TemplateChildNode[],
  keep?: BranchKeep,
): void {
  const { keepDecl, keepGuard, keepRun } = emitBranchKeep(keep, indent)
  const deps = new Set<string>()
  const fragVar = state.allocator.allocateNumbered('__f')
  const isKeyedRowTop = Boolean(topRootVarsOut && state.keyedRowSlices)
  const dynRefs = rangeNodes
    ? collectMatchingDynamicTemplateRefs(rangeNodes, state.ctx.analyzed)
    : []
  const qRoot = state.ctx.queryRoot ?? 'document'
  const refSyncLines = buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, indent + '  ')
  const refNullCode =
    dynRefs.length > 0 ? buildDynamicTemplateRefNullStmts(dynRefs).join('; ') : undefined

  if (topRootVarsOut && !isKeyedRowTop) {
    const syncRootFn = state.allocator.allocateNumbered('__syncRoot')
    const stopsVar = state.allocator.allocateNumbered('__rStops')
    let hasStops = false
    const bodyLines = buildFragBody(fragVar, deps, indent + '    ', stopsVar, () => {
      hasStops = true
    })
    const stopClear = hasStops ? `for (const __s of ${stopsVar}) __s(); ${stopsVar} = []` : ''
    const allCleanups = [stopClear, refNullCode].filter(Boolean).join('; ')
    state.createLines.push(
      ...(hasStops ? [`${indent}let ${stopsVar} = []`] : []),
      ...keepDecl,
      `${indent}const ${syncRootFn} = (__initialFrag) => {`,
      ...keepGuard,
      ...(hasStops ? [`${indent}  ${stopClear}`] : []),
      `${indent}  const ${fragVar} = __initialFrag || document.createDocumentFragment()`,
      ...bodyLines,
      `${indent}  if (!__initialFrag) { __mountHost(${fragVar})${refSyncLines.length > 0 ? `; ${buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, '').join('; ')}` : ''} }`,
      ...keepRun,
      `${indent}}`,
      `${indent}${syncRootFn}(${parentVar})`,
    )
    if (dynRefs.length > 0) {
      state.postMountLines?.push(...buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, ''))
    }
    if (hasStops) {
      if (!state.disposables) state.disposables = []
      state.disposables.push(stopClear)
    }
    if (deps.size > 0 || state.ctx.analyzed.useSignalRuntime) {
      state.bindings.push({
        code: `${syncRootFn}(null)`,
        deps,
        ...(allCleanups ? { cleanupCode: allCleanups } : {}),
      })
    }
    return
  }

  const stopsVar = state.allocator.allocateNumbered('__sStops')
  let hasStops = false
  const bodyLines = buildFragBody(fragVar, deps, indent + '    ', stopsVar, () => {
    hasStops = true
  })
  const stopClear = hasStops ? `for (const __s of ${stopsVar}) __s(); ${stopsVar} = []` : ''
  const allCleanups = [stopClear, refNullCode].filter(Boolean).join('; ')
  const anchorVar = state.allocator.allocateNumbered('__anc')
  const listVar = state.allocator.allocateNumbered('__sub')
  const syncFnVar = state.allocator.allocateNumbered('__syncSub')
  const mountLines = isKeyedRowTop
    ? [
        `${indent}  const __p = ${anchorVar}.parentNode`,
        `${indent}  if (__p) {`,
        `${indent}    if (__p.insertBefore) __p.insertBefore(${fragVar}, ${anchorVar})`,
        `${indent}    else __p.replaceChildren(${fragVar})`,
        `${indent}  }`,
      ]
    : [
        `${indent}  if (${parentVar}.insertBefore) ${parentVar}.insertBefore(${fragVar}, ${anchorVar})`,
        `${indent}  else ${parentVar}.replaceChildren(${fragVar})`,
      ]
  const willDeferToEffect = Boolean(
    state.deferInitialSyncToEffect &&
    (deps.size > 0 || state.ctx.analyzed.useSignalRuntime || isKeyedRowTop),
  )
  state.createLines.push(
    `${indent}const ${anchorVar} = document.createComment ? document.createComment('') : document.createTextNode('')`,
    `${indent}${parentVar}.appendChild(${anchorVar})`,
    `${indent}let ${listVar} = []`,
    ...(hasStops ? [`${indent}let ${stopsVar} = []`] : []),
    ...keepDecl,
    `${indent}const ${syncFnVar} = () => {`,
    ...keepGuard,
    ...(hasStops ? [`${indent}  ${stopClear}`] : []),
    `${indent}  for (const __n of ${listVar}) __n.parentNode?.removeChild(__n)`,
    `${indent}  const ${fragVar} = document.createDocumentFragment()`,
    ...bodyLines,
    `${indent}  ${listVar} = [...(${fragVar}.childNodes ?? ${fragVar}.children ?? [])]`,
    ...mountLines,
    ...refSyncLines,
    ...keepRun,
    `${indent}}`,
    ...(willDeferToEffect ? [] : [`${indent}${syncFnVar}()`]),
  )
  if (!willDeferToEffect && dynRefs.length > 0) {
    state.postMountLines?.push(...buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, ''))
  }
  if (hasStops) {
    if (!state.disposables) state.disposables = []
    state.disposables.push(stopClear)
  }
  if (isKeyedRowTop) {
    state.usesKeyedRowFrag = true
    state.keyedRowSlices!.push(`...${listVar}`, anchorVar)
  }
  if (deps.size > 0 || state.ctx.analyzed.useSignalRuntime || isKeyedRowTop) {
    state.bindings.push({
      code: `${syncFnVar}()`,
      deps,
      ...(allCleanups ? { cleanupCode: allCleanups } : {}),
    })
  }
}

export function emitPlainImperativeElementOrFor(
  el: TemplateElementNode,
  parentVar: string,
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
  linesOut: string[],
  indent: string,
  inSvg: boolean,
  depsOut: Set<string>,
  stopsVar?: string,
  markHasStops?: () => void,
  patchVar?: string,
): void {
  const pushStops = (childStops: readonly string[], curIndent: string): void => {
    if (!stopsVar || childStops.length === 0) return
    markHasStops?.()
    for (const s of childStops) linesOut.push(`${curIndent}${stopsVar}.push(() => { ${s} })`)
  }
  const forDir = findForDirective(el)
  if (forDir) {
    const loopNum = Number(/\d+$/.exec(state.allocator.allocateNumbered('__lp'))?.[0] ?? 1)
    const loopCounter = { id: loopNum - 1 }
    emitNestedForLoop({
      forDir,
      localVars: locals,
      counter: loopCounter,
      lines: linesOut,
      indent,
      rewriteExpr: (raw, lcs) => {
        mergeUnionDeps(depsOut, state.collectDeps(raw, lcs))
        return state.rwExpr(raw, lcs)
      },
      emitBody: (nextLocals, bodyIndent, nestedSourceExpr) => {
        const innerRefs = extractRootRefsFromExpr(
          nestedSourceExpr,
          state.ctx.analyzed,
          locals,
          state.ctx.enclosingForRootRefs,
        )
        const childStops: string[] = []
        const childState: SubtreeEmitState = {
          ...state,
          ctx: {
            ...state.ctx,
            enclosingForRootRefs: innerRefs.length > 0 ? innerRefs : state.ctx.enclosingForRootRefs,
          },
          createLines: linesOut,
          adoptLines: [],
          bindings: [],
          disposables: childStops,
          deferInitialSyncToEffect: false,
          templateRefSyncs: undefined,
          postMountLines: undefined,
        }
        const mountSpec = getDynamicMountSpec(el)
        if (mountSpec) {
          emitDynamicMountInSubtree({
            el,
            spec: mountSpec,
            parentVar,
            adoptExpr: null,
            locals: nextLocals,
            state: childState,
            indent: bodyIndent,
            isTopRoot: false,
          })
        } else {
          emitFineGrainedElement(
            el,
            parentVar,
            null,
            nextLocals,
            childState,
            bodyIndent,
            inSvg,
            false,
          )
        }
        if (childState.needsKeyedForHelper) state.needsKeyedForHelper = true
        for (const b of childState.bindings) {
          mergeUnionDeps(depsOut, b.deps)
          if (b.cleanupCode) childStops.push(b.cleanupCode)
        }
        pushStops(childStops, bodyIndent)
      },
    })
    return
  }

  const childStops: string[] = []
  const childState: SubtreeEmitState = {
    ...state,
    createLines: linesOut,
    adoptLines: [],
    bindings: [],
    disposables: childStops,
    deferInitialSyncToEffect: false,
    templateRefSyncs: undefined,
    postMountLines: undefined,
  }
  const mountSpec = getDynamicMountSpec(el)
  if (mountSpec) {
    emitDynamicMountInSubtree({
      el,
      spec: mountSpec,
      parentVar,
      adoptExpr: null,
      locals,
      state: childState,
      indent,
      isTopRoot: false,
    })
  } else if (el.tag === 'template') {
    emitSubtreeNodes(el.children, parentVar, null, locals, childState, indent, inSvg)
  } else {
    emitFineGrainedElement(el, parentVar, null, locals, childState, indent, inSvg, false)
  }
  if (childState.needsKeyedForHelper) state.needsKeyedForHelper = true
  for (const b of childState.bindings) {
    mergeUnionDeps(depsOut, b.deps)
    if (b.cleanupCode) childStops.push(b.cleanupCode)
  }
  if (patchVar && hasFixedTopNodes(el)) {
    const patches = childState.bindings.map((b) => `() => { ${b.code} }`)
    linesOut.push(`${indent}${patchVar} = [${patches.join(', ')}]`)
  }
  pushStops(childStops, indent)
}
