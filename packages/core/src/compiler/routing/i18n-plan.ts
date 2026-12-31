import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { TemplateChildNode } from '../../sfc/parse.js'
import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'
import type { ComponentRenderBindings } from '../context.js'
import { getDynamicMountSpec, type DynamicMountSpec } from '../dynamic-mount/types.js'
import type { ChildInitCall } from '../variants/binding-types.js'
import type { LocaleDerivedInfo } from './i18n-lift.js'

export function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function formatNarrowedObjectLiteral(
  accessedKeys: ReadonlySet<string>,
  record: Record<string, unknown>,
): string | null {
  const entries: string[] = []
  for (const key of [...accessedKeys].sort()) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      (!Object.hasOwn(record, key) && key in Object.prototype)
    ) {
      return null
    }
    if (!Object.hasOwn(record, key)) continue
    const serialized = trySerializeStaticJsValue(record[key])
    if (serialized === null) return null
    entries.push(`${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${serialized}`)
  }
  return `{ ${entries.join(', ')} }`
}

export function collectBindingExprSources(params: {
  bindings?: ComponentRenderBindings
  analyzed: AnalyzedScript
  runtimePropNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  browserReferencedIds: ReadonlySet<string>
  isRoot: boolean
}): string[] {
  const out: string[] = []
  const { bindings, analyzed, runtimePropNames, propDerivedConsts, browserReferencedIds, isRoot } =
    params
  if (bindings) {
    for (const b of bindings.textBindings) out.push(b.expr)
    for (const b of bindings.htmlBindings) out.push(b.expr)
    for (const b of bindings.attrBindings) out.push(b.expr)
    for (const b of bindings.showBindings) out.push(b.expr)
    for (const b of bindings.modelBindings) out.push(b.valueExpr, b.assignLhs)
    for (const b of bindings.eventBindings) out.push(b.handlerExpr)
    for (const c of bindings.childInits) {
      for (const rp of c.runtimeProps) out.push(rp.expr)
      for (const cb of c.eventCallbacks) out.push(cb.handlerExpr)
    }
  }
  for (const prop of analyzed.props) {
    if (runtimePropNames.has(prop.localName) && prop.defaultExpr) out.push(prop.defaultExpr)
  }
  if (!isRoot) {
    for (const [constName, initExpr] of propDerivedConsts) {
      if (browserReferencedIds.has(constName)) out.push(initExpr)
    }
  }
  return out
}

export interface LiftedI18nProp {
  /** Wire key in `initXxx(root, { [key] })`, e.g. `'__vstI18n0'`. */
  key: string
  /** Concrete JS literal expression for the current page's compile-time evaluated value. */
  valueExpr: string
}

export interface ImplicitInitParam {
  wireKey: string
  localName: string
  defaultExpr?: string
}

export interface DynamicMountI18nPlan {
  anyNeedsRootPrefix: boolean
  preAllocatedRootPrefixParam: string | null
  anyNeedsLocale: boolean
  preAllocatedLocaleParam: string | null
  rootPrefixExpr: string
  localeExpr: string | undefined
  liftedProps: Array<{ wireKey: string; localParam: string; valueExpr: string }>
  liftedBySpec: Map<DynamicMountSpec, Array<{ key: string; expr: string }>>
  nextI18nIndex: number
}

function collectMountSpecsFromNodes(
  nodes: readonly TemplateChildNode[],
  out: DynamicMountSpec[],
): void {
  for (const node of nodes) {
    if (node.type !== 1) continue
    const spec = getDynamicMountSpec(node)
    if (spec) out.push(spec)
    if (node.children.length > 0) collectMountSpecsFromNodes(node.children, out)
  }
}

