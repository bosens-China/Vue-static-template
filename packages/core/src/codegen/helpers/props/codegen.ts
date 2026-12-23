import { refUpdateFnName } from '../../ref-deps.js'
import type { ComponentRenderBindings } from '../../../compiler/context.js'
import type { ChildInitCall } from '../../../compiler/variants/binding-types.js'
import type { AnalyzedScript, PropDefInfo } from '../../../sfc/analyze-script.js'
import {
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  parseScriptAst,
} from '../../../utils/ast.js'
import { toCamelCase, toEmitCallbackName } from '../../../utils/html.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import {
  allocateChildHandles,
  collectChildInitImports,
  formatLazyChildInitCall,
  type HydrateHelperName,
} from './hydrate.js'
export { allocateChildHandles, collectChildInitImports }
import {
  buildModelPreambleLines,
  buildModelUpdateClauses,
  type ModelBoxInfo,
} from './model-codegen.js'
export { buildModelBoxMap, type ModelBoxInfo } from './model-codegen.js'

import {
  formatChildEventCallbackEntries,
  formatRuntimePropEntries,
  planBatchedChildInits,
} from './batch-init.js'
import {
  buildTraverseHelperCode,
  collectShallowSafeRefNames,
  formatPropAccess,
  formatPropDerivedInitExpr,
  formatPropKeyExpr,
  formatPropWithDefault,
  rewritePropExprForSignal,
} from './index.js'
export { formatPropDerivedInitExpr }

export function addBindingReferencedIds(
  bindings: ComponentRenderBindings,
  analyzed: AnalyzedScript,
  runtimePropNames: ReadonlySet<string>,
  out: Set<string>,
  dynamicFnLines: readonly string[] = [],
): void {
  const add = (expr: string): void => {
    for (const id of extractFreeIdentifiers(expr)) out.add(id)
  }
  for (const b of bindings.textBindings) add(b.expr)
  for (const b of bindings.htmlBindings) add(b.expr)
  for (const b of bindings.attrBindings) add(b.expr)
  for (const b of bindings.showBindings) add(b.expr)
  for (const b of bindings.modelBindings) {
    add(b.valueExpr)
    add(b.assignLhs)
  }
  for (const b of bindings.eventBindings) add(b.handlerExpr)
  for (const fnCode of dynamicFnLines) {
    const parsed = parseScriptAst(fnCode)
    if (!parsed.error) collectFreeIdentifiersFromNode(parsed.program, undefined, out)
  }
  for (const c of bindings.childInits) {
    for (const rp of c.runtimeProps) add(rp.expr)
    for (const cb of c.eventCallbacks) add(cb.handlerExpr)
  }
  for (const prop of analyzed.props) {
    if (runtimePropNames.has(prop.localName) && prop.defaultExpr) add(prop.defaultExpr)
  }
}

export function expandPropDerivedReferencedIds(
  propDerivedConsts: ReadonlyMap<string, string>,
  out: Set<string>,
): void {
  if (propDerivedConsts.size === 0) return
  const expanded = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const [constName, initExpr] of propDerivedConsts) {
      if (expanded.has(constName) || !out.has(constName)) continue
      expanded.add(constName)
      for (const id of extractFreeIdentifiers(initExpr)) {
        if (!out.has(id)) {
          out.add(id)
          changed = true
        }
      }
    }
  }
}

export function planPropUpdates(
  analyzed: AnalyzedScript,
  allocator: IdentifierAllocator,
): Map<string, string> {
  const plan = new Map<string, string>()
  if (!analyzed.useSignalRuntime) {
    for (const name of [...analyzed.refs.keys(), ...analyzed.reactivePropNames]) {
      plan.set(name, allocator.allocate(refUpdateFnName(name)))
    }
  }
  return plan
}

export function createPropTraversal(allocator: IdentifierAllocator) {
  let name: string | undefined
  return {
    read(expr: string): string {
      name ??= allocator.allocate('__traverse')
      return `${name}(${expr})`
    },
    emit(helpers: string[]): void {
      if (name) helpers.push(buildTraverseHelperCode(name))
    },
  }
}

