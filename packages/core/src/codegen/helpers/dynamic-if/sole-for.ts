import type { TemplateElementNode } from '../../../sfc/parse.js'
import {
  buildDynamicTemplateRefNullStmts,
  buildDynamicTemplateRefQuerySyncLines,
  collectMatchingDynamicTemplateRefs,
} from '../template-ref/index.js'
import type { SubtreeEmitState } from './subtree-emit.js'
import { emitPlainImperativeElementOrFor } from './subtree-text.js'

export function emitSoleChildUnkeyedFor(params: {
  childForEl: TemplateElementNode
  hostVar: string
  locals: ReadonlySet<string>
  state: SubtreeEmitState
  indent: string
  inSvg: boolean
}): void {
  const { childForEl, hostVar, locals, state, indent, inSvg } = params
  const rangeDeps = new Set<string>()
  const fragVar = state.allocator.allocateNumbered('__f')
  const syncForFn = state.allocator.allocateNumbered('__syncFor')
  const stopsVar = state.allocator.allocateNumbered('__fStops')
  let hasStops = false
  const bodyOut: string[] = []
  emitPlainImperativeElementOrFor(
    childForEl,
    fragVar,
    locals,
    state,
    bodyOut,
    indent + '  ',
    inSvg,
    rangeDeps,
    stopsVar,
    () => {
      hasStops = true
    },
  )
  const stopClear = hasStops ? `for (const __s of ${stopsVar}) __s(); ${stopsVar} = []` : ''
  const dynRefs = collectMatchingDynamicTemplateRefs([childForEl], state.ctx.analyzed)
  const qRoot = state.ctx.queryRoot ?? 'document'
  const refSyncLines = buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, indent + '  ')
  const refNull = dynRefs.length > 0 ? buildDynamicTemplateRefNullStmts(dynRefs).join('; ') : ''
  const cleanup = [stopClear, refNull].filter(Boolean).join('; ')
  if (state.sharedBuilders && locals.size === 0) {
    const runForFn = state.allocator.allocateNumbered('__runFor')
    state.sharedBuilders.push(() => [
      ...(hasStops ? [`${indent}let ${stopsVar} = []`] : []),
      `${indent}const ${runForFn} = (__host) => {`,
      `${indent}  if (!__host) return`,
      ...(hasStops ? [`${indent}  ${stopClear}`] : []),
      `${indent}  const ${fragVar} = document.createDocumentFragment()`,
      ...bodyOut,
      `${indent}  __host.replaceChildren(${fragVar})`,
      ...refSyncLines,
      `${indent}}`,
    ])
    const delegate = `${indent}const ${syncForFn} = () => ${runForFn}(${hostVar})`
    state.createLines.push(delegate, `${indent}${syncForFn}()`)
    if (state.canAdopt) state.adoptLines.push(delegate)
  } else {
    const defLines = [
      ...(hasStops ? [`${indent}let ${stopsVar} = []`] : []),
      `${indent}const ${syncForFn} = () => {`,
      `${indent}  if (!${hostVar}) return`,
      ...(hasStops ? [`${indent}  ${stopClear}`] : []),
      `${indent}  const ${fragVar} = document.createDocumentFragment()`,
      ...bodyOut,
      `${indent}  ${hostVar}.replaceChildren(${fragVar})`,
      ...refSyncLines,
      `${indent}}`,
    ]
    state.createLines.push(...defLines, `${indent}${syncForFn}()`)
    if (state.canAdopt) state.adoptLines.push(...defLines)
  }
  if (hasStops) {
    if (!state.disposables) state.disposables = []
    state.disposables.push(stopClear)
  }
  if (dynRefs.length > 0) {
    state.postMountLines?.push(...buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, ''))
  }
  state.bindings.push({
    code: `${syncForFn}()`,
    deps: rangeDeps,
    ...(cleanup ? { cleanupCode: cleanup } : {}),
  })
}