export function prepareDynamicMountI18nForwarding(params: {
  bindings: Pick<ComponentRenderBindings, 'dynamicIfBlocks' | 'dynamicForBlocks'>
  isRoot: boolean
  rootPrefix?: string
  locale?: string
  analyzed: AnalyzedScript
  runtimePropNames: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  allocator: {
    allocate: (preferred: string, style?: 'suffix' | 'underscore') => string
    reserve: (name: string) => void
  }
}): DynamicMountI18nPlan {
  const { bindings, isRoot, analyzed, runtimePropNames, declaredNames, allocator } = params
  const specs: DynamicMountSpec[] = []
  for (const b of bindings.dynamicIfBlocks) {
    for (const br of b.branches) collectMountSpecsFromNodes(br.nodes, specs)
  }
  for (const b of bindings.dynamicForBlocks) {
    collectMountSpecsFromNodes([b.templateNode], specs)
  }

  let anyNeedsRootPrefix = false
  let anyNeedsLocale = false
  let nextI18nIndex = 0
  const liftedProps: Array<{ wireKey: string; localParam: string; valueExpr: string }> = []
  const liftedBySpec = new Map<DynamicMountSpec, Array<{ key: string; expr: string }>>()

  for (const spec of specs) {
    if (spec.needsRootPrefix) anyNeedsRootPrefix = true
    if (spec.needsLocale) anyNeedsLocale = true
    if (spec.liftedI18nProps && spec.liftedI18nProps.length > 0) {
      const entries: Array<{ key: string; expr: string }> = []
      for (const p of spec.liftedI18nProps) {
        if (isRoot) {
          entries.push({ key: p.key, expr: p.valueExpr })
        } else {
          const wireKey = `__vstI18n${nextI18nIndex++}`
          const localParam = allocator.allocate(wireKey, 'underscore')
          liftedProps.push({ wireKey, localParam, valueExpr: p.valueExpr })
          entries.push({ key: p.key, expr: localParam })
        }
      }
      liftedBySpec.set(spec, entries)
    }
  }

  let preAllocatedRootPrefixParam: string | null = null
  if (!isRoot && anyNeedsRootPrefix) {
    const hasProp = analyzed.props.some(
      (p) => p.localName === 'rootPrefix' && runtimePropNames.has(p.localName),
    )
    const hasConflict =
      declaredNames.has('rootPrefix') || analyzed.staticConsts.some((c) => c.name === 'rootPrefix')
    if (hasProp) preAllocatedRootPrefixParam = 'rootPrefix'
    else if (hasConflict)
      preAllocatedRootPrefixParam = allocator.allocate('__rootPrefix', 'underscore')
    else {
      allocator.reserve('rootPrefix')
      preAllocatedRootPrefixParam = 'rootPrefix'
    }
  }
  const preAllocatedLocaleParam =
    !isRoot && anyNeedsLocale ? allocator.allocate('__vstLocale', 'underscore') : null

  return {
    anyNeedsRootPrefix,
    preAllocatedRootPrefixParam,
    anyNeedsLocale,
    preAllocatedLocaleParam,
    rootPrefixExpr: isRoot
      ? JSON.stringify(params.rootPrefix ?? './')
      : (preAllocatedRootPrefixParam ?? 'rootPrefix'),
    localeExpr: isRoot ? JSON.stringify(params.locale) : (preAllocatedLocaleParam ?? undefined),
    liftedProps,
    liftedBySpec,
    nextI18nIndex,
  }
}

