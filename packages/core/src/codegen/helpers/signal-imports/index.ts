import { DOM_RUNTIME_PACKAGE, REACTIVITY_RUNTIME_PACKAGE } from '../../../macros.js'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { TrackedUpdateEntry } from '../../ref-deps.js'
import type {
  DomHelperNames,
  IdentifierAllocator,
  ReactivityHelperAliases,
} from '../hygiene/index.js'
import type { HydrateHelperName } from '../props/hydrate.js'

export function buildSignalEffectLines(
  entries: TrackedUpdateEntry[],
  allocator?: IdentifierAllocator,
  effectFn = 'effect',
): string[] {
  const lines: string[] = []
  let initCounter = 0
  for (const entry of entries) {
    if (entry.skipInitial && entry.line.endsWith('()')) {
      const fnCall = entry.line.slice(0, -2)
      const flag = allocator ? allocator.allocateNumbered('__init') : `__init${++initCounter}`
      lines.push(
        `let ${flag} = true\n${effectFn}(() => {\n  ${fnCall}(${flag})\n  ${flag} = false\n})`,
      )
    } else {
      lines.push(`${effectFn}(() => {\n  ${entry.line}\n})`)
    }
  }
  return lines
}

export function addSignalRuntimeImport(params: {
  analyzed: AnalyzedScript
  effectLines: string[]
  emittedCodeParts: string[]
  extraApis?: readonly string[]
  reactivityAliases?: ReactivityHelperAliases
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
}): void {
  const needed = new Set<string>(params.analyzed.usedReactivityApis)
  for (const api of params.extraApis ?? []) needed.add(api)
  if (params.effectLines.length > 0) needed.add('effect')
  const emittedJoined = params.emittedCodeParts.join('\n')
  const unrefAlias = params.reactivityAliases?.unref ?? 'unref'
  const unrefRe = new RegExp(`\\b${unrefAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (unrefRe.test(emittedJoined)) needed.add('unref')
  const isRefAlias = params.reactivityAliases?.isRef ?? 'isRef'
  const isRefRe = new RegExp(`\\b${isRefAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (isRefRe.test(emittedJoined)) needed.add('isRef')
  const batchAlias = params.reactivityAliases?.batch ?? 'batch'
  const batchRe = new RegExp(`\\b${batchAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (batchRe.test(emittedJoined)) needed.add('batch')
  const scopeAlias = params.reactivityAliases?._createScope ?? '_createScope'
  const scopeRe = new RegExp(`\\b${scopeAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (scopeRe.test(emittedJoined)) needed.add('_createScope')
  const disposeAlias = params.reactivityAliases?._onScopeDispose ?? '_onScopeDispose'
  const disposeRe = new RegExp(`\\b${disposeAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`)
  if (disposeRe.test(emittedJoined)) needed.add('_onScopeDispose')
  if (needed.size === 0) return

  const aliases = params.reactivityAliases
  const frameworkImports = params.analyzed.hygiene?.frameworkImports
  const specs = [...needed].sort().map((api) => {
    const alias =
      aliases && api in aliases
        ? aliases[api as keyof ReactivityHelperAliases]
        : (frameworkImports?.get(api) ?? api)
    return alias !== api ? `${api} as ${alias}` : api
  })
  params.topImports.push(
    `import { ${specs.join(', ')} } from '${params.vendorPrefix}${REACTIVITY_RUNTIME_PACKAGE}.js'`,
  )
  params.usedNpmPackages.push(REACTIVITY_RUNTIME_PACKAGE)
}

import type { ImplicitInitParam } from '../../../compiler/routing/i18n-lift.js'
import type { PropDefInfo } from '../../../sfc/script-props.js'
import { buildSignalPropPreamble, type ModelBoxInfo } from '../props/codegen.js'

export function resolveSignalPropBoxPreamble(params: {
  useSignalPropBox: boolean
  analyzed: AnalyzedScript
  activeReactiveProps: PropDefInfo[]
  runtimePropNames: Set<string>
  propSignalMap: ReadonlyMap<string, string>
  modelBoxMap?: ReadonlyMap<string, ModelBoxInfo>
  reservedUserNames: ReadonlySet<string>
  usedQueryVarNames: ReadonlySet<string>
  childHandleMap: ReadonlyMap<number, string>
  hygieneAllUsed: ReadonlySet<string>
  refFnName: string
  implicitParams?: readonly ImplicitInitParam[]
}): { propsParamName: string; signalPreambleCode: string } {
  if (!params.useSignalPropBox) {
    return { propsParamName: '__props', signalPreambleCode: '' }
  }
  const takenNames = new Set([
    ...params.reservedUserNames,
    ...params.usedQueryVarNames,
    ...params.propSignalMap.values(),
    ...(params.modelBoxMap
      ? [...params.modelBoxMap.values()].flatMap((b) => [b.propSig, b.hasSig])
      : []),
    ...params.childHandleMap.values(),
    ...params.hygieneAllUsed,
  ])
  const built = buildSignalPropPreamble({
    analyzed: params.analyzed,
    activeReactiveProps: params.activeReactiveProps,
    runtimePropNames: params.runtimePropNames,
    propSignalMap: params.propSignalMap,
    modelBoxMap: params.modelBoxMap,
    takenNames,
    refFnName: params.refFnName,
    implicitParams: params.implicitParams,
  })
  return { propsParamName: built.propsParamName, signalPreambleCode: built.preambleCode }
}

export function maybeAddSignalRuntimeImports(params: {
  useSignalRuntime: boolean
  useSignalPropBox: boolean
  childSyncUsesWatch: boolean
  dynamicUsesEffect: boolean
  childSyncUsesEffect: boolean
  needsKeyedForHelper: boolean
  needsSafeMount?: boolean
  usedHydrateHelpers?: ReadonlySet<HydrateHelperName>
  domHelpers: DomHelperNames
  analyzed: AnalyzedScript
  signalEffectLines: string[]
  emittedCodeParts: string[]
  reactivityAliases: ReactivityHelperAliases
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
}): void {
  const domSpecs: string[] = []
  const addDomSpec = (name: string, alias: string): void => {
    domSpecs.push(alias === name ? name : `${name} as ${alias}`)
  }
  if (params.needsKeyedForHelper) addDomSpec('reconcileKeyed', params.domHelpers.reconcileKeyed)
  if (params.needsSafeMount) addDomSpec('safeMount', params.domHelpers.safeMount)
  if (params.usedHydrateHelpers) {
    for (const h of [...params.usedHydrateHelpers].sort()) {
      addDomSpec(h, params.domHelpers[h])
    }
  }
  if (domSpecs.length > 0) {
    params.topImports.push(
      `import { ${domSpecs.join(', ')} } from '${params.vendorPrefix}${DOM_RUNTIME_PACKAGE}.js'`,
    )
    if (!params.usedNpmPackages.includes(DOM_RUNTIME_PACKAGE)) {
      params.usedNpmPackages.push(DOM_RUNTIME_PACKAGE)
    }
  }
  if (!params.useSignalRuntime) {
    const scopeAlias = params.reactivityAliases._createScope
    if (params.emittedCodeParts.some((part) => part.includes(` ${scopeAlias}()`))) {
      const spec = scopeAlias === '_createScope' ? scopeAlias : `_createScope as ${scopeAlias}`
      params.topImports.push(
        `import { ${spec} } from '${params.vendorPrefix}${REACTIVITY_RUNTIME_PACKAGE}.js'`,
      )
      params.usedNpmPackages.push(REACTIVITY_RUNTIME_PACKAGE)
    }
    return
  }
  const extraApis: string[] = []
  if (params.useSignalPropBox) extraApis.push('ref')
  if ([...params.analyzed.templateRefs.values()].some((t) => t.dynamic))
    extraApis.push('shallowRef')
  if (params.childSyncUsesWatch) extraApis.push('watch')
  if (params.dynamicUsesEffect || params.childSyncUsesEffect) extraApis.push('effect')
  addSignalRuntimeImport({
    analyzed: params.analyzed,
    effectLines: params.signalEffectLines,
    emittedCodeParts: params.emittedCodeParts,
    extraApis,
    reactivityAliases: params.reactivityAliases,
    vendorPrefix: params.vendorPrefix,
    topImports: params.topImports,
    usedNpmPackages: params.usedNpmPackages,
  })
}
