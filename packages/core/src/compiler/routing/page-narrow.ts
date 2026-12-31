import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import type { PageI18nConfig } from '../../types.js'
import type { ComponentRenderBindings } from '../context.js'
import type { ChildInitCall } from '../variants/binding-types.js'
import { collectBindingExprSources, isPlainObjectValue } from './i18n-plan.js'
import {
  collectLiftedAndPatchedChildren,
  collectLocaleDerivedInfo,
  collectNarrowedObjectAccess,
  formatNarrowedPageLiteral,
  type DynamicMountI18nPlan,
  type ImplicitInitParam,
  type LiftedI18nProp,
} from './i18n-lift.js'

export { collectNarrowedObjectAccess, formatNarrowedPageLiteral }

/**
 * Inspect all browser references to top-level `const page = usePage()` bindings.
 * Returns a map from binding name to the exact set of statically accessed property names.
 */
export function collectNarrowedUsePageAccess(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  browserReferencedIds: ReadonlySet<string>
  extraExprSources: readonly string[]
  bindingExprs?: readonly string[]
}): Map<string, Set<string>> {
  const candidates = new Set<string>()
  for (const decl of params.analyzed.usePageDecls) {
    if (decl.destructuredKeys) continue
    const trimmed = decl.patternSrc.trim()
    if (
      /^[A-Za-z_$][\w$]*$/.test(trimmed) &&
      decl.boundNames.length === 1 &&
      decl.boundNames[0] === trimmed &&
      params.browserReferencedIds.has(trimmed)
    ) {
      candidates.add(trimmed)
    }
  }
  return collectNarrowedObjectAccess({ ...params, candidates })
}

export interface RootPrefixAndI18nPlan {
  narrowedUsePage: Map<string, Set<string>>
  rootPrefixAliasConsts: Set<string>
  localeAliasConsts: Set<string>
  liftedBindings: Map<string, string>
  narrowedAlternatesParams: Map<string, string>
  needsDynamicRootPrefix: boolean
  needsDynamicLocale: boolean
  rootPrefixParam: string | null
  localeParam: string | null
  implicitParams: ImplicitInitParam[]
  liftedI18nProps: LiftedI18nProp[]
  hrefRootPrefixExpr: string | undefined
  hrefLocaleExpr: string | undefined
  patchedChildInits: readonly ChildInitCall[]
}

