import type { DynamicForBlock, DynamicIfBlock } from '../compiler/context.js'
import type { DynamicMountSpec } from '../compiler/dynamic-mount/types.js'
import type { SlottedScopeEntry } from '../compiler/variants/binding-types.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import { emitForLoopHeader } from './helpers/dynamic-for.js'
import { generateDynamicIfBundle } from './helpers/dynamic-if/codegen.js'
import { IdentifierAllocator, type DomHelperNames } from './helpers/hygiene/index.js'
import { generateKeyedForBundle, resolveRowKeyExpr } from './helpers/keyed-for/codegen.js'
import { generateUnkeyedForFunction } from './helpers/keyed-for/unkeyed-for.js'
import { buildComputedRefDeps, collectForBlockRefDeps } from './ref-deps.js'

export { emitForLoopHeader }

const DEFAULT_DOM_HELPERS: DomHelperNames = {
  toClass: '__toClass',
  toStyle: '__toStyle',
  bindAttrs: '__bindAttrs',
  mergeAttr: '__mergeAttr',
  replaceAnchor: '__replaceAnchor',
  reconcileKeyed: '__reconcileKeyed',
  safeMount: 'safeMount',
  hydrateOnVisible: 'hydrateOnVisible',
  hydrateOnIdle: 'hydrateOnIdle',
  hydrateOnInteraction: 'hydrateOnInteraction',
  hydrateOnMediaQuery: 'hydrateOnMediaQuery',
}

export interface DynamicRenderCodegenContext {
  analyzed: AnalyzedScript
  computedNames: ReadonlySet<string>
  templateRefNames: ReadonlySet<string>
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  reactiveVarNames: ReadonlySet<string>
  excludedStaticNames: ReadonlySet<string>
  filePath?: string
  queryRoot?: string
  needsAnchorHelper?: boolean
  enclosingForRootRefs?: readonly string[]
  slottedScopes?: readonly SlottedScopeEntry[]
  refUpdateFnMap?: ReadonlyMap<string, string>
  mutatedRefs?: Set<string>
  importedMountAlias?: ReadonlyMap<string, string>
  traverseProp?: (expr: string) => string
  rootPrefixExpr?: string
  localeExpr?: string
  dynamicMountLiftedMap?: ReadonlyMap<
    DynamicMountSpec,
    ReadonlyArray<{ key: string; expr: string }>
  >
}

export interface DynamicRenderPlan {
  stateInitLines: string[]
  dynamicFnLines: string[]
  hoistedHelpers: string[]
  stopLines: string[]
  ifEntries: Array<{ line: string; deps: Set<string>; skipInitial: boolean }>
  forEntries: Array<{ line: string; deps: Set<string>; skipInitial: boolean }>
  mutatedRefs: Set<string>
  needsKeyedForHelper: boolean
  usesEffect: boolean
}

function collectConditionExprDeps(
  rawExpr: string,
  refNames: ReadonlySet<string>,
  computedNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const out = new Set<string>()
  for (const id of extractFreeIdentifiers(rawExpr)) {
    if (refNames.has(id)) out.add(id)
    else if (computedNames.has(id)) {
      for (const r of computedRefDeps.get(id) ?? []) out.add(r)
    }
  }
  return out
}