export interface ChildInitCodegenResult {
  childHandleDecls: string[]
  childInitLines: string[]
  childSyncLines: string[]
  usesWatch: boolean
  usesEffect: boolean
  usesSafeMount: boolean
  usedHydrateHelpers: Set<HydrateHelperName>
}

export function buildChildInitAndSyncLines(params: {
  childInits: readonly ChildInitCall[]
  importedChildAlias: ReadonlyMap<string, string>
  traverseProp: (expr: string) => string
  compImportPrefix?: string
  queryRoot: string
  useSignalRuntime: boolean
  analyzed?: AnalyzedScript
  allocator?: IdentifierAllocator
  refUpdateFnMap?: ReadonlyMap<string, string>
  childHandleMap: ReadonlyMap<number, string>
  refFnName?: string
  unrefFnName?: string
  effectFnName?: string
  watchFnName?: string
  domHelpers?: DomHelperNames
}): ChildInitCodegenResult {
  const { childInits, importedChildAlias, queryRoot, useSignalRuntime, analyzed } = params
  const { allocator, refUpdateFnMap, childHandleMap, domHelpers } = params
  const compImportPrefix = params.compImportPrefix ?? '../components/'
  const { unrefFnName = 'unref', effectFnName = 'effect', watchFnName = 'watch' } = params
  const safeMountFnName = domHelpers?.safeMount ?? 'safeMount'
  const childHandleDecls: string[] = []
  const childInitLines: string[] = []
  const childSyncLines: string[] = []
  const usedHydrateHelpers = new Set<HydrateHelperName>()
  let usesWatch = false
  let usesEffect = false
  const eagerCount = childInits.filter((c) => !c.hydrateStrategy).length
  const usesSafeMount = childInits.length >= 2 && eagerCount >= 1
  const occupiedNames = analyzed?.hygiene?.allUsed

  const primitiveRefs = useSignalRuntime ? collectShallowSafeRefNames(analyzed) : new Set<string>()
  const batchPlan = planBatchedChildInits({
    childInits,
    importedChildAlias,
    queryRoot,
    usesSafeMount,
    safeMountFnName,
    childHandleMap,
    allocator,
  })

  childInits.forEach((child, index) => {
    const batchLines = batchPlan.batchBlockByFirstIndex.get(index)
    if (batchLines) return void childInitLines.push(...batchLines)
    if (batchPlan.batchedIndices.has(index)) return
    const entries = [
      ...formatRuntimePropEntries(child.runtimeProps),
      ...formatChildEventCallbackEntries(child.eventCallbacks, useSignalRuntime, refUpdateFnMap),
    ]

    const propsArg = entries.length > 0 ? `, { ${entries.join(', ')} }` : ''
    let callExpr: string
    if (child.hydrateStrategy) {
      callExpr = formatLazyChildInitCall({
        child,
        queryRoot,
        compImportPrefix,
        propsArg,
        domHelpers,
        occupiedNames,
        usedHydrateHelpers,
      })
    } else {
      const initFn = importedChildAlias.get(child.componentKebab) ?? `init${child.componentPascal}`
      const rawCall = `${initFn}(${queryRoot}.querySelector('[data-c="${child.instanceId}"]')${propsArg})`
      const escapedPascal = child.componentPascal.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
      callExpr = usesSafeMount
        ? `${safeMountFnName}('${escapedPascal}', () => ${rawCall})`
        : rawCall
    }
    const handleVar = childHandleMap.get(index)

    if (!handleVar) {
      childInitLines.push(callExpr)
      return
    }

    if (useSignalRuntime) {
      childInitLines.push(`const ${handleVar} = ${callExpr}`)
      for (const rp of child.runtimeProps) {
        if (!rp.isDynamic) continue
        const unrefMatch =
          rp.expr.startsWith(`${unrefFnName}(`) && rp.expr.endsWith(')')
            ? rp.expr.slice(unrefFnName.length + 1, -1).trim()
            : null
        if (unrefMatch && primitiveRefs.has(unrefMatch)) {
          usesWatch = true
          childSyncLines.push(
            `${watchFnName}(() => ${rp.expr}, (__v) => { ${handleVar}?.update({ ${formatPropKeyExpr(rp.key)}: __v }) }, { flush: 'sync' })`,
          )
        } else {
          const initFlag = allocator
            ? allocator.allocateNumbered('__init')
            : `__initP${childSyncLines.length + 1}`
          usesEffect = true
          childSyncLines.push(
            `let ${initFlag} = true\n${effectFnName}(() => {\n  const __v = ${params.traverseProp(rp.expr)}\n  if (${initFlag}) { ${initFlag} = false; return }\n  ${handleVar}?.update({ ${formatPropKeyExpr(rp.key)}: __v })\n})`,
          )
        }
      }
    } else {
      childHandleDecls.push(`let ${handleVar}`)
      childInitLines.push(`${handleVar} = ${callExpr}`)
    }
  })

  return {
    childHandleDecls,
    childInitLines,
    childSyncLines,
    usesWatch,
    usesEffect,
    usesSafeMount,
    usedHydrateHelpers,
  }
}

