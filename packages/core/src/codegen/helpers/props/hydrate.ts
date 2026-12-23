import type { ChildInitCall } from '../../../compiler/variants/binding-types.js'
import type { DomHelperNames } from '../hygiene/index.js'

export type HydrateHelperName =
  | 'hydrateOnVisible'
  | 'hydrateOnIdle'
  | 'hydrateOnInteraction'
  | 'hydrateOnMediaQuery'

function pickSafeArrowParam(base: string, occupied?: ReadonlySet<string>): string {
  if (!occupied?.has(base)) return base
  let idx = 2
  while (occupied.has(`${base}${idx}`)) idx++
  return `${base}${idx}`
}

export function formatLazyChildInitCall(params: {
  child: ChildInitCall
  queryRoot: string
  compImportPrefix: string
  propsArg: string
  domHelpers?: DomHelperNames
  occupiedNames?: ReadonlySet<string>
  usedHydrateHelpers: Set<HydrateHelperName>
}): string {
  const { child, queryRoot, compImportPrefix, propsArg, domHelpers, occupiedNames } = params
  const strategy = child.hydrateStrategy!
  const elExpr = `${queryRoot}.querySelector('[data-c="${child.instanceId}"]')`
  const importPath = `${compImportPrefix}${child.componentKebab}.js`
  const modParam = pickSafeArrowParam('__m', occupiedNames)
  const elParam = pickSafeArrowParam('__el', occupiedNames)
  const loaderExpr = `() => import(${JSON.stringify(importPath)})`
  const initCb = `(${modParam}, ${elParam}) => ${modParam}.init${child.componentPascal}(${elParam}${propsArg})`

  if (strategy.kind === 'visible') {
    params.usedHydrateHelpers.add('hydrateOnVisible')
    const fn = domHelpers?.hydrateOnVisible ?? 'hydrateOnVisible'
    if (strategy.options && Object.keys(strategy.options).length > 0) {
      return `${fn}(${elExpr}, ${loaderExpr}, ${initCb}, ${JSON.stringify(strategy.options)})`
    }
    return `${fn}(${elExpr}, ${loaderExpr}, ${initCb})`
  }
  if (strategy.kind === 'idle') {
    params.usedHydrateHelpers.add('hydrateOnIdle')
    const fn = domHelpers?.hydrateOnIdle ?? 'hydrateOnIdle'
    if (strategy.maxTimeout !== undefined) {
      return `${fn}(${elExpr}, ${loaderExpr}, ${initCb}, ${strategy.maxTimeout})`
    }
    return `${fn}(${elExpr}, ${loaderExpr}, ${initCb})`
  }
  if (strategy.kind === 'interaction') {
    params.usedHydrateHelpers.add('hydrateOnInteraction')
    const fn = domHelpers?.hydrateOnInteraction ?? 'hydrateOnInteraction'
    return `${fn}(${elExpr}, ${loaderExpr}, ${initCb}, ${JSON.stringify(strategy.events)})`
  }
  params.usedHydrateHelpers.add('hydrateOnMediaQuery')
  const fn = domHelpers?.hydrateOnMediaQuery ?? 'hydrateOnMediaQuery'
  return `${fn}(${elExpr}, ${loaderExpr}, ${initCb}, ${JSON.stringify(strategy.query)})`
}

export function collectChildInitImports(
  childInits: readonly ChildInitCall[],
  compImportPrefix: string,
  topImports: string[],
  reservedNames?: ReadonlySet<string>,
): Map<string, string> {
  const importedChildAlias = new Map<string, string>()
  const usedInitFnNames = new Set<string>(reservedNames)
  for (const child of childInits) {
    if (child.hydrateStrategy) continue
    if (importedChildAlias.has(child.componentKebab)) continue
    const exportFn = `init${child.componentPascal}`
    let localFn = exportFn
    let suffix = 2
    while (usedInitFnNames.has(localFn)) localFn = `${exportFn}${suffix++}`
    usedInitFnNames.add(localFn)
    importedChildAlias.set(child.componentKebab, localFn)
    const importSpec = localFn === exportFn ? exportFn : `${exportFn} as ${localFn}`
    topImports.push(`import { ${importSpec} } from '${compImportPrefix}${child.componentKebab}.js'`)
  }
  return importedChildAlias
}

export function allocateChildHandles(
  childInits: readonly ChildInitCall[],
  reservedNames: ReadonlySet<string>,
  isRoot: boolean,
): Map<number, string> {
  const handles = new Map<number, string>()
  const used = new Set(reservedNames)
  let seq = 0
  childInits.forEach((child, index) => {
    const mustStop = !isRoot && child.returnsStop
    if (!mustStop && !child.runtimeProps.some((p) => p.isDynamic)) return
    let candidate = `__child${++seq}`
    while (used.has(candidate)) {
      candidate = `__child${++seq}`
    }
    used.add(candidate)
    handles.set(index, candidate)
  })
  return handles
}
