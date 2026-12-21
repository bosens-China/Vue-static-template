import type { ComponentRenderBindings } from '../compiler/context.js'
import { collectPropDerivedNames, computeJsImportPrefixes } from '../compiler/render-helpers.js'
import { maybePushHrefHelper } from '../compiler/routing/index.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import type { ParsedSfc } from '../sfc/parse.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import { allocateElementQueryLines, collectDomHelperBlocks } from './dom-helpers.js'
import { buildDynamicRenderPlan } from './dynamic-render.js'
import { detectTopLevelMutatedRefs } from './helpers/erasure/sync-and-coalesce.js'
import { IdentifierAllocator, buildSfcHygienePlan } from './helpers/hygiene/index.js'
import { buildReconcileKeyedHelperCode } from './helpers/keyed-for/reconcile-helper.js'
import { buildListenerLines } from './helpers/listeners.js'
import {
  assembleComponentModuleCode,
  collectStaticAndPropDerivedChunks,
  resolveRuntimeLocalUtilImports,
} from './helpers/local-imports.js'
import {
  addBindingReferencedIds,
  allocateChildHandles,
  buildChildInitAndSyncLines,
  buildChildSecondParam,
  buildChildUpdateReturnBlock,
  collectChildInitImports,
  expandPropDerivedReferencedIds,
  formatPropDerivedInitExpr,
} from './helpers/props/codegen.js'
import { buildPropSignalMap, collectActiveReactiveProps } from './helpers/props/index.js'
import { assertValidGeneratedJs } from './helpers/shared-transform.js'
import {
  computeFoldedRefInits,
  computeSharedObjectStaticNames,
  findBrowserReferencedIdsWithFolding,
} from './helpers/static-folding.js'
import { getStaticTemplateRefNames } from './helpers/template-ref/index.js'
import {
  maybeAddSignalRuntimeImports,
  resolveSignalPropBoxPreamble,
} from './helpers/signal-imports/index.js'
import { buildRefUpdatePlan, buildTrackedUpdateEntries, refUpdateFnName } from './ref-deps.js'
import { transformUserScript } from './script-transform.js'
import { buildSignalEffectLines, transformSignalUserScript } from './signal-codegen.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface JsCodegenOptions {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  bindings: ComponentRenderBindings
  staticScope: Record<string, unknown>
  isRoot: boolean
  componentPascalName: string
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  runtimePropNames: Set<string>
  jsFileName: string
  localModuleImportMap?: ReadonlyMap<string, string>
  resolveUtilImportPath?: (specifier: string) => string | null
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
}

export interface JsCodegenResult {
  code: string
  usedNpmPackages: string[]
}

