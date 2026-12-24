import { parseForDirective } from '../../../compiler/render-helpers.js'
import { extractRootRefsFromExpr } from '../../../compiler/fallthrough/model.js'
import {
  NODE_TYPES,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../../sfc/parse.js'
import { buildForLocalVars } from '../dynamic-for.js'
import { emitSubtreeNodes, type SubtreeEmitState } from '../dynamic-if/subtree-emit.js'
import { mergeUnionDeps } from '../dynamic-if/subtree-text.js'
import {
  buildDynamicTemplateRefNullStmts,
  buildDynamicTemplateRefQuerySyncLines,
  collectMatchingDynamicTemplateRefs,
} from '../template-ref/index.js'
import { buildRowLoopBindings } from './codegen.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export function emitInlineKeyedFor(params: {
  forEl: TemplateElementNode
  forDir: TemplateDirectiveNode
  keyRawExpr: string
  hostExpr: string
  locals: ReadonlySet<string>
  state: SubtreeEmitState
  indent: string
  inSvg: boolean
  allowHydrate: boolean
  isCommentAnchor: boolean
}): void {
  const {
    forEl,
    forDir,
    keyRawExpr,
    hostExpr,
    locals,
    state,
    indent,
    inSvg,
    allowHydrate,
    isCommentAnchor,
  } = params

  const parsed = parseForDirective(forDir, state.ctx.filePath ?? '<template>')
  const strippedEl: TemplateElementNode = {
    ...forEl,
    props: forEl.props.filter((p) => !(p.type === NODE_TYPES.DIRECTIVE && p.name === 'for')),
  }

  state.needsKeyedForHelper = true
  const useSignal = state.ctx.analyzed.useSignalRuntime
  const useRowEffects = useSignal && state.deferInitialSyncToEffect !== false
  const effectFnName = state.ctx.analyzed.hygiene?.reactivityAliases.effect ?? 'effect'
  const scopeFnName = state.ctx.analyzed.hygiene?.reactivityAliases._createScope ?? '_createScope'
  const onDisposeFnName =
    state.ctx.analyzed.hygiene?.reactivityAliases._onScopeDispose ?? '_onScopeDispose'
  const rowOwnLocals = buildForLocalVars(
    EMPTY_SET,
    parsed.valuePattern,
    parsed.indexVar,
    parsed.keyVar,
  )
  const rowLocals = buildForLocalVars(locals, parsed.valuePattern, parsed.indexVar, parsed.keyVar)
  const innerRefs = extractRootRefsFromExpr(
    parsed.sourceExpr,
    state.ctx.analyzed,
    locals,
    state.ctx.enclosingForRootRefs,
  )

  const listDeps = new Set<string>()
  mergeUnionDeps(listDeps, state.collectDeps(parsed.sourceExpr, locals))
  mergeUnionDeps(listDeps, state.collectDeps(keyRawExpr, rowLocals))

  const kStateVar = state.allocator.allocateNumbered('__kState')
  const syncFnVar = state.allocator.allocateNumbered('__syncKeyed')
  const rowAlloc = state.allocator.fork(rowLocals)
  const srcVar = rowAlloc.allocate('__src')
  const entriesVar = rowAlloc.allocate('__entries')

  const topRoots: string[] = []
  const rowState: SubtreeEmitState = {
    ...state,
    ctx: {
      ...state.ctx,
      enclosingForRootRefs: innerRefs.length > 0 ? innerRefs : state.ctx.enclosingForRootRefs,
    },
    allocator: rowAlloc,
    createLines: [],
    adoptLines: [],
    sharedBuilders: undefined,
    bindings: [],
    disposables: [],
    canAdopt: allowHydrate,
    keyedRowSlices: [],
    usesKeyedRowFrag: false,
    deferInitialSyncToEffect: useRowEffects,
    templateRefSyncs: undefined,
    postMountLines: undefined,
  }

  emitSubtreeNodes(
    [strippedEl],
    '__roots',
    '__existing',
    rowLocals,
    rowState,
    indent + '    ',
    inSvg,
    topRoots,
  )
  for (const bd of rowState.bindings) mergeUnionDeps(listDeps, bd.deps)

  const { declLine, assignLine, resyncLine } = buildRowLoopBindings(
    parsed.valuePattern,
    parsed.indexVar,
    parsed.keyVar,
    rowOwnLocals,
  )
  const keyCode = state.rwExpr(keyRawExpr, rowLocals)
  const sourceCode = state.rwExpr(parsed.sourceExpr, locals)
  const dynamicNodes = Boolean(rowState.usesKeyedRowFrag)
  const nodesPropLine = dynamicNodes
    ? `get nodes() { return [${rowState.keyedRowSlices!.join(', ')}] }`
    : `nodes: [${topRoots.join(', ')}]`
  const rowSyncLines = rowState.bindings.map((b) => `${indent}      ${b.code}`)
  const rowCleanups = [
    ...rowState.bindings.map((b) => b.cleanupCode).filter((c): c is string => Boolean(c)),
    ...(rowState.disposables ?? []),
  ]
  const cleanupBody = rowCleanups.join('; ')
  const scopeVar = rowAlloc.allocate('__scope')

  const buildRowTail = (): string[] => {
    if (useRowEffects) {
      if (rowState.bindings.length === 0) {
        return [
          `${indent}    return { ${nodesPropLine}, update(__nv, __ni, __nk) { ${assignLine} }${cleanupBody ? `, stop() { ${cleanupBody} }` : ''} }`,
        ]
      }
      const initRunLines = cleanupBody
        ? [
            `${indent}    const ${scopeVar} = ${scopeFnName}()`,
            `${indent}    let __stop = ${scopeVar}.run(() => {`,
            `${indent}      ${onDisposeFnName}(() => { ${cleanupBody} })`,
            `${indent}      return ${effectFnName}(__sync)`,
            `${indent}    })`,
          ]
        : [
            `${indent}    const ${scopeVar} = ${scopeFnName}()`,
            `${indent}    let __stop = ${scopeVar}.run(() => ${effectFnName}(__sync))`,
          ]
      return [
        `${indent}    let __pv = __v, __pi = __i, __pk = __k`,
        `${indent}    const __sync = () => {\n${[...(resyncLine ? [`${indent}      ${resyncLine}`] : []), ...rowSyncLines].join('\n')}\n${indent}    }`,
        ...initRunLines,
        `${indent}    return {`,
        `${indent}      ${nodesPropLine},`,
        `${indent}      update(__nv, __ni, __nk) {`,
        `${indent}        if (Object(__nv) !== __nv && Object.is(__pv, __nv) && Object.is(__pi, __ni) && Object.is(__pk, __nk)) return`,
        `${indent}        __pv = __nv; __pi = __ni; __pk = __nk`,
        ...(resyncLine ? [] : [`${indent}        ${assignLine}`]),
        `${indent}        __stop?.(); __stop = ${scopeVar}.run(() => ${effectFnName}(__sync))`,
        `${indent}      },`,
        `${indent}      stop() { ${scopeVar}.stop() },`,
        `${indent}    }`,
      ]
    }
    if (rowState.bindings.length === 0) {
      return [
        `${indent}    return { ${nodesPropLine}, update(__nv, __ni, __nk) { ${assignLine} }${cleanupBody ? `, stop() { ${cleanupBody} }` : ''} }`,
      ]
    }
    return [
      `${indent}    const __sync = () => {\n${rowSyncLines.join('\n')}\n${indent}    }`,
      `${indent}    return { ${nodesPropLine}, update(__nv, __ni, __nk) { ${assignLine}; __sync() }${cleanupBody ? `, stop() { ${cleanupBody} }` : ''} }`,
    ]
  }

  const dynRefs = useSignal
    ? collectMatchingDynamicTemplateRefs([strippedEl], state.ctx.analyzed)
    : []
  const qRoot = state.ctx.queryRoot ?? 'document'
  const refSyncLines = buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, indent + '  ')
  const refNullSuffix =
    dynRefs.length > 0 ? `; ${buildDynamicTemplateRefNullStmts(dynRefs).join('; ')}` : ''

  const canHydrate = !dynamicNodes && allowHydrate && rowState.canAdopt && topRoots.length > 0
  const entriesExpr = `typeof ${srcVar} === 'number' ? Array.from({ length: ${srcVar} }, (_, i) => [i + 1, i, i]) : Array.isArray(${srcVar}) ? ${srcVar}.map((v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar}[Symbol.iterator] === 'function' ? Array.from(${srcVar}, (v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar} === 'object' ? Object.entries(${srcVar}).map(([k, v], i) => [v, k, i]) : []`
  const buildFactoryLines = (withHydrate: boolean): string[] => [
    `${indent}const ${kStateVar} = { map: new Map(), hydrated: false }`,
    `${indent}const __getKey_${kStateVar} = (__v, __i, __k) => { ${declLine}; return ${keyCode} }`,
    `${indent}const __create_${kStateVar} = (__v, __i, __k) => {`,
    `${indent}  ${declLine}`,
    ...(dynamicNodes ? [`${indent}  const __roots = document.createDocumentFragment()`] : []),
    ...rowState.createLines,
    ...buildRowTail(),
    `${indent}}`,
    ...(withHydrate
      ? [
          `${indent}const __hydrate_${kStateVar} = (__existing, __v, __i, __k) => {`,
          `${indent}  ${declLine}`,
          ...rowState.adoptLines,
          ...buildRowTail(),
          `${indent}}`,
        ]
      : []),
  ]

  if (state.sharedBuilders && locals.size === 0) {
    const runFnVar = state.allocator.allocateNumbered('__runKeyed')
    state.sharedBuilders.push((emitAdopt) => {
      const withHydrate = emitAdopt && canHydrate
      return [
        ...buildFactoryLines(withHydrate),
        `${indent}const ${runFnVar} = (${withHydrate ? '__host, __hyd = false' : '__host'}) => {`,
        `${indent}  if (!__host) return`,
        `${indent}  const ${srcVar} = ${sourceCode}`,
        `${indent}  const ${entriesVar} = ${entriesExpr}`,
        `${indent}  ${state.domHelpers.reconcileKeyed}(__host, ${kStateVar}, ${entriesVar}, __getKey_${kStateVar}, __create_${kStateVar}, ${withHydrate ? `__hyd ? __hydrate_${kStateVar} : null` : 'null'}, ${withHydrate ? `__hyd ? ${topRoots.length} : 0` : '0'}, false)`,
        ...refSyncLines,
        `${indent}}`,
      ]
    })
    const createDelegate = `${indent}const ${syncFnVar} = () => ${runFnVar}(${hostExpr})`
    const adoptDelegate = `${indent}const ${syncFnVar} = () => ${runFnVar}(${hostExpr}${canHydrate ? ', true' : ''})`
    state.createLines.push(createDelegate, ...(useRowEffects ? [] : [`${indent}${syncFnVar}()`]))
    if (allowHydrate) {
      state.adoptLines.push(adoptDelegate, ...(useRowEffects ? [] : [`${indent}${syncFnVar}()`]))
    }
  } else {
    const buildDefLines = (withHydrate: boolean): string[] => [
      ...buildFactoryLines(withHydrate),
      `${indent}const ${syncFnVar} = () => {`,
      `${indent}  if (!${hostExpr}) return`,
      `${indent}  const ${srcVar} = ${sourceCode}`,
      `${indent}  const ${entriesVar} = ${entriesExpr}`,
      `${indent}  ${state.domHelpers.reconcileKeyed}(${hostExpr}, ${kStateVar}, ${entriesVar}, __getKey_${kStateVar}, __create_${kStateVar}, ${withHydrate ? `__hydrate_${kStateVar}` : 'null'}, ${withHydrate ? topRoots.length : 0}, false)`,
      ...refSyncLines,
      `${indent}}`,
    ]
    const createDefLines = buildDefLines(false)
    const adoptDefLines = allowHydrate ? buildDefLines(canHydrate) : null
    state.createLines.push(...createDefLines, ...(useRowEffects ? [] : [`${indent}${syncFnVar}()`]))
    if (adoptDefLines) {
      state.adoptLines.push(...adoptDefLines, ...(useRowEffects ? [] : [`${indent}${syncFnVar}()`]))
    }
  }

  if (useRowEffects) {
    const removeDom = isCommentAnchor
      ? '; for (const __n of __r.nodes) __n.parentNode?.removeChild(__n)'
      : ''
    state.bindings.push({
      code: `${syncFnVar}()`,
      deps: listDeps,
      cleanupCode: `for (const __r of ${kStateVar}.map.values()) { __r.stop?.()${removeDom} }; ${kStateVar}.map.clear()${refNullSuffix}`,
    })
  } else {
    if (cleanupBody) {
      if (!state.disposables) state.disposables = []
      state.disposables.push(
        `for (const __r of ${kStateVar}.map.values()) __r.stop?.(); ${kStateVar}.map.clear()`,
      )
    }
    if (dynRefs.length > 0) {
      state.postMountLines?.push(...buildDynamicTemplateRefQuerySyncLines(dynRefs, qRoot, ''))
    }
    state.bindings.push({
      code: `${syncFnVar}()`,
      deps: listDeps,
      ...(dynRefs.length > 0
        ? { cleanupCode: buildDynamicTemplateRefNullStmts(dynRefs).join('; ') }
        : {}),
    })
  }
}
