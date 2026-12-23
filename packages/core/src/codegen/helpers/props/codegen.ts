import type { ComponentRenderBindings } from '../../../compiler/context.js'
import type { ChildInitCall } from '../../../compiler/variants/binding-types.js'
import type { AnalyzedScript, PropDefInfo } from '../../../sfc/analyze-script.js'
import {
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  parseJsExpression,
  parseScriptAst,
  stripTsExpressionForEval,
} from '../../../utils/ast.js'
import { toCamelCase, toEmitCallbackName } from '../../../utils/html.js'
import type { IdentifierAllocator } from '../hygiene/index.js'
import {
  buildTraverseHelperCode,
  collectShallowSafeRefNames,
  formatPropAccess,
  formatPropKeyExpr,
  formatPropWithDefault,
  rewritePropExprForSignal,
} from './index.js'

export function formatPropDerivedInitExpr(
  rawExpr: string,
  useSignalPropBox: boolean,
  propSignalMap: ReadonlyMap<string, string>,
): string {
  let stripped = rawExpr
  try {
    stripped = stripTsExpressionForEval(rawExpr, parseJsExpression(rawExpr).expr)
  } catch {
    // Keep original expression if stripping fails
  }
  return useSignalPropBox ? rewritePropExprForSignal(stripped, propSignalMap) : stripped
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

export function allocateChildHandles(
  childInits: readonly ChildInitCall[],
  reservedNames: ReadonlySet<string>,
): Map<number, string> {
  const handles = new Map<number, string>()
  const used = new Set(reservedNames)
  let seq = 0
  childInits.forEach((child, index) => {
    if (!child.runtimeProps.some((p) => p.isDynamic)) return
    let candidate = `__child${++seq}`
    while (used.has(candidate)) {
      candidate = `__child${++seq}`
    }
    used.add(candidate)
    handles.set(index, candidate)
  })
  return handles
}

export interface ChildInitCodegenResult {
  childHandleDecls: string[]
  childInitLines: string[]
  childSyncLines: string[]
  traverseHelperCode: string | null
  usesWatch: boolean
  usesEffect: boolean
  usesSafeMount: boolean
}

export function buildChildInitAndSyncLines(params: {
  childInits: readonly ChildInitCall[]
  importedChildAlias: ReadonlyMap<string, string>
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
  safeMountFnName?: string
}): ChildInitCodegenResult {
  const { childInits, importedChildAlias, queryRoot, useSignalRuntime, analyzed } = params
  const { allocator, refUpdateFnMap, childHandleMap } = params
  const {
    unrefFnName = 'unref',
    effectFnName = 'effect',
    watchFnName = 'watch',
    safeMountFnName = 'safeMount',
  } = params
  const childHandleDecls: string[] = []
  const childInitLines: string[] = []
  const childSyncLines: string[] = []
  let traverseFnName: string | null = null
  let usesWatch = false
  let usesEffect = false
  const usesSafeMount = childInits.length >= 2

  const primitiveRefs = useSignalRuntime ? collectShallowSafeRefNames(analyzed) : new Set<string>()

  childInits.forEach((child, index) => {
    const entries: string[] = []
    for (const rp of child.runtimeProps) {
      const k = formatPropKeyExpr(rp.key)
      entries.push(k === rp.expr ? k : `${k}: ${rp.expr}`)
    }
    const handlersByCallback = new Map<string, string[]>()
    for (const cb of child.eventCallbacks) {
      let expr = cb.handlerExpr
      if (cb.modelTargetVar && !useSignalRuntime) {
        const updateFn = refUpdateFnMap?.get(cb.modelTargetVar)
        if (updateFn && expr.endsWith(' }')) {
          expr = `${expr.slice(0, -2)}; ${updateFn}() }`
        }
      }
      const list = handlersByCallback.get(cb.callbackName) ?? []
      list.push(expr)
      handlersByCallback.set(cb.callbackName, list)
    }
    for (const [cbName, handlers] of handlersByCallback) {
      const merged =
        handlers.length === 1
          ? handlers[0]!
          : `(...__args) => { ${handlers.map((h) => `(${h})(...__args)`).join('; ')} }`
      entries.push(`${cbName}: ${merged}`)
    }

    const propsArg = entries.length > 0 ? `, { ${entries.join(', ')} }` : ''
    const initFn = importedChildAlias.get(child.componentKebab) ?? `init${child.componentPascal}`
    const rawCall = `${initFn}(${queryRoot}.querySelector('[data-c="${child.instanceId}"]')${propsArg})`
    const escapedPascal = child.componentPascal.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const callExpr = usesSafeMount
      ? `${safeMountFnName}('${escapedPascal}', () => ${rawCall})`
      : rawCall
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
          if (!traverseFnName) {
            traverseFnName = allocator ? allocator.allocate('__traverse') : '__traverse'
          }
          const initFlag = allocator
            ? allocator.allocateNumbered('__init')
            : `__initP${childSyncLines.length + 1}`
          usesEffect = true
          childSyncLines.push(
            `let ${initFlag} = true\n${effectFnName}(() => {\n  const __v = ${traverseFnName}(${rp.expr})\n  if (${initFlag}) { ${initFlag} = false; return }\n  ${handleVar}?.update({ ${formatPropKeyExpr(rp.key)}: __v })\n})`,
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
    traverseHelperCode: traverseFnName ? buildTraverseHelperCode(traverseFnName) : null,
    usesWatch,
    usesEffect,
    usesSafeMount,
  }
}

export function buildSignalPropPreamble(params: {
  analyzed: AnalyzedScript
  activeReactiveProps: readonly PropDefInfo[]
  runtimePropNames: ReadonlySet<string>
  propSignalMap: ReadonlyMap<string, string>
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
  const lines: string[] = []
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
  refUpdateFnMap?: ReadonlyMap<string, string>
}): string {
  const { activeReactiveProps, useSignalRuntime, propSignalMap, refUpdateFnMap } = params
  if (activeReactiveProps.length === 0) return ''

  const clauses: string[] = []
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