export function planRootPrefixForwarding(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  isRoot: boolean
  rootPrefix?: string
  locale?: string
  i18n?: PageI18nConfig
  runtimePropNames: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  browserReferencedIds: ReadonlySet<string>
  importedBindingNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  staticScope: Record<string, unknown>
  bindings?: ComponentRenderBindings
  childInits?: readonly ChildInitCall[]
  dynamicFnLines: readonly string[]
  dynamicMountPlan?: DynamicMountI18nPlan
  allocateFallbackParam: (preferred?: string) => string
  reserveParam: (name: string) => void
}): RootPrefixAndI18nPlan {
  const {
    sfc,
    analyzed,
    isRoot,
    rootPrefix,
    locale,
    i18n,
    runtimePropNames,
    declaredNames,
    browserReferencedIds,
    importedBindingNames,
    propDerivedConsts,
    staticScope,
    bindings,
    dynamicFnLines,
    dynamicMountPlan,
    allocateFallbackParam,
    reserveParam,
  } = params
  const childInits = params.childInits ?? bindings?.childInits ?? []

  const isLocaleActive = Boolean(i18n || locale !== undefined)
  const propAndDerived = new Set([
    ...analyzed.props.map((p) => p.localName),
    ...propDerivedConsts.keys(),
  ])
  const localeInfo = collectLocaleDerivedInfo(analyzed, propAndDerived)
  const bindingExprs = collectBindingExprSources({
    bindings,
    analyzed,
    runtimePropNames,
    propDerivedConsts,
    browserReferencedIds,
    isRoot,
  })
  const pageCandidates = new Set<string>()
  for (const decl of analyzed.usePageDecls) {
    if (decl.destructuredKeys) continue
    const trimmed = decl.patternSrc.trim()
    if (
      /^[A-Za-z_$][\w$]*$/.test(trimmed) &&
      decl.boundNames.length === 1 &&
      decl.boundNames[0] === trimmed &&
      browserReferencedIds.has(trimmed)
    ) {
      pageCandidates.add(trimmed)
    }
  }
  const localeObjCandidates = new Set<string>()
  if (!isRoot && isLocaleActive) {
    for (const name of localeInfo.localeDerivedConsts) {
      if (
        browserReferencedIds.has(name) &&
        !runtimePropNames.has(name) &&
        !importedBindingNames.has(name) &&
        !propDerivedConsts.has(name) &&
        name in staticScope &&
        isPlainObjectValue(staticScope[name])
      ) {
        localeObjCandidates.add(name)
      }
    }
  }
  const allNarrowed = collectNarrowedObjectAccess({
    sfc,
    analyzed,
    candidates: new Set([...pageCandidates, ...localeObjCandidates]),
    extraExprSources: dynamicFnLines,
    bindingExprs,
  })
  const narrowedUsePage = new Map<string, Set<string>>()
  const narrowedLocaleConsts = new Map<string, Set<string>>()
  for (const [name, keys] of allNarrowed) {
    if (pageCandidates.has(name)) narrowedUsePage.set(name, keys)
    if (localeObjCandidates.has(name)) narrowedLocaleConsts.set(name, keys)
  }

  const hasHrefProp = analyzed.props.some((p) => p.localName === 'href')
  const shadowedHref = !analyzed.usesHref && (declaredNames.has('href') || hasHrefProp)
  const usesRuntimeHref = browserReferencedIds.has('href') && !shadowedHref
  const anyPageUsesRootPrefix = [...narrowedUsePage.values()].some((k) => k.has('rootPrefix'))
  const anyPageUsesLocale = [...narrowedUsePage.values()].some((k) => k.has('locale'))

  const rootPrefixAliasConsts = new Set<string>()
  if (!isRoot) {
    for (const name of localeInfo.destructuredRootPrefixNames) {
      if (browserReferencedIds.has(name)) rootPrefixAliasConsts.add(name)
    }
    if (localeInfo.pageObjNames.size > 0) {
      for (const sc of analyzed.staticConsts) {
        const m = /^([A-Za-z_$][\w$]*)\.rootPrefix$/.exec(sc.initExpr.trim())
        if (m && localeInfo.pageObjNames.has(m[1]!) && browserReferencedIds.has(sc.name)) {
          rootPrefixAliasConsts.add(sc.name)
        }
      }
    }
  }

  const localeAliasConsts = new Set<string>()
  if (!isRoot && isLocaleActive) {
    for (const name of [...localeInfo.destructuredLocaleNames, ...localeInfo.localeAliasConsts]) {
      if (browserReferencedIds.has(name)) localeAliasConsts.add(name)
    }
  }

  const childNeedsRootPrefix =
    childInits.some((c) => c.needsRootPrefix) || Boolean(dynamicMountPlan?.anyNeedsRootPrefix)
  const needsDynamicRootPrefix =
    !isRoot &&
    (usesRuntimeHref ||
      anyPageUsesRootPrefix ||
      rootPrefixAliasConsts.size > 0 ||
      childNeedsRootPrefix)

  const childNeedsLocale = childInits.some((c) => c.needsLocale)
  const needsDynamicLocale =
    !isRoot &&
    isLocaleActive &&
    ((usesRuntimeHref && Boolean(i18n)) ||
      anyPageUsesLocale ||
      localeAliasConsts.size > 0 ||
      childNeedsLocale ||
      Boolean(dynamicMountPlan?.anyNeedsLocale))

  let rootPrefixParam: string | null = null
  let implicitRootPrefixParam: string | null = null
  if (needsDynamicRootPrefix) {
    const hasProp = analyzed.props.some(
      (p) => p.localName === 'rootPrefix' && runtimePropNames.has(p.localName),
    )
    if (hasProp) {
      rootPrefixParam = 'rootPrefix'
    } else if (dynamicMountPlan?.preAllocatedRootPrefixParam) {
      rootPrefixParam = dynamicMountPlan.preAllocatedRootPrefixParam
      implicitRootPrefixParam = rootPrefixParam
    } else if (
      (declaredNames.has('rootPrefix') &&
        !localeInfo.destructuredRootPrefixNames.has('rootPrefix')) ||
      (analyzed.staticConsts.some((c) => c.name === 'rootPrefix') &&
        !rootPrefixAliasConsts.has('rootPrefix'))
    ) {
      rootPrefixParam = allocateFallbackParam('__rootPrefix')
      implicitRootPrefixParam = rootPrefixParam
    } else {
      reserveParam('rootPrefix')
      rootPrefixParam = 'rootPrefix'
      implicitRootPrefixParam = 'rootPrefix'
    }
  }

  const localeParam = needsDynamicLocale
    ? (dynamicMountPlan?.preAllocatedLocaleParam ?? allocateFallbackParam('__vstLocale'))
    : null

  const { liftedEntries, liftedBindings, narrowedAlternatesParams, patchedChildInits } =
    collectLiftedAndPatchedChildren({
      isRoot,
      isLocaleActive,
      rootPrefix,
      locale,
      rootPrefixParam,
      localeParam,
      localeInfo,
      narrowedUsePage,
      narrowedLocaleConsts,
      browserReferencedIds,
      runtimePropNames,
      importedBindingNames,
      propDerivedConsts,
      rootPrefixAliasConsts,
      localeAliasConsts,
      staticScope,
      childInits,
      dynamicMountPlan,
      allocateFallbackParam,
    })

  const implicitParams: ImplicitInitParam[] = []
  if (implicitRootPrefixParam) {
    implicitParams.push({
      wireKey: 'rootPrefix',
      localName: implicitRootPrefixParam,
      defaultExpr: "'./'",
    })
  }
  if (localeParam) {
    implicitParams.push({ wireKey: '__vstLocale', localName: localeParam })
  }
  for (const e of liftedEntries) {
    implicitParams.push({ wireKey: e.wireKey, localName: e.localParam })
  }

  return {
    narrowedUsePage,
    rootPrefixAliasConsts,
    localeAliasConsts,
    liftedBindings,
    narrowedAlternatesParams,
    needsDynamicRootPrefix,
    needsDynamicLocale,
    rootPrefixParam,
    localeParam,
    implicitParams,
    liftedI18nProps: liftedEntries.map((e) => ({ key: e.wireKey, valueExpr: e.valueExpr })),
    hrefRootPrefixExpr: rootPrefixParam ?? undefined,
    hrefLocaleExpr: i18n ? (localeParam ?? undefined) : undefined,
    patchedChildInits,
  }
}

