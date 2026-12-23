import { collectPropDerivedNames, computeJsImportPrefixes } from '../compiler/render-helpers.js'
import { maybePushHrefHelper, resolveRootPrefixAndChunks } from '../compiler/routing/index.js'
import { allocateElementQueryLines, collectDomHelperBlocks } from './dom-helpers.js'
import { buildDynamicRenderPlan } from './dynamic-render.js'
import {
  buildComponentReturnBlock,
  emitAndAssembleChildModule,
  resolveChildMountAndStop,
} from './helpers/dynamic-mount/child-export.js'
import { collectAllChildComponentImports } from './helpers/dynamic-mount/parent-imports.js'
import type { JsCodegenOptions, JsCodegenResult } from './helpers/dom-templates.js'
import { detectTopLevelMutatedRefs } from './helpers/erasure/sync-and-coalesce.js'
import { IdentifierAllocator, buildSfcHygienePlan } from './helpers/hygiene/index.js'
import { buildListenerLines, resolveSignalBatchFnName } from './helpers/listeners.js'
import * as localImports from './helpers/local-imports.js'
import * as propsCodegen from './helpers/props/codegen.js'
import { resolveSignalBoxPlan } from './helpers/props/model-codegen.js'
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

export type { JsCodegenOptions, JsCodegenResult }

const EMPTY_SET: ReadonlySet<string> = new Set()

