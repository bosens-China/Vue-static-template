import type { DynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import type { TemplateElementNode } from '../../../sfc/parse.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import { emitFineGrainedAttrsAndDirectives } from '../dynamic-if/subtree-attrs.js'
import type { SubtreeEmitState } from '../dynamic-if/subtree-emit.js'
import { MOUNT_OWNER_SLOT } from '../dom-templates.js'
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

  const rootAttrs = Object.keys(spec.rootAttrs).length
    ? `, null, ${JSON.stringify(spec.rootAttrs)}`
    : ''
  state.createLines.push(
    `${indent}const ${cVar} = ${mountFn}(${propsArgExpr}${rootAttrs})`,
    `${indent}const ${elVar} = ${cVar}.nodes[0]`,
  )
  if (adoptExpr) {
    state.adoptLines.push(
      `${indent}const ${cVar} = ${mountFn}(${propsArgExpr}, ${adoptExpr})`,
      `${indent}const ${elVar} = ${cVar}.nodes[0]`,
    )
  }

  const isolated = isIsolatedInlinedElement(el)
  // `el` only carries control directives; scoped selectors must see the attributes it was written with.
  const styledEl: TemplateElementNode = { ...el, props: spec.initialAttrs }
  if (
    !isolated &&
    state.ctx.scopeAttr &&
    shouldScopeTemplateElement(styledEl, state.ctx.scopeMatcher)
  ) {
    state.createLines.push(
      `${indent}${elVar}.setAttribute(${JSON.stringify(state.ctx.scopeAttr)}, '')`,
    )
  }
  if (!isolated && isTopRoot) {
    for (const s of state.ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(styledEl, s.matcher)) {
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
      true,
      spec.sharesRootAttrs ? MOUNT_OWNER_SLOT : undefined,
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
      const groups = state.keyedRowSlices ? [reactiveUpdates] : reactiveUpdates.map((u) => [u])
      for (const group of groups) {
        const initFlag = state.allocator.allocateNumbered('__mi')
        state.createLines.push(`${indent}let ${initFlag} = true`)
        if (adoptExpr) state.adoptLines.push(`${indent}let ${initFlag} = true`)
        const deps = new Set<string>()
        const patch = group.map(({ key, expr, deps: ids }) => {
          for (const id of ids) deps.add(id)
          const value = state.ctx.traverseProp?.(expr) ?? expr
          return `${formatPropKeyExpr(key)}: ${value}`
        })
        const next = state.allocator.allocateNumbered('__patch')
        state.bindings.push({
          code: `{ const ${next} = { ${patch.join(', ')} }; if (${initFlag}) { ${initFlag} = false } else { ${cVar}.update(${next}) } }`,
          deps,
        })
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
