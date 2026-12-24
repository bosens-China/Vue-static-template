import type { DynamicIfBlock } from '../../../compiler/context.js'
import { buildStaticSubstitutions } from '../../../compiler/render-helpers.js'
import { extractFreeIdentifiers } from '../../../utils/ast.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { buildComputedRefDeps } from '../../ref-deps.js'
import { rewriteTemplateExpr } from '../../signal-codegen.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import { emitSubtreeNodes, type FineGrainedBinding, type SubtreeEmitState } from './subtree-emit.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface GeneratedDynamicIfBundle {
  stateInitLines: string[]
  fnCode: string
  renderFnName: string
  conditionDeps: Set<string>
  innerPatchEntries: Array<{ line: string; deps: Set<string> }>
  usesEffect: boolean
  needsKeyedForHelper: boolean
  stopCode?: string
}

export function generateDynamicIfBundle(params: {
  block: DynamicIfBlock
  renderFnName: string
  hostElVar: string
  canSkipInitial: boolean
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  effectFnName: string
  refUpdateFnMap: ReadonlyMap<string, string>
  ctx: DynamicRenderCodegenContext
}): GeneratedDynamicIfBundle {
  const {
    block,
    renderFnName,
    hostElVar,
    canSkipInitial,
    allocator,
    domHelpers,
    effectFnName,
    refUpdateFnMap,
    ctx,
  } = params

  const useSignal = ctx.analyzed.useSignalRuntime
  const useAnchor = Boolean(ctx.needsAnchorHelper)
  const scopeFnName = ctx.analyzed.hygiene?.reactivityAliases._createScope ?? '_createScope'
  const onDisposeFnName =
    ctx.analyzed.hygiene?.reactivityAliases._onScopeDispose ?? '_onScopeDispose'
  const blockCtx: DynamicRenderCodegenContext = block.slottedScopes?.length
    ? { ...ctx, slottedScopes: block.slottedScopes }
    : ctx

  const refNames = new Set([...ctx.analyzed.refs.keys(), ...ctx.analyzed.reactivePropNames])
  const computedNames = new Set(ctx.analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(ctx.analyzed)

  const collectRawDeps = (raw: string, locals: ReadonlySet<string>): Set<string> => {
    const out = new Set<string>()
    for (const id of extractFreeIdentifiers(raw)) {
      if (locals.has(id)) continue
      if (refNames.has(id)) out.add(id)
      else if (computedNames.has(id)) {
        for (const r of computedRefDeps.get(id) ?? []) out.add(r)
      }
    }
    return out
  }

  const idxVar = allocator.allocateNumbered('__ifIdx')
  const ctxVar = allocator.allocateNumbered('__ifCtx')
  const stopVar = !useSignal ? allocator.allocateNumbered('__ifStop') : ''
  const mountFnName = allocator.allocateNumbered('mountIf')
  const hasPrerenderIdx = block.prerendered && canSkipInitial
  const initialIdx = hasPrerenderIdx
    ? (block.prerenderedBranchIndex ?? -1)
    : (block.adoptableBranchIndex ?? -1)
  const stateInitLines = [`let ${idxVar} = ${initialIdx}`, `let ${ctxVar} = null`]
  let hasErasedDisposables = false

  const conditionDeps = new Set<string>()
  const condTerms: string[] = []
  const branchMountBlocks: string[] = []
  const allInnerBindingsByBranch: FineGrainedBinding[][] = []
  let usesEffect = false
  let needsKeyedForHelper = false
  let anyBranchAdopts = false

  const mountHostExpr = (arg: string): string =>
    useAnchor
      ? `${domHelpers.replaceAnchor}(${hostElVar}, ${arg})`
      : `${hostElVar}.replaceChildren(${arg})`

  block.branches.forEach((branch, bIdx) => {
    const staticSubs = buildStaticSubstitutions(
      branch.staticScope,
      blockCtx.reactiveVarNames,
      blockCtx.excludedStaticNames,
    )
    if (branch.condition !== null) {
      for (const d of collectRawDeps(branch.condition, EMPTY_SET)) conditionDeps.add(d)
      const condCode = rewriteTemplateExpr(branch.condition, blockCtx.analyzed, staticSubs)
      condTerms.push(`(${condCode}) ? ${bIdx}`)
    } else {
      condTerms.push(`${bIdx}`)
    }

    const branchAlloc = allocator.fork()
    const fragVar = branchAlloc.allocate('frag')
    const existingVar = branchAlloc.allocate('__existing')
    const branchMayAdopt = bIdx === initialIdx
    const topRoots: string[] = []
    const subState: SubtreeEmitState = {
      ctx: blockCtx,
      staticSubs,
      allocator: branchAlloc,
      domHelpers,
      collectDeps: collectRawDeps,
      rwExpr: (raw, locals, isEvt = false) =>
        rewriteTemplateExpr(raw, blockCtx.analyzed, staticSubs, locals, isEvt),
      refUpdateFnMap,
      createLines: [],
      adoptLines: [],
      sharedBuilders: [],
      bindings: [],
      disposables: [],
      canAdopt: branchMayAdopt,
      deferInitialSyncToEffect: useSignal,
      templateRefSyncs: useSignal ? [] : undefined,
      postMountLines: useSignal ? [] : undefined,
    }

    emitSubtreeNodes(
      branch.nodes,
      fragVar,
      branchMayAdopt ? existingVar : null,
      EMPTY_SET,
      subState,
      '      ',
      Boolean(block.inSvg),
      topRoots,
    )
    allInnerBindingsByBranch.push(subState.bindings)
    if (subState.needsKeyedForHelper) needsKeyedForHelper = true
    const emitAdopt = branchMayAdopt && subState.canAdopt && topRoots.length > 0
    if (emitAdopt) anyBranchAdopts = true

    const needsMountHelper = subState.createLines.some((l) => l.includes('__mountHost('))
    const scopeVar = branchAlloc.allocate('__scope')
    const bLines: string[] = [`  if (__b === ${bIdx}) {`]
    if (needsMountHelper) {
      bLines.push(`    const __mountHost = (__f) => { ${mountHostExpr('__f')} }`)
    }
    for (const buildShared of subState.sharedBuilders ?? []) {
      for (const line of buildShared(emitAdopt)) {
        bLines.push(line.startsWith('      ') ? line.slice(2) : line)
      }
    }

    const buildReturnTail = (indent: string): string[] => {
      const disposables = subState.disposables ?? []
      if (useSignal) {
        const refSyncs = subState.templateRefSyncs ?? []
        const postMount = subState.postMountLines ?? []
        if (
          subState.bindings.length === 0 &&
          refSyncs.length === 0 &&
          postMount.length === 0 &&
          disposables.length === 0
        ) {
          return [`${indent}return {}`]
        }
        const tail: string[] = []
        for (const { refVarName, elVarName } of refSyncs) {
          tail.push(`${indent}${refVarName}.value = ${elVarName}`)
        }
        for (const line of postMount) tail.push(`${indent}${line}`)
        if (subState.bindings.length === 0 && refSyncs.length === 0 && disposables.length === 0) {
          tail.push(`${indent}return {}`)
          return tail
        }
        if (subState.bindings.length > 0) usesEffect = true
        const scopeLines = [
          ...tail,
          `${indent}const ${scopeVar} = ${scopeFnName}()`,
          `${indent}${scopeVar}.run(() => {`,
        ]
        for (const bd of subState.bindings) {
          scopeLines.push(`${indent}  ${effectFnName}(() => { ${bd.code} })`)
          if (bd.cleanupCode) {
            scopeLines.push(`${indent}  ${onDisposeFnName}(() => { ${bd.cleanupCode} })`)
          }
        }
        for (const disp of disposables) {
          scopeLines.push(`${indent}  ${onDisposeFnName}(() => { ${disp} })`)
        }
        for (const { refVarName, elVarName } of refSyncs) {
          scopeLines.push(
            `${indent}  ${onDisposeFnName}(() => { if (${refVarName}.value === ${elVarName}) ${refVarName}.value = null })`,
          )
        }
        scopeLines.push(`${indent}})`, `${indent}return ${scopeVar}`)
        return scopeLines
      }
      const stopAssign: string[] = []
      if (disposables.length > 0) {
        hasErasedDisposables = true
        stopAssign.push(`${indent}${stopVar} = () => { ${disposables.join('; ')} }`)
      }
      if (subState.bindings.length === 0) return [...stopAssign, `${indent}return []`]
      const patchFns = subState.bindings.map((bd) => `() => { ${bd.code} }`).join(', ')
      return [...stopAssign, `${indent}return [${patchFns}]`]
    }

    if (emitAdopt) {
      const readExisting = useAnchor
        ? `${hostElVar}.tagName === 'TEMPLATE' ? (() => { const __a = []; let __c = ${hostElVar}.nextSibling, __r = Number(${hostElVar}.getAttribute?.('data-vn') || 0); while (__r > 0 && __c) { if (__c.nodeType === 1) { __a.push(__c); __r-- } __c = __c.nextSibling } return __a })() : Array.from(${hostElVar}.children ?? [])`
        : `Array.from(${hostElVar}.children ?? [])`
      bLines.push(
        `    const ${existingVar} = __adopt ? (${readExisting}) : []`,
        `    if (__adopt && ${existingVar}.length === ${topRoots.length}) {`,
      )
      if (useAnchor) {
        bLines.push(
          `      if (${hostElVar}.tagName === 'TEMPLATE') ${hostElVar}.__vn = ${existingVar}`,
        )
      }
      bLines.push(...subState.adoptLines, ...buildReturnTail('      '), `    }`)
    }

    bLines.push(
      `    const ${fragVar} = document.createDocumentFragment()`,
      ...subState.createLines.map((l) => (l.startsWith('      ') ? l.slice(2) : l)),
      `    ${mountHostExpr(fragVar)}`,
      ...buildReturnTail('    '),
      `  }`,
    )
    branchMountBlocks.push(bLines.join('\n'))
  })

  const hasElse = block.branches.some((b) => b.condition === null)
  const nextExpr = hasElse ? condTerms.join(' : ') : [...condTerms, '-1'].join(' : ')
  const skipParam = useSignal && canSkipInitial && initialIdx >= 0 ? '__skipDom = false' : ''
  const mountSig = anyBranchAdopts ? '__b, __adopt' : '__b'

  const fnParts: string[] = [
    `function ${mountFnName}(${mountSig}) {\n${branchMountBlocks.join('\n')}\n  return null\n}`,
  ]

  const renderLines: string[] = [
    `function ${renderFnName}(${skipParam}) {`,
    `  if (!${hostElVar}) return`,
    `  const __next = ${nextExpr}`,
  ]
  if (initialIdx < 0) {
    renderLines.push(`  if (__next === ${idxVar}) return`)
  } else {
    renderLines.push(`  if (__next === ${idxVar}) {`, `    if (!${ctxVar} && __next >= 0) {`)
    if (skipParam) {
      renderLines.push(
        `      if (__skipDom) { ${ctxVar} = ${mountFnName}(__next${anyBranchAdopts ? ', true' : ''}); return }`,
      )
    }
    const hasKidsExpr = useAnchor
      ? `${hostElVar}.tagName === 'TEMPLATE' ? Boolean(${hostElVar}.__vn?.length || Number(${hostElVar}.getAttribute?.('data-vn') || 0) > 0) : (${hostElVar}.children?.length ?? 0) > 0`
      : `(${hostElVar}.children?.length ?? 0) > 0`
    renderLines.push(
      `      ${ctxVar} = ${mountFnName}(__next${anyBranchAdopts ? `, ${hasKidsExpr}` : ''})`,
      `    }`,
      `    return`,
      `  }`,
    )
  }
  if (hasErasedDisposables) stateInitLines.push(`let ${stopVar} = null`)
  if (useSignal) {
    renderLines.push(`  ${ctxVar}?.stop?.()`)
  } else if (hasErasedDisposables) {
    renderLines.push(`  ${stopVar}?.(); ${stopVar} = null`)
  }
  renderLines.push(
    `  ${idxVar} = __next`,
    `  if (__next < 0) {`,
    `    ${ctxVar} = null`,
    `    ${mountHostExpr('document.createDocumentFragment()')}`,
    `    return`,
    `  }`,
    `  ${ctxVar} = ${mountFnName}(__next${anyBranchAdopts ? ', false' : ''})`,
    `}`,
  )
  fnParts.push(renderLines.join('\n'))

  const innerPatchEntries: Array<{ line: string; deps: Set<string> }> = []
  if (!useSignal && allInnerBindingsByBranch.some((list) => list.some((b) => b.deps.size > 0))) {
    const patchFnName = allocator.allocateNumbered('patchIf')
    fnParts.push(
      [
        `function ${patchFnName}(__b, __i) {`,
        `  if (!${hostElVar} || ${idxVar} !== __b) return`,
        `  if (!${ctxVar}) ${ctxVar} = ${mountFnName}(__b${anyBranchAdopts ? ', true' : ''})`,
        `  ${ctxVar}?.[__i]?.()`,
        `}`,
      ].join('\n'),
    )
    allInnerBindingsByBranch.forEach((list, bIdx) => {
      list.forEach((bd, pIdx) => {
        if (bd.deps.size > 0) {
          innerPatchEntries.push({
            line: `${patchFnName}(${bIdx}, ${pIdx})`,
            deps: bd.deps,
          })
        }
      })
    })
  }

  const stopCode = useSignal
    ? `${ctxVar}?.stop?.()`
    : hasErasedDisposables
      ? `${stopVar}?.(); ${stopVar} = null`
      : undefined

  return {
    stateInitLines,
    fnCode: fnParts.join('\n\n'),
    renderFnName,
    conditionDeps,
    innerPatchEntries,
    usesEffect,
    needsKeyedForHelper,
    ...(stopCode ? { stopCode } : {}),
  }
}