export function resolveRootPrefixAndChunks(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  isRoot: boolean
  rootPrefix?: string
  locale?: string
  i18n?: PageI18nConfig
  runtimePropNames: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  browserReferencedIds: ReadonlySet<string>
  importedBindingNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  useSignalPropBox: boolean
  propSignalMap: ReadonlyMap<string, string>
  staticScope: Record<string, unknown>
  bindings?: ComponentRenderBindings
  childInits?: readonly ChildInitCall[]
  dynamicFnLines: readonly string[]
  dynamicMountPlan?: DynamicMountI18nPlan
  allocateFallbackParam: (preferred?: string) => string
  reserveParam: (name: string) => void
  collectChunks: (opts: {
    analyzed: AnalyzedScript
    browserReferencedIds: ReadonlySet<string>
    runtimePropNames: ReadonlySet<string>
    importedBindingNames: ReadonlySet<string>
    isRoot: boolean
    propDerivedConsts: ReadonlyMap<string, string>
    useSignalPropBox: boolean
    propSignalMap: ReadonlyMap<string, string>
    staticScope: Record<string, unknown>
    filePath: string
    narrowedUsePage: ReadonlyMap<string, ReadonlySet<string>>
    rootPrefixAliasConsts: ReadonlySet<string>
    localeAliasConsts: ReadonlySet<string>
    liftedBindings: ReadonlyMap<string, string>
    narrowedAlternatesParams: ReadonlyMap<string, string>
    dynamicRootPrefixParam: string | null
    dynamicLocaleParam: string | null
  }) => { staticValueChunks: string[]; propDerivedChunks: string[] }
}) {
  const rpPlan = planRootPrefixForwarding(params)
  const chunks = params.collectChunks({
    analyzed: params.analyzed,
    browserReferencedIds: params.browserReferencedIds,
    runtimePropNames: params.runtimePropNames,
    importedBindingNames: params.importedBindingNames,
    isRoot: params.isRoot,
    propDerivedConsts: params.propDerivedConsts,
    useSignalPropBox: params.useSignalPropBox,
    propSignalMap: params.propSignalMap,
    staticScope: params.staticScope,
    filePath: params.sfc.filePath,
    narrowedUsePage: rpPlan.narrowedUsePage,
    rootPrefixAliasConsts: rpPlan.rootPrefixAliasConsts,
    localeAliasConsts: rpPlan.localeAliasConsts,
    liftedBindings: rpPlan.liftedBindings,
    narrowedAlternatesParams: rpPlan.narrowedAlternatesParams,
    dynamicRootPrefixParam: rpPlan.rootPrefixParam,
    dynamicLocaleParam: rpPlan.localeParam,
  })
  return { rpPlan, ...chunks }
}