export function generateComponentJs(opts: JsCodegenOptions): JsCodegenResult {
  const { sfc, analyzed, bindings, staticScope, isRoot, componentPascalName } = opts
  const { scopeAttr, scopeMatcher, runtimePropNames, jsFileName, resolveUtilImportPath } = opts
  const localModuleImportMap = opts.localModuleImportMap ?? new Map()

  const hygiene = analyzed.hygiene ?? buildSfcHygienePlan(sfc, analyzed.computeds.keys())
  const allocator = new IdentifierAllocator(hygiene.allUsed)
  allocator.reserveAll(hygiene.computedGetterMap.values())
  allocator.reserveAll(Object.values(hygiene.domHelpers))
  const useSignalRuntime = analyzed.useSignalRuntime
  if (useSignalRuntime) allocator.reserveAll(Object.values(hygiene.reactivityAliases))

  const propSignalMap = useSignalRuntime ? buildPropSignalMap(analyzed) : new Map<string, string>()
  allocator.reserveAll(propSignalMap.values())
  const activeReactiveProps = isRoot ? [] : collectActiveReactiveProps(analyzed, runtimePropNames)
  const useSignalPropBox = !isRoot && useSignalRuntime && activeReactiveProps.length > 0
  const queryRoot = isRoot
    ? 'document'
    : hygiene.declared.has('root')
      ? allocator.allocate('__root', 'underscore')
      : (allocator.reserve('root'), 'root')

  const { vendorPrefix, compImportPrefix } = computeJsImportPrefixes(jsFileName)
  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const templateRefNames = new Set(analyzed.templateRefs.keys())
  const staticTemplateRefNames = getStaticTemplateRefNames(analyzed)

  const topImports: string[] = []
  const usedNpmPackages: string[] = []
  const bodyChunks: string[] = []

  const importedChildAlias = collectChildInitImports(
    bindings.childInits,
    compImportPrefix,
    topImports,
    hygiene.allUsed,
  )
  for (const alias of importedChildAlias.values()) allocator.reserve(alias)

  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed)
  const baseExcluded = isRoot
    ? new Set<string>()
    : new Set([...propNames, ...propDerivedConsts.keys()])
  const excludedStaticNames = new Set([
    ...baseExcluded,
    ...computeSharedObjectStaticNames(sfc, analyzed, staticScope, baseExcluded),
  ])

  const foldedRefInits = computeFoldedRefInits(
    analyzed,
    staticScope,
    excludedStaticNames,
    sfc.filePath,
  )
  const { queryLines, usedQueryVarNames, reservedUserNames, templateRefElVarByKey, resolveElVar } =
    allocateElementQueryLines({
      analyzed,
      bindings,
      useSignalRuntime,
      isRoot,
      queryRoot,
      allocator,
    })

  const plannedRefUpdateFnMap = new Map<string, string>()
  if (!useSignalRuntime) {
    for (const rName of [...analyzed.refs.keys(), ...analyzed.reactivePropNames]) {
      plannedRefUpdateFnMap.set(rName, allocator.allocate(refUpdateFnName(rName)))
    }
  }

  const topLevelMutations = detectTopLevelMutatedRefs(sfc, analyzed)
  const canSkipPrerenderForDeps = (pre: boolean | undefined, deps: ReadonlySet<string>): boolean =>
    Boolean(
      pre &&
      !topLevelMutations.anyUnknownMutation &&
      ![...deps].some(
        (d) =>
          topLevelMutations.mutatedRefs.has(d) || (!isRoot && analyzed.reactivePropNames.has(d)),
      ),
    )

  const dynamicPlan = buildDynamicRenderPlan({
    dynamicIfBlocks: bindings.dynamicIfBlocks,
    dynamicForBlocks: bindings.dynamicForBlocks,
    ctx: {
      analyzed,
      computedNames,
      templateRefNames: staticTemplateRefNames,
      scopeAttr,
      scopeMatcher,
      reactiveVarNames: analyzed.reactiveVarNames,
      excludedStaticNames,
      filePath: sfc.filePath,
      needsAnchorHelper: bindings.needsAnchorHelper,
    },
    allocator,
    domHelpers: hygiene.domHelpers,
    effectFnName: hygiene.reactivityAliases.effect,
    resolveElVar,
    refUpdateFnMap: plannedRefUpdateFnMap,
    canSkipPrerenderForDeps,
  })

  const browserReferencedIds = findBrowserReferencedIdsWithFolding(sfc, analyzed, foldedRefInits)
  addBindingReferencedIds(
    bindings,
    analyzed,
    runtimePropNames,
    browserReferencedIds,
    dynamicPlan.dynamicFnLines,
  )
  if (!isRoot) expandPropDerivedReferencedIds(propDerivedConsts, browserReferencedIds)

  const { utilImportLines, importedBindingNames } = resolveRuntimeLocalUtilImports({
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    staticScope,
    resolveUtilImportPath,
    filePath: sfc.filePath,
  })
  topImports.push(...utilImportLines)

  const { staticValueChunks, propDerivedChunks } = collectStaticAndPropDerivedChunks({
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    importedBindingNames,
    isRoot,
    propDerivedConsts,
    useSignalPropBox,
    propSignalMap,
    staticScope,
    filePath: sfc.filePath,
    formatPropDerivedInitExpr,
  })

  const childHandleMap = allocateChildHandles(
    bindings.childInits,
    new Set([
      ...reservedUserNames,
      ...usedQueryVarNames,
      ...propSignalMap.values(),
      ...hygiene.allUsed,
    ]),
  )
  for (const h of childHandleMap.values()) allocator.reserve(h)

  const trackedOpts = {
    domHelpers: hygiene.domHelpers,
    ifEntries: dynamicPlan.ifEntries,
    forEntries: dynamicPlan.forEntries,
    mutatedRefs: dynamicPlan.mutatedRefs,
    plannedRefUpdateFnMap,
    allocator,
  }
  const updatePlan = useSignalRuntime
    ? null
    : buildRefUpdatePlan(analyzed, bindings, resolveElVar, childHandleMap, trackedOpts)
  const signalEffectLines = useSignalRuntime
    ? buildSignalEffectLines(
        buildTrackedUpdateEntries(analyzed, bindings, resolveElVar, childHandleMap, trackedOpts),
        allocator,
        hygiene.reactivityAliases.effect,
      )
    : []

  const transformedScript = useSignalRuntime
    ? transformSignalUserScript({
        sfc,
        analyzed,
        queryRoot,
        vendorPrefix,
        emitVarName: analyzed.emitVarName,
        rootElementSelectors: bindings.rootElementSelectors,
        templateRefElVarByKey,
        localModuleImportMap,
        foldedRefInits,
        propSignalMap,
        topImports,
        usedNpmPackages,
      })
    : transformUserScript({
        sfc,
        analyzed,
        queryRoot,
        vendorPrefix,
        refNames,
        computedNames,
        templateRefNames: staticTemplateRefNames,
        allTemplateRefNames: templateRefNames,
        emitVarName: analyzed.emitVarName,
        refUpdateFnMap: updatePlan!.refUpdateFnMap,
        rootElementSelectors: bindings.rootElementSelectors,
        foldedRefInits,
        topImports,
        usedNpmPackages,
      })

  const helperLines = collectDomHelperBlocks({ bindings, domHelpers: hygiene.domHelpers })
  if (dynamicPlan.needsKeyedForHelper) {
    helperLines.push(buildReconcileKeyedHelperCode(hygiene.domHelpers.reconcileKeyed))
  }
  maybePushHrefHelper({
    helperLines,
    browserReferencedIds,
    declaredNames: hygiene.declared,
    usesMacroHref: analyzed.usesHref,
    hasHrefProp: analyzed.props.some((p) => p.localName === 'href'),
    options: opts,
  })

  const listenerLines = buildListenerLines(
    bindings,
    updatePlan?.refUpdateFnMap ?? new Map(),
    useSignalRuntime ? EMPTY_SET : computedNames,
    useSignalRuntime ? EMPTY_SET : staticTemplateRefNames,
    resolveElVar,
    useSignalRuntime,
    analyzed.computedGetterMap,
  )

  const {
    childHandleDecls,
    childInitLines,
    childSyncLines,
    traverseHelperCode,
    usesWatch: childSyncUsesWatch,
    usesEffect: childSyncUsesEffect,
  } = buildChildInitAndSyncLines({
    childInits: bindings.childInits,
    importedChildAlias,
    queryRoot,
    useSignalRuntime,
    analyzed,
    allocator,
    refUpdateFnMap: updatePlan?.refUpdateFnMap,
    childHandleMap,
    refFnName: hygiene.reactivityAliases.ref,
    unrefFnName: hygiene.reactivityAliases.unref,
    effectFnName: hygiene.reactivityAliases.effect,
    watchFnName: hygiene.reactivityAliases.watch,
  })
  if (traverseHelperCode) helperLines.push(traverseHelperCode)

  const { propsParamName, signalPreambleCode } = resolveSignalPropBoxPreamble({
    useSignalPropBox,
    analyzed,
    activeReactiveProps,
    runtimePropNames,
    propSignalMap,
    reservedUserNames,
    usedQueryVarNames,
    childHandleMap,
    hygieneAllUsed: hygiene.allUsed,
    refFnName: hygiene.reactivityAliases.ref,
  })

  if (staticValueChunks.length > 0) bodyChunks.push(...staticValueChunks)
  if (signalPreambleCode) bodyChunks.push(signalPreambleCode)
  if (propDerivedChunks.length > 0) bodyChunks.push(...propDerivedChunks)

  maybeAddSignalRuntimeImports({
    useSignalRuntime,
    useSignalPropBox,
    childSyncUsesWatch,
    dynamicUsesEffect: dynamicPlan.usesEffect,
    childSyncUsesEffect,
    analyzed,
    signalEffectLines,
    emittedCodeParts: [
      ...signalEffectLines,
      ...dynamicPlan.dynamicFnLines,
      ...listenerLines,
      ...childInitLines,
      ...childSyncLines,
    ],
    reactivityAliases: hygiene.reactivityAliases,
    vendorPrefix,
    topImports,
    usedNpmPackages,
  })

  if (queryLines.length > 0) bodyChunks.push(queryLines.join('\n'))
  if (childHandleDecls.length > 0) bodyChunks.push(childHandleDecls.join('\n'))
  if (dynamicPlan.stateInitLines.length > 0) bodyChunks.push(dynamicPlan.stateInitLines.join('\n'))
  if (transformedScript) bodyChunks.push(transformedScript)
  if (dynamicPlan.dynamicFnLines.length > 0)
    bodyChunks.push(dynamicPlan.dynamicFnLines.join('\n\n'))
  if (useSignalRuntime) {
    if (signalEffectLines.length > 0) bodyChunks.push(signalEffectLines.join('\n'))
  } else if (updatePlan && updatePlan.updateFunctions.length > 0) {
    for (const fn of updatePlan.updateFunctions) {
      bodyChunks.push(`function ${fn.name}() {\n${fn.lines.map((l) => `  ${l}`).join('\n')}\n}`)
    }
    if (updatePlan.initLines.length > 0) bodyChunks.push(updatePlan.initLines.join('\n'))
  }
  if (listenerLines.length > 0) bodyChunks.push(listenerLines.join('\n'))
  if (childInitLines.length > 0) bodyChunks.push(childInitLines.join('\n'))
  if (childSyncLines.length > 0) bodyChunks.push(childSyncLines.join('\n'))
  if (!isRoot && activeReactiveProps.length > 0) {
    const returnBlock = buildChildUpdateReturnBlock({
      activeReactiveProps,
      useSignalRuntime,
      propSignalMap,
      refUpdateFnMap: updatePlan?.refUpdateFnMap,
    })
    if (returnBlock) bodyChunks.push(returnBlock)
  }

  const secondParam = isRoot
    ? ''
    : buildChildSecondParam({ analyzed, runtimePropNames, useSignalPropBox, propsParamName })
  const code = assembleComponentModuleCode({
    isRoot,
    componentPascalName,
    queryRoot,
    secondParam,
    topImports,
    helperLines,
    bodyChunks,
  })

  assertValidGeneratedJs(code, sfc.filePath)
  return { code, usedNpmPackages: [...new Set(usedNpmPackages)] }
}