export function collectLiftedAndPatchedChildren(params: {
  isRoot: boolean
  isLocaleActive: boolean
  rootPrefix?: string
  locale?: string
  rootPrefixParam: string | null
  localeParam: string | null
  localeInfo: LocaleDerivedInfo
  narrowedUsePage: ReadonlyMap<string, ReadonlySet<string>>
  narrowedLocaleConsts?: ReadonlyMap<string, ReadonlySet<string>>
  browserReferencedIds: ReadonlySet<string>
  runtimePropNames: ReadonlySet<string>
  importedBindingNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  rootPrefixAliasConsts: ReadonlySet<string>
  localeAliasConsts: ReadonlySet<string>
  staticScope: Record<string, unknown>
  childInits: readonly ChildInitCall[]
  dynamicMountPlan?: DynamicMountI18nPlan
  allocateFallbackParam: (preferred?: string) => string
}): {
  liftedEntries: Array<{ wireKey: string; localParam: string; valueExpr: string }>
  liftedBindings: Map<string, string>
  narrowedAlternatesParams: Map<string, string>
  patchedChildInits: readonly ChildInitCall[]
} {
  let nextI18nIndex = params.dynamicMountPlan?.nextI18nIndex ?? 0
  const liftedEntries: Array<{ wireKey: string; localParam: string; valueExpr: string }> = [
    ...(params.dynamicMountPlan?.liftedProps ?? []),
  ]
  const liftedBindings = new Map<string, string>()
  const narrowedAlternatesParams = new Map<string, string>()

  const allocLifted = (valueExpr: string): string => {
    const wireKey = `__vstI18n${nextI18nIndex++}`
    const localParam = params.allocateFallbackParam(wireKey)
    liftedEntries.push({ wireKey, localParam, valueExpr })
    return localParam
  }

  if (!params.isRoot && params.isLocaleActive) {
    const liftCandidates = [
      ...params.localeInfo.destructuredAlternatesNames,
      ...params.localeInfo.localeDerivedConsts,
    ]
    for (const name of liftCandidates) {
      if (
        !params.browserReferencedIds.has(name) ||
        params.runtimePropNames.has(name) ||
        params.importedBindingNames.has(name) ||
        params.propDerivedConsts.has(name) ||
        params.rootPrefixAliasConsts.has(name) ||
        params.localeAliasConsts.has(name) ||
        !(name in params.staticScope)
      ) {
        continue
      }
      const rawVal = params.staticScope[name]
      const accessedKeys = params.narrowedLocaleConsts?.get(name)
      const prunedExpr =
        accessedKeys && accessedKeys.size > 0 && isPlainObjectValue(rawVal)
          ? formatNarrowedObjectLiteral(accessedKeys, rawVal)
          : null
      const valExpr = prunedExpr ?? trySerializeStaticJsValue(rawVal)
      if (valExpr !== null) liftedBindings.set(name, allocLifted(valExpr))
    }

    for (const [pageName, keys] of params.narrowedUsePage) {
      if (!keys.has('alternates')) continue
      const pageVal = params.staticScope[pageName]
      if (!pageVal || typeof pageVal !== 'object') continue
      const valExpr = trySerializeStaticJsValue((pageVal as Record<string, unknown>).alternates)
      if (valExpr !== null) narrowedAlternatesParams.set(pageName, allocLifted(valExpr))
    }
  }

  const needsPatching = params.childInits.some(
    (c) =>
      c.needsRootPrefix ||
      c.needsLocale ||
      (c.liftedI18nProps?.length ?? 0) > 0 ||
      c.runtimeProps.some((rp) => rp.liftAsI18n),
  )

  const patchedChildInits = needsPatching
    ? params.childInits.map((c) => {
        const nextRuntimeProps = c.runtimeProps.map((rp) => {
          if (!rp.liftAsI18n) return rp
          const { liftAsI18n: _, ...rest } = rp
          return params.isRoot ? rest : { ...rest, expr: allocLifted(rp.expr) }
        })
        if (c.needsRootPrefix && !nextRuntimeProps.some((rp) => rp.key === 'rootPrefix')) {
          nextRuntimeProps.push({
            key: 'rootPrefix',
            expr: params.isRoot
              ? JSON.stringify(params.rootPrefix ?? './')
              : params.rootPrefixParam!,
          })
        }
        if (c.needsLocale && !nextRuntimeProps.some((rp) => rp.key === '__vstLocale')) {
          nextRuntimeProps.push({
            key: '__vstLocale',
            expr: params.isRoot ? JSON.stringify(params.locale) : params.localeParam!,
          })
        }
        for (const lifted of c.liftedI18nProps ?? []) {
          if (nextRuntimeProps.some((rp) => rp.key === lifted.key)) continue
          nextRuntimeProps.push({
            key: lifted.key,
            expr: params.isRoot ? lifted.valueExpr : allocLifted(lifted.valueExpr),
          })
        }
        return { ...c, runtimeProps: nextRuntimeProps }
      })
    : params.childInits

  return { liftedEntries, liftedBindings, narrowedAlternatesParams, patchedChildInits }
}