export function buildDynamicRenderPlan(params: {
  dynamicIfBlocks: readonly DynamicIfBlock[]
  dynamicForBlocks: readonly DynamicForBlock[]
  ctx: DynamicRenderCodegenContext
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  effectFnName: string
  resolveElVar: (name: string) => string
  refUpdateFnMap: ReadonlyMap<string, string>
  canSkipPrerenderForDeps: (prerendered: boolean | undefined, deps: ReadonlySet<string>) => boolean
}): DynamicRenderPlan {
  const {
    dynamicIfBlocks,
    dynamicForBlocks,
    ctx,
    allocator,
    domHelpers,
    effectFnName,
    resolveElVar,
    refUpdateFnMap,
    canSkipPrerenderForDeps,
  } = params

  const refNames = new Set([
    ...ctx.analyzed.refs.keys(),
    ...ctx.analyzed.models.keys(),
    ...ctx.analyzed.reactivePropNames,
  ])
  const computedNames = new Set(ctx.analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(ctx.analyzed)

  const stateInitLines: string[] = []
  const dynamicFnLines: string[] = []
  const hoistedHelpers: string[] = []
  const stopLines: string[] = []
  const templateCache = new Map<string, string>()
  const ifEntries: Array<{ line: string; deps: Set<string>; skipInitial: boolean }> = []
  const forEntries: Array<{ line: string; deps: Set<string>; skipInitial: boolean }> = []
  const mutatedRefs = new Set<string>()
  const ctxWithUpdates: DynamicRenderCodegenContext = { ...ctx, refUpdateFnMap, mutatedRefs }
  let needsKeyedForHelper = false
  let usesEffect = false

  for (const block of dynamicIfBlocks) {
    const renderFnName = allocator.allocateNumbered('renderIf')
    const hostElVar = resolveElVar(block.varName)
    const condPreviewDeps = new Set<string>()
    for (const br of block.branches) {
      if (!br.condition) continue
      for (const d of collectConditionExprDeps(
        br.condition,
        refNames,
        computedNames,
        computedRefDeps,
      )) {
        condPreviewDeps.add(d)
      }
    }
    const canSkip = canSkipPrerenderForDeps(block.prerendered, condPreviewDeps)
    const bundle = generateDynamicIfBundle({
      block,
      renderFnName,
      hostElVar,
      canSkipInitial: canSkip,
      allocator,
      domHelpers,
      effectFnName,
      refUpdateFnMap,
      ctx: ctxWithUpdates,
    })
    stateInitLines.push(...bundle.stateInitLines)
    dynamicFnLines.push(bundle.fnCode)
    if (bundle.stopCode) stopLines.push(bundle.stopCode)
    if (bundle.usesEffect) usesEffect = true
    if (bundle.needsKeyedForHelper) needsKeyedForHelper = true
    ifEntries.push({
      line: `${bundle.renderFnName}()`,
      deps: bundle.conditionDeps,
      skipInitial: canSkip,
    })
    for (const patch of bundle.innerPatchEntries) {
      ifEntries.push({
        line: patch.line,
        deps: patch.deps,
        skipInitial: canSkipPrerenderForDeps(true, patch.deps),
      })
    }
  }

  for (const block of dynamicForBlocks) {
    const renderFnName = allocator.allocateNumbered('renderList')
    const hostElVar = resolveElVar(block.varName)
    const deps = collectForBlockRefDeps(block, refNames, computedNames, computedRefDeps)
    const canSkip = canSkipPrerenderForDeps(block.prerendered, deps)
    const keyRawExpr = resolveRowKeyExpr(block.templateNode)

    if (keyRawExpr !== null) {
      needsKeyedForHelper = true
      const keyed = generateKeyedForBundle({
        block,
        keyRawExpr,
        fnName: renderFnName,
        hostElVar,
        canSkipInitial: canSkip,
        allocator,
        domHelpers,
        effectFnName,
        refUpdateFnMap,
        ctx: ctxWithUpdates,
        hoistedHelpers,
        templateCache,
      })
      stateInitLines.push(...keyed.stateInitLines)
      dynamicFnLines.push(keyed.fnCode)
      stopLines.push(keyed.stopCode)
      if (keyed.usesEffect) usesEffect = true
    } else {
      const fnCode = generateUnkeyedForFunction({
        block,
        fnName: renderFnName,
        hostElVar,
        canSkipInitial: canSkip,
        allocator,
        domHelpers,
        ctx: ctxWithUpdates,
        hoistedHelpers,
        templateCache,
      })
      dynamicFnLines.push(fnCode)
    }

    forEntries.push({ line: `${renderFnName}()`, deps, skipInitial: canSkip })
  }

  return {
    stateInitLines,
    dynamicFnLines,
    hoistedHelpers,
    stopLines,
    ifEntries,
    forEntries,
    mutatedRefs,
    needsKeyedForHelper,
    usesEffect,
  }
}

export function generateDynamicIfFunction(
  block: DynamicIfBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const alloc = new IdentifierAllocator(ctx.analyzed.hygiene?.allUsed)
  return generateDynamicIfBundle({
    block,
    renderFnName: fnName,
    hostElVar: block.varName,
    canSkipInitial: Boolean(block.prerendered),
    allocator: alloc,
    domHelpers: ctx.analyzed.hygiene?.domHelpers ?? DEFAULT_DOM_HELPERS,
    effectFnName: ctx.analyzed.hygiene?.reactivityAliases.effect ?? 'effect',
    refUpdateFnMap: new Map(),
    ctx,
  }).fnCode
}

export function generateDynamicForFunction(
  block: DynamicForBlock,
  fnName: string,
  ctx: DynamicRenderCodegenContext,
): string {
  const alloc = new IdentifierAllocator(ctx.analyzed.hygiene?.allUsed)
  return generateUnkeyedForFunction({
    block,
    fnName,
    hostElVar: block.varName,
    canSkipInitial: Boolean(block.prerendered),
    allocator: alloc,
    domHelpers: ctx.analyzed.hygiene?.domHelpers ?? DEFAULT_DOM_HELPERS,
    ctx,
  })
}