export function generateComponentJs(opts: JsCodegenOptions): JsCodegenResult {
  const { sfc, analyzed, bindings, staticScope, isRoot, componentPascalName } = opts
  const { scopeAttr, scopeMatcher, runtimePropNames, jsFileName, resolveUtilImportPath } = opts
  const localModuleImportMap = opts.localModuleImportMap ?? new Map()

  const hygiene = analyzed.hygiene ?? buildSfcHygienePlan(sfc, analyzed.computeds.keys(), analyzed)
  const allocator = new IdentifierAllocator(hygiene.allUsed)
  allocator.reserveAll(hygiene.computedGetterMap.values())
  allocator.reserveAll(hygiene.emitCallbackMap.values())
  allocator.reserveAll(Object.values(hygiene.domHelpers))
  for (const h of bindings.hoistedInlineImports ?? []) allocator.reserve(h.localName)
  const useSignalRuntime = analyzed.useSignalRuntime
  if (useSignalRuntime) allocator.reserveAll(Object.values(hygiene.reactivityAliases))

  const { propSignalMap, modelBoxMap, activeReactiveProps, useSignalPropBox } =
    resolveSignalBoxPlan({ analyzed, isRoot, useSignalRuntime, runtimePropNames, allocator })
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

  const { importedChildAlias, importedMountAlias } = collectAllChildComponentImports({
    childInits: bindings.childInits,
    dynamicIfBlocks: bindings.dynamicIfBlocks,
    dynamicForBlocks: bindings.dynamicForBlocks,
    compImportPrefix,
    topImports,
    hygieneAllUsed: hygiene.allUsed,
    allocator,
  })

  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed, !isRoot)
  const baseExcluded = isRoot ? EMPTY_SET : new Set([...propNames, ...propDerivedConsts.keys()])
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
          topLevelMutations.mutatedRefs.has(d) ||
          (!isRoot && (analyzed.reactivePropNames.has(d) || analyzed.models.has(d))),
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
      queryRoot,
      needsAnchorHelper: bindings.needsAnchorHelper,
      importedMountAlias,
      rootPrefixExpr: isRoot ? JSON.stringify(opts.rootPrefix ?? './') : 'rootPrefix',
    },
    allocator,
    domHelpers: hygiene.domHelpers,
    effectFnName: hygiene.reactivityAliases.effect,
    resolveElVar,
    refUpdateFnMap: plannedRefUpdateFnMap,
    canSkipPrerenderForDeps,
  })

  const browserReferencedIds = findBrowserReferencedIdsWithFolding(sfc, analyzed, foldedRefInits)
  propsCodegen.addBindingReferencedIds(
    bindings,
    analyzed,
    runtimePropNames,
    browserReferencedIds,
    dynamicPlan.dynamicFnLines,
  )
  if (!isRoot) propsCodegen.expandPropDerivedReferencedIds(propDerivedConsts, browserReferencedIds)

  const { utilImportLines, importedBindingNames } = localImports.resolveRuntimeLocalUtilImports({
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    staticScope,
    resolveUtilImportPath,
    filePath: sfc.filePath,
    hoistedInlineImports: bindings.hoistedInlineImports,
  })
  topImports.push(...utilImportLines)

  const { rpPlan, staticValueChunks, propDerivedChunks } = resolveRootPrefixAndChunks({
    sfc,
    analyzed,
    isRoot,
    rootPrefix: opts.rootPrefix,
    runtimePropNames,
    declaredNames: hygiene.declared,
    browserReferencedIds,
    importedBindingNames,
    propDerivedConsts,
    useSignalPropBox,
    propSignalMap,
    staticScope,
    childInits: bindings.childInits,
    dynamicFnLines: dynamicPlan.dynamicFnLines,
    allocateFallbackParam: () => allocator.allocate('__rootPrefix', 'underscore'),
    reserveParam: (n) => allocator.reserve(n),
    collectChunks: (p) =>
      localImports.collectStaticAndPropDerivedChunks({
        ...p,
        formatPropDerivedInitExpr: propsCodegen.formatPropDerivedInitExpr,
      }),
  })

  const childHandleMap = propsCodegen.allocateChildHandles(
    bindings.childInits,
    localImports.buildAllTakenNames(
      reservedUserNames,
      usedQueryVarNames,
      propSignalMap.values(),
      hygiene.allUsed,
    ),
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

  const transformedScript = localImports.dispatchUserScriptTransform(
    useSignalRuntime,
    {
      sfc,
      analyzed,
      queryRoot,
      vendorPrefix,
      emitVarName: analyzed.emitVarName,
      rootElementSelectors: bindings.rootElementSelectors,
      foldedRefInits,
      topImports,
      usedNpmPackages,
    },
    { templateRefElVarByKey, localModuleImportMap, propSignalMap, modelBoxMap, staticScope },
    {
      refNames,
      computedNames,
      templateRefNames: staticTemplateRefNames,
      allTemplateRefNames: templateRefNames,
      refUpdateFnMap: updatePlan?.refUpdateFnMap ?? new Map(),
    },
    transformSignalUserScript,
    transformUserScript,
  )

  const helperLines = collectDomHelperBlocks({ bindings, domHelpers: hygiene.domHelpers })
  helperLines.push(...dynamicPlan.hoistedHelpers)
  const hrefBindingLine = maybePushHrefHelper({
    helperLines,
    browserReferencedIds,
    declaredNames: hygiene.declared,
    usesMacroHref: analyzed.usesHref,
    hasHrefProp: analyzed.props.some((p) => p.localName === 'href'),
    options: opts,
    rootPrefixParam: rpPlan.hrefRootPrefixExpr,
    allocateHelperName: () => allocator.allocate('__href', 'underscore'),
  })
  const listenerLines = buildListenerLines(
    bindings,
    updatePlan?.refUpdateFnMap ?? new Map(),
    useSignalRuntime ? EMPTY_SET : computedNames,
    useSignalRuntime ? EMPTY_SET : staticTemplateRefNames,
    resolveElVar,
    useSignalRuntime,
    analyzed.computedGetterMap,
    analyzed.emitVarName,
    hygiene.emitCallbackMap,
    hygiene.reactivityAliases.isRef,
    resolveSignalBatchFnName(analyzed),
  )

  const childBuild = propsCodegen.buildChildInitAndSyncLines({
    childInits: rpPlan.patchedChildInits,
    importedChildAlias,
    compImportPrefix,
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
    domHelpers: hygiene.domHelpers,
  })
  if (childBuild.traverseHelperCode) helperLines.push(childBuild.traverseHelperCode)

  const { propsParamName, signalPreambleCode } = resolveSignalPropBoxPreamble({
    useSignalPropBox,
    analyzed,
    activeReactiveProps,
    runtimePropNames,
    propSignalMap,
    modelBoxMap,
    reservedUserNames,
    usedQueryVarNames,
    childHandleMap,
    hygieneAllUsed: hygiene.allUsed,
    refFnName: hygiene.reactivityAliases.ref,
    implicitRootPrefixParam: rpPlan.implicitRootPrefixParam,
  })

  // `rootPrefix` (param or prop-box preamble) must be bound before `href` and prop-derived chunks.
  bodyChunks.push(
    ...staticValueChunks,
    signalPreambleCode,
    hrefBindingLine ?? '',
    ...propDerivedChunks,
  )

  const secondParam = isRoot
    ? ''
    : propsCodegen.buildChildSecondParam({
        analyzed,
        runtimePropNames,
        useSignalPropBox,
        propsParamName,
        implicitRootPrefixParam: rpPlan.implicitRootPrefixParam,
      })
  const { scopeStopLine, mountExportCode, emittedCodeParts } = resolveChildMountAndStop({
    isRoot,
    useSignalRuntime,
    componentPascalName,
    secondParam,
    emitMountTemplateHtml: opts.emitMountTemplateHtml,
    stopLines: dynamicPlan.stopLines,
    scopeFnName: hygiene.reactivityAliases._createScope,
    onDisposeFnName: hygiene.reactivityAliases._onScopeDispose,
    allocator,
    baseEmittedParts: [
      ...signalEffectLines,
      ...dynamicPlan.dynamicFnLines,
      ...listenerLines,
      ...childBuild.childInitLines,
      ...childBuild.childSyncLines,
    ],
  })
  maybeAddSignalRuntimeImports({
    useSignalRuntime,
    useSignalPropBox,
    childSyncUsesWatch: childBuild.usesWatch,
    dynamicUsesEffect: dynamicPlan.usesEffect,
    childSyncUsesEffect: childBuild.usesEffect,
    needsKeyedForHelper: dynamicPlan.needsKeyedForHelper,
    needsSafeMount: childBuild.usesSafeMount,
    usedHydrateHelpers: childBuild.usedHydrateHelpers,
    domHelpers: hygiene.domHelpers,
    analyzed,
    signalEffectLines,
    emittedCodeParts,
    reactivityAliases: hygiene.reactivityAliases,
    vendorPrefix,
    topImports,
    usedNpmPackages,
  })
  const returnBlock = buildComponentReturnBlock({
    isRoot,
    useSignalRuntime,
    activeReactiveProps,
    propSignalMap,
    modelBoxMap,
    refUpdateFnMap: updatePlan?.refUpdateFnMap,
    stopLines: dynamicPlan.stopLines,
    buildUpdateBlock: propsCodegen.buildChildUpdateReturnBlock,
  })
  localImports.appendComponentBodyTail(bodyChunks, {
    queryLines,
    childHandleDecls: childBuild.childHandleDecls,
    stateInitLines: dynamicPlan.stateInitLines,
    transformedScript,
    dynamicFnLines: dynamicPlan.dynamicFnLines,
    useSignalRuntime,
    signalEffectLines,
    updateFunctions: updatePlan?.updateFunctions,
    updateInitLines: updatePlan?.initLines,
    listenerLines,
    childInitLines: childBuild.childInitLines,
    childSyncLines: scopeStopLine
      ? [...childBuild.childSyncLines, scopeStopLine]
      : childBuild.childSyncLines,
    returnBlock,
  })
  return emitAndAssembleChildModule({
    isRoot,
    componentPascalName,
    queryRoot,
    secondParam,
    topImports,
    helperLines,
    bodyChunks,
    usedNpmPackages,
    needsRootPrefix: rpPlan.needsDynamicRootPrefix,
    mountExportCode,
    filePath: sfc.filePath,
    assembleAndAssert: localImports.assembleAndAssertCode,
    assertValid: assertValidGeneratedJs,
  })
}