export function formatNarrowedPageLiteral(
  accessedKeys: ReadonlySet<string>,
  fullValue: unknown,
  dynamicRootPrefixParam: string | null,
  dynamicLocaleParam: string | null = null,
  dynamicAlternatesParam: string | null = null,
): string | null {
  if (!fullValue || typeof fullValue !== 'object') return null
  const record = fullValue as Record<string, unknown>
  const entries: string[] = []
  for (const key of [...accessedKeys].sort()) {
    if (key === 'rootPrefix' && dynamicRootPrefixParam) {
      entries.push(
        dynamicRootPrefixParam === 'rootPrefix'
          ? 'rootPrefix'
          : `rootPrefix: ${dynamicRootPrefixParam}`,
      )
      continue
    }
    if (key === 'locale' && dynamicLocaleParam) {
      entries.push(dynamicLocaleParam === 'locale' ? 'locale' : `locale: ${dynamicLocaleParam}`)
      continue
    }
    if (key === 'alternates' && dynamicAlternatesParam) {
      entries.push(
        dynamicAlternatesParam === 'alternates'
          ? 'alternates'
          : `alternates: ${dynamicAlternatesParam}`,
      )
      continue
    }
    if (!(key in record)) continue
    const serialized = trySerializeStaticJsValue(record[key])
    if (serialized === null) return null
    entries.push(`${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${serialized}`)
  }
  return `{ ${entries.join(', ')} }`
}

export function emitStaticPageOrLiftedBinding(params: {
  name: string
  staticScope: Record<string, unknown>
  filePath: string
  narrowedUsePage?: ReadonlyMap<string, ReadonlySet<string>>
  rootPrefixAliasConsts?: ReadonlySet<string>
  localeAliasConsts?: ReadonlySet<string>
  liftedBindings?: ReadonlyMap<string, string>
  narrowedAlternatesParams?: ReadonlyMap<string, string>
  dynamicRootPrefixParam?: string | null
  dynamicLocaleParam?: string | null
  serializeFallback: (name: string, value: unknown, filePath: string) => string
}): { bucket: 'static' | 'postPreamble'; code: string } | null {
  const { name, staticScope, filePath } = params
  const dynamicRootPrefix = params.dynamicRootPrefixParam ?? null
  const dynamicLocale = params.dynamicLocaleParam ?? null

  if (dynamicRootPrefix && params.rootPrefixAliasConsts?.has(name)) {
    return name === dynamicRootPrefix
      ? null
      : { bucket: 'postPreamble', code: `const ${name} = ${dynamicRootPrefix}` }
  }
  if (dynamicLocale && params.localeAliasConsts?.has(name)) {
    return name === dynamicLocale
      ? null
      : { bucket: 'postPreamble', code: `const ${name} = ${dynamicLocale}` }
  }
  if (params.liftedBindings?.has(name)) {
    const liftedParam = params.liftedBindings.get(name)!
    return name === liftedParam
      ? null
      : { bucket: 'postPreamble', code: `const ${name} = ${liftedParam}` }
  }
  if (!(name in staticScope)) return null

  const accessed = params.narrowedUsePage?.get(name)
  const dynAlts = params.narrowedAlternatesParams?.get(name) ?? null
  const narrowed = accessed
    ? formatNarrowedPageLiteral(
        accessed,
        staticScope[name],
        dynamicRootPrefix,
        dynamicLocale,
        dynAlts,
      )
    : null
  const code = `const ${name} = ${narrowed ?? params.serializeFallback(name, staticScope[name], filePath)}`
  const readsPreamble =
    narrowed !== null &&
    ((dynamicRootPrefix && accessed?.has('rootPrefix')) ||
      (dynamicLocale && accessed?.has('locale')) ||
      Boolean(dynAlts && accessed?.has('alternates')))
  return { bucket: readsPreamble ? 'postPreamble' : 'static', code }
}
