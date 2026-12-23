import type { DynamicForBlock } from '../../../compiler/context.js'
import type { DynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import type { TemplateElementNode } from '../../../sfc/parse.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { emitFineGrainedAttrsAndDirectives } from '../dynamic-if/subtree-attrs.js'
import type { SubtreeEmitState } from '../dynamic-if/subtree-emit.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import { emitDynamicElementPropsAndDirectives } from '../listeners.js'
import { formatPropKeyExpr } from '../props/index.js'
import { formatDynamicMountPropsObj } from './props-obj.js'

export function emitDynamicMountInSubtree(params: {
  el: TemplateElementNode
  spec: DynamicMountSpec
  parentVar: string
  adoptExpr: string | null
  locals: ReadonlySet<string>
  state: SubtreeEmitState
  indent: string
  isTopRoot: boolean
}): string {
  const { el, spec, parentVar, adoptExpr, locals, state, indent, isTopRoot } = params
  const cVar = state.allocator.allocateNumbered('__c')
  const elVar = state.allocator.allocateNumbered('el')
  const mountFn = state.ctx.importedMountAlias?.get(spec.componentKebab) ?? spec.mountExportName

  const { propsArgExpr, reactiveUpdates } = formatDynamicMountPropsObj({
    spec,
    locals,
    ctx: state.ctx,
    staticSubs: state.staticSubs,
    allocator: state.allocator,
    rwExpr: state.rwExpr,
    collectDeps: state.collectDeps,
  })

  state.createLines.push(
    `${indent}const ${cVar} = ${mountFn}(${propsArgExpr})`,
    `${indent}const ${elVar} = ${cVar}.nodes[0]`,
  )
  if (adoptExpr) {
    state.adoptLines.push(
      `${indent}const ${cVar} = ${mountFn}(${propsArgExpr}, ${adoptExpr})`,
      `${indent}const ${elVar} = ${cVar}.nodes[0]`,
    )
  }

  const isolated = isIsolatedInlinedElement(el)
  if (!isolated && state.ctx.scopeAttr && shouldScopeTemplateElement(el, state.ctx.scopeMatcher)) {
    state.createLines.push(
      `${indent}${elVar}.setAttribute(${JSON.stringify(state.ctx.scopeAttr)}, '')`,
    )
  }
  if (!isolated && isTopRoot) {
    for (const s of state.ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(el, s.matcher)) {
        state.createLines.push(`${indent}${elVar}.setAttribute(${JSON.stringify(s.attr)}, '')`)
      }
    }
  }

  if (spec.fallthroughProps.length > 0) {
    const ftEl: TemplateElementNode = { ...el, props: spec.fallthroughProps }
    const { modelSyncLines, listenerLines } = emitFineGrainedAttrsAndDirectives(
      ftEl,
      el.tag.toLowerCase(),
      elVar,
      locals,
      state,
      indent,
    )
    state.createLines.push(...modelSyncLines, ...listenerLines)
    state.adoptLines.push(...listenerLines)
  }

  if (!isTopRoot || parentVar !== '__roots') {
    state.createLines.push(`${indent}${parentVar}.appendChild(${elVar})`)
  }

  if (!state.disposables) state.disposables = []
  state.disposables.push(`${cVar}.stop()`)

  if (reactiveUpdates.length > 0) {
    if (state.ctx.analyzed.useSignalRuntime) {
      if (state.keyedRowSlices) {
        const initFlag = state.allocator.allocateNumbered('__mi')
        state.createLines.push(`${indent}let ${initFlag} = true`)
        if (adoptExpr) state.adoptLines.push(`${indent}let ${initFlag} = true`)
        const reads = reactiveUpdates.map((u, idx) => `const __p${idx} = ${u.expr}`)
        const patch = reactiveUpdates
          .map((u, idx) => `${formatPropKeyExpr(u.key)}: __p${idx}`)
          .join(', ')
        const deps = new Set<string>()
        for (const u of reactiveUpdates) for (const d of u.deps) deps.add(d)
        state.bindings.push({
          code: `{ ${reads.join('; ')}; if (${initFlag}) { ${initFlag} = false } else { ${cVar}.update({ ${patch} }) } }`,
          deps,
        })
      } else {
        for (const u of reactiveUpdates) {
          const initFlag = state.allocator.allocateNumbered('__mi')
          state.createLines.push(`${indent}let ${initFlag} = true`)
          if (adoptExpr) state.adoptLines.push(`${indent}let ${initFlag} = true`)
          state.bindings.push({
            code: `{ const __pv = ${u.expr}; if (${initFlag}) { ${initFlag} = false } else { ${cVar}.update({ ${formatPropKeyExpr(u.key)}: __pv }) } }`,
            deps: u.deps,
          })
        }
      }
    } else if (state.keyedRowSlices) {
      const patch = reactiveUpdates.map((u) => `${formatPropKeyExpr(u.key)}: ${u.expr}`).join(', ')
      const deps = new Set<string>()
      for (const u of reactiveUpdates) for (const d of u.deps) deps.add(d)
      state.bindings.push({
        code: `${cVar}.update({ ${patch} })`,
        deps,
      })
    } else {
      for (const u of reactiveUpdates) {
        state.bindings.push({
          code: `${cVar}.update({ ${formatPropKeyExpr(u.key)}: ${u.expr} })`,
          deps: u.deps,
        })
      }
    }
  }

  return elVar
}