export function buildSignalPropPreamble(params: {
  analyzed: AnalyzedScript
  activeReactiveProps: readonly PropDefInfo[]
  runtimePropNames: ReadonlySet<string>
  propSignalMap: ReadonlyMap<string, string>
  modelBoxMap?: ReadonlyMap<string, ModelBoxInfo>
  takenNames: ReadonlySet<string>
  refFnName?: string
  implicitRootPrefixParam?: string | null
}): { propsParamName: string; preambleCode: string } {
  const { analyzed, activeReactiveProps, runtimePropNames, propSignalMap, takenNames } = params
  const { refFnName = 'ref' } = params
  let propsParamName = '__props'
  let idx = 2
  while (takenNames.has(propsParamName)) propsParamName = `__props${idx++}`

  const activeLocalSet = new Set(activeReactiveProps.map((p) => p.localName))
  const lines: string[] = [
    ...buildModelPreambleLines(params.modelBoxMap, propsParamName, refFnName),
  ]
  const pendingStatic: string[] = []
  const seenDeclared = new Set<string>()
  const flushStatic = (): void => {
    if (pendingStatic.length === 0) return
    lines.push(`const { ${pendingStatic.join(', ')} } = ${propsParamName}`)
    pendingStatic.length = 0
  }

  for (const prop of analyzed.props) {
    if (!runtimePropNames.has(prop.localName) || seenDeclared.has(prop.localName)) continue
    seenDeclared.add(prop.localName)
    const wireKey = toCamelCase(prop.propName)
    const rewrittenDefault =
      prop.defaultExpr !== null ? rewritePropExprForSignal(prop.defaultExpr, propSignalMap) : null
    if (activeLocalSet.has(prop.localName)) {
      const sigName = propSignalMap.get(prop.localName)
      if (!sigName) continue
      flushStatic()
      const access = formatPropAccess(propsParamName, wireKey)
      lines.push(
        `const ${sigName} = ${refFnName}(${formatPropWithDefault(access, rewrittenDefault)})`,
      )
    } else {
      const def = rewrittenDefault !== null ? ` = ${rewrittenDefault}` : ''
      pendingStatic.push(
        wireKey === prop.localName
          ? `${prop.localName}${def}`
          : `${formatPropKeyExpr(wireKey)}: ${prop.localName}${def}`,
      )
    }
  }
  for (const evt of analyzed.emitEvents) {
    const cbName = toEmitCallbackName(evt)
    if (seenDeclared.has(cbName)) continue
    seenDeclared.add(cbName)
    const alias = analyzed.hygiene?.emitCallbackMap.get(cbName)
    pendingStatic.push(alias && alias !== cbName ? `${cbName}: ${alias}` : cbName)
  }
  const impRp = params.implicitRootPrefixParam
  if (impRp && !seenDeclared.has('rootPrefix')) {
    pendingStatic.push(impRp === 'rootPrefix' ? `rootPrefix = './'` : `rootPrefix: ${impRp} = './'`)
  }
  flushStatic()

  return { propsParamName, preambleCode: lines.join('\n') }
}