export function emitDynamicMountInUnkeyed(params: {
  el: TemplateElementNode
  spec: DynamicMountSpec
  parentVar: string
  adoptExpr: string | null
  stopsExpr: string | null
  staticSubs: ReadonlyMap<string, unknown>
  localVars: ReadonlySet<string>
  ctx: DynamicRenderCodegenContext
  alloc: IdentifierAllocator
  domHelpers: DomHelperNames
  lines: string[]
  indent: string
  rwExpr: (raw: string, locals?: ReadonlySet<string>, isEvent?: boolean | 'callback') => string
}): void {
  const { el, spec, parentVar, adoptExpr, stopsExpr, staticSubs, localVars, ctx } = params
  const { alloc, domHelpers, lines, indent, rwExpr } = params
  const cVar = alloc.allocateNumbered('__c')
  const elVar = alloc.allocateNumbered('el')
  const mountFn = ctx.importedMountAlias?.get(spec.componentKebab) ?? spec.mountExportName
  const { propsArgExpr } = formatDynamicMountPropsObj({
    spec,
    locals: localVars,
    ctx,
    staticSubs,
    allocator: alloc,
    rwExpr: (raw, lcs, isEvt) => rwExpr(raw, lcs, isEvt),
  })
  const callArgs = adoptExpr ? `${propsArgExpr}, ${adoptExpr}` : propsArgExpr
  lines.push(
    `${indent}const ${cVar} = ${mountFn}(${callArgs})`,
    `${indent}const ${elVar} = ${cVar}.nodes[0]`,
  )
  if (stopsExpr) lines.push(`${indent}${stopsExpr}.push(${cVar}.stop)`)

  if (!adoptExpr) {
    const isolated = isIsolatedInlinedElement(el)
    if (!isolated && ctx.scopeAttr && shouldScopeTemplateElement(el, ctx.scopeMatcher)) {
      lines.push(`${indent}${elVar}.setAttribute(${JSON.stringify(ctx.scopeAttr)}, '')`)
    }
    if (!isolated) {
      for (const s of ctx.slottedScopes ?? []) {
        if (shouldScopeTemplateElement(el, s.matcher)) {
          lines.push(`${indent}${elVar}.setAttribute(${JSON.stringify(s.attr)}, '')`)
        }
      }
    }
  }

  if (spec.fallthroughProps.length > 0) {
    const ftEl: TemplateElementNode = { ...el, props: spec.fallthroughProps }
    const { deferredModelSyncLines, deferredModelListenerLines } =
      emitDynamicElementPropsAndDirectives({
        el: ftEl,
        tagLower: el.tag.toLowerCase(),
        varName: elVar,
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
        rwExpr: (raw, lcs = localVars, isEvt = false) => rwExpr(raw, lcs, isEvt),
        skipStaticAttrs: Boolean(adoptExpr),
      })
    lines.push(...deferredModelSyncLines, ...deferredModelListenerLines)
  }

  if (!adoptExpr) lines.push(`${indent}${parentVar}.appendChild(${elVar})`)
}

export function emitUnkeyedDirectMountAdoptBlock(params: {
  block: DynamicForBlock
  spec: DynamicMountSpec
  hostElVar: string
  stateVar: string
  entriesVar: string
  patternHead: string
  useAnchor: boolean
  staticSubs: ReadonlyMap<string, unknown>
  localVars: ReadonlySet<string>
  ctx: DynamicRenderCodegenContext
  alloc: IdentifierAllocator
  domHelpers: DomHelperNames
  rwExpr: (raw: string, locals?: ReadonlySet<string>, isEvent?: boolean | 'callback') => string
}): string[] {
  const { block, spec, hostElVar, stateVar, entriesVar, patternHead, useAnchor } = params
  const { staticSubs, localVars, ctx, alloc, domHelpers, rwExpr } = params
  const readExisting = useAnchor
    ? `${hostElVar}.tagName === 'TEMPLATE' ? (() => { const __a = []; let __c = ${hostElVar}.nextSibling, __r = Number(${hostElVar}.getAttribute?.('data-vn') || 0); while (__r > 0 && __c) { if (__c.nodeType === 1) { __a.push(__c); __r-- } __c = __c.nextSibling } return __a })() : Array.from(${hostElVar}.children ?? [])`
    : `Array.from(${hostElVar}.children ?? [])`
  const bodyLines: string[] = []
  emitDynamicMountInUnkeyed({
    el: block.templateNode,
    spec,
    parentVar: '',
    adoptExpr: '__existing[__idx]',
    stopsExpr: `${stateVar}.stops`,
    staticSubs,
    localVars,
    ctx,
    alloc: alloc.fork(localVars),
    domHelpers,
    lines: bodyLines,
    indent: '        ',
    rwExpr,
  })
  return [
    `  if (!${stateVar}.hydrated) {`,
    `    ${stateVar}.hydrated = true`,
    `    const __existing = ${readExisting}`,
    `    if (__existing.length > 0 && __existing.length === ${entriesVar}.length) {`,
    ...(useAnchor
      ? [`      if (${hostElVar}.tagName === 'TEMPLATE') ${hostElVar}.__vn = __existing`]
      : []),
    `      for (let __idx = 0; __idx < ${entriesVar}.length; __idx++) {`,
    `        const ${patternHead} = ${entriesVar}[__idx]`,
    ...bodyLines,
    `      }`,
    `      return`,
    `    }`,
    `  }`,
  ]
}