export function buildChildSecondParam(params: {
  analyzed: AnalyzedScript
  runtimePropNames: ReadonlySet<string>
  useSignalPropBox: boolean
  propsParamName: string
  implicitRootPrefixParam?: string | null
}): string {
  const { analyzed, runtimePropNames, useSignalPropBox, propsParamName } = params
  if (useSignalPropBox) return `, ${propsParamName} = {}`

  const entries: string[] = []
  const seen = new Set<string>()
  for (const prop of analyzed.props) {
    if (runtimePropNames.has(prop.localName)) {
      const wireKey = toCamelCase(prop.propName)
      const def = prop.defaultExpr ? ` = ${prop.defaultExpr}` : ''
      entries.push(
        wireKey === prop.localName
          ? `${prop.localName}${def}`
          : `${formatPropKeyExpr(wireKey)}: ${prop.localName}${def}`,
      )
      seen.add(prop.localName)
    }
  }
  for (const evt of analyzed.emitEvents) {
    const cbName = toEmitCallbackName(evt)
    if (seen.has(cbName)) continue
    seen.add(cbName)
    const alias = analyzed.hygiene?.emitCallbackMap.get(cbName)
    entries.push(alias && alias !== cbName ? `${cbName}: ${alias}` : cbName)
  }
  const impRp = params.implicitRootPrefixParam
  if (impRp && !seen.has('rootPrefix')) {
    entries.push(impRp === 'rootPrefix' ? `rootPrefix = './'` : `rootPrefix: ${impRp} = './'`)
  }
  return entries.length > 0 ? `, { ${entries.join(', ')} } = {}` : ''
}

export function buildChildUpdateReturnBlock(params: {
  activeReactiveProps: readonly PropDefInfo[]
  useSignalRuntime: boolean
  propSignalMap: ReadonlyMap<string, string>
  modelBoxMap?: ReadonlyMap<string, ModelBoxInfo>
  refUpdateFnMap?: ReadonlyMap<string, string>
}): string {
  const { activeReactiveProps, useSignalRuntime, propSignalMap, modelBoxMap, refUpdateFnMap } =
    params
  if (activeReactiveProps.length === 0 && !modelBoxMap?.size) return ''

  const clauses: string[] = [...buildModelUpdateClauses(modelBoxMap)]
  for (const prop of activeReactiveProps) {
    const wireKey = toCamelCase(prop.propName)
    const access = formatPropAccess('__next', wireKey)
    const effectiveDefault =
      useSignalRuntime && prop.defaultExpr !== null
        ? rewritePropExprForSignal(prop.defaultExpr, propSignalMap)
        : prop.defaultExpr
    const resolved = formatPropWithDefault(access, effectiveDefault)
    if (useSignalRuntime) {
      const sigName = propSignalMap.get(prop.localName)
      if (!sigName) continue
      clauses.push(
        `    if (${JSON.stringify(wireKey)} in __next) {\n      ${sigName}.value = ${resolved}\n    }`,
      )
    } else {
      const updateFn = refUpdateFnMap?.get(prop.localName)
      const updateSuffix = updateFn ? `; ${updateFn}()` : ''
      clauses.push(
        `    if (${JSON.stringify(wireKey)} in __next) {\n      const __v = ${resolved}\n      if ((typeof __v === 'object' && __v !== null) || !Object.is(${prop.localName}, __v)) { ${prop.localName} = __v${updateSuffix} }\n    }`,
      )
    }
  }
  if (clauses.length === 0) return ''
  return `return {\n  update(__next) {\n${clauses.join('\n')}\n  },\n}`
}
