import type { ComponentRenderBindings } from '../compiler/context.js'
import {
  buildModelAssignStmt,
  buildModelValueRhs,
  type ModelMemberTarget,
} from '../compiler/fallthrough/model.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { normalizeEventHandlerExpr, parseJsExpression } from '../utils/ast.js'
import { computedGetterName, rewriteExpressionForRuntime } from '../utils/expr.js'
import type { IdentifierAllocator } from './helpers/hygiene/index.js'
import {
  collectAssignedRefsInExpr,
  rewriteEmitCallInExpr,
  wrapNullishFallback,
} from './helpers/shared-transform.js'

export function formatAttrSelectorLiteral(attrName: string, attrValue: string): string {
  const escapedCssVal = attrValue
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\d ')
    .replace(/\n/g, '\\a ')
  return JSON.stringify(`[${attrName}="${escapedCssVal}"]`)
}

export function buildComputedRenameMap(
  computedNames: ReadonlySet<string>,
  computedGetterMap?: ReadonlyMap<string, string>,
  extraRenames?: ReadonlyMap<string, string>,
): Map<string, string> | undefined {
  let out: Map<string, string> | undefined
  if (extraRenames && extraRenames.size > 0) {
    out = new Map(extraRenames)
  }
  if (computedGetterMap) {
    for (const comp of computedNames) {
      const getter = computedGetterMap.get(comp)
      if (getter && getter !== computedGetterName(comp)) {
        if (!out) out = new Map()
        out.set(comp, `${getter}()`)
      }
    }
  }
  return out
}

export function buildEventListenerStatement(
  elVar: string,
  eventName: string,
  handlerExpr: string,
  modifiers: string[],
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = new Set(),
  eventParamName = 'event',
  computedGetterMap?: ReadonlyMap<string, string>,
  refUpdateOptions?: {
    refUpdateFnMap: ReadonlyMap<string, string>
    mutatedRefsOut?: Set<string>
  },
  emitVarName: string | null = null,
  emitCallbackMap?: ReadonlyMap<string, string>,
  batchFnName?: string,
): string {
  handlerExpr = normalizeEventHandlerExpr(handlerExpr)
  let safeEventParam = eventParamName
  if (localVars.has(safeEventParam)) {
    let idx = 1
    while (localVars.has(`__evt${idx}`) || handlerExpr.includes(`__evt${idx}`)) idx++
    safeEventParam = `__evt${idx}`
  }
  const hasPrevent = modifiers.includes('prevent')
  const hasStop = modifiers.includes('stop')
  const hasOnce = modifiers.includes('once')
  const opts = hasOnce ? ', { once: true }' : ''

  let isBareIdentifier = false
  try {
    const { expr: parsed } = parseJsExpression(handlerExpr)
    isBareIdentifier = parsed.type === 'Identifier' || parsed.type === 'MemberExpression'
  } catch {
    isBareIdentifier = false
  }

  if (isBareIdentifier && !hasPrevent && !hasStop && !batchFnName) {
    return `${elVar}.addEventListener(${JSON.stringify(eventName)}, ${handlerExpr}${opts})`
  }

  const modLines: string[] = []
  if (hasPrevent) modLines.push(`${safeEventParam}.preventDefault()`)
  if (hasStop) modLines.push(`${safeEventParam}.stopPropagation()`)

  const actionLines: string[] = []
  if (isBareIdentifier) {
    actionLines.push(`${handlerExpr}(${safeEventParam})`)
  } else {
    const renames = buildComputedRenameMap(
      computedNames,
      computedGetterMap,
      new Map([['$event', safeEventParam]]),
    )
    const finalCall = rewriteEmitCallInExpr(
      rewriteExpressionForRuntime(
        handlerExpr,
        computedNames,
        templateRefNames,
        staticSubs,
        localVars,
        renames,
      ),
      emitVarName,
      localVars,
      emitCallbackMap,
    )
    actionLines.push(finalCall)
    if (refUpdateOptions && refUpdateOptions.refUpdateFnMap.size > 0) {
      const assigned = collectAssignedRefsInExpr(
        handlerExpr,
        new Set(refUpdateOptions.refUpdateFnMap.keys()),
        localVars,
      )
      for (const rName of assigned) {
        refUpdateOptions.mutatedRefsOut?.add(rName)
        const fn = refUpdateOptions.refUpdateFnMap.get(rName)
        if (fn && !actionLines.includes(`${fn}()`)) actionLines.push(`${fn}()`)
      }
    }
  }

  if (batchFnName) {
    const batched = `${batchFnName}(() => { ${actionLines.join('; ')} })`
    const body = modLines.length > 0 ? `{ ${modLines.join('; ')}; ${batched} }` : batched
    return `${elVar}.addEventListener(${JSON.stringify(eventName)}, (${safeEventParam}) => ${body}${opts})`
  }
  const bodyLines = [...modLines, ...actionLines]
  return `${elVar}.addEventListener(${JSON.stringify(eventName)}, (${safeEventParam}) => { ${bodyLines.join('; ')} }${opts})`
}

export function buildNativeModelSyncLine(params: {
  el: string
  tag: string
  inputType: string
  valueExpr: string
  isMultipleSelect?: boolean
  guardEl: boolean
}): string {
  const { el, tag, inputType, valueExpr, isMultipleSelect, guardEl } = params
  const prefix = guardEl ? `if (${el}) ` : ''
  if (tag === 'input' && inputType === 'checkbox') {
    return `${prefix}{ const __mv = ${valueExpr}; ${el}.checked = Array.isArray(__mv) ? __mv.some((__x) => __x != null && String(__x) === ${el}.value) : Boolean(__mv) }`
  }
  if (tag === 'input' && inputType === 'radio') {
    return `${prefix}${el}.checked = ${el}.value === String(${wrapNullishFallback(valueExpr, "''")})`
  }
  if (tag === 'select' && isMultipleSelect) {
    return `${prefix}{ const __mv = ${valueExpr}; const __set = new Set(Array.isArray(__mv) ? __mv.map((__x) => String(__x ?? '')) : []); for (const __o of ${el}.options ?? []) __o.selected = __set.has(__o.value) }`
  }
  const safeVal = wrapNullishFallback(valueExpr, "''")
  return guardEl
    ? `if (${el} && ${el}.value !== String(${safeVal})) ${el}.value = String(${safeVal})`
    : `${el}.value = String(${safeVal})`
}

export function buildNativeModelListenerLine(params: {
  el: string
  tag: string
  inputType: string
  valueExpr: string
  assignLhs: string
  safeRefMember?: ModelMemberTarget
  isRefFn?: string
  modifiers: readonly string[]
  isMultipleSelect?: boolean
  updateSuffix: string
  optionalChain: boolean
}): string {
  const { el, tag, inputType, valueExpr, assignLhs, safeRefMember, isRefFn } = params
  const { modifiers, isMultipleSelect, updateSuffix, optionalChain } = params
  const dot = optionalChain ? '?.' : '.'
  const set = (rhsExpr: string): string =>
    buildModelAssignStmt(assignLhs, rhsExpr, safeRefMember, isRefFn)

  if (tag === 'input' && inputType === 'checkbox') {
    const rhsItem = buildModelValueRhs(modifiers, `${el}.value`, false)
    const arrNext = `${el}.checked ? (__mv.includes(__iv) ? __mv : [...__mv, __iv]) : __mv.filter((__x) => __x !== __iv)`
    return `${el}${dot}addEventListener('change', () => { const __mv = ${valueExpr}; if (Array.isArray(__mv)) { const __iv = ${rhsItem}; ${set(arrNext)} } else { ${set(`${el}.checked`)} }${updateSuffix} })`
  }
  if (tag === 'input' && inputType === 'radio') {
    const rhs = buildModelValueRhs(modifiers, `${el}.value`, false)
    return `${el}${dot}addEventListener('change', () => { if (${el}.checked) { ${set(rhs)}${updateSuffix} } })`
  }
  if (tag === 'select' && isMultipleSelect) {
    const itemRhs = buildModelValueRhs(modifiers, '__o.value', false)
    return `${el}${dot}addEventListener('change', () => { ${set(`Array.from(${el}.selectedOptions ?? [], (__o) => ${itemRhs})`)}${updateSuffix} })`
  }
  if (tag === 'select') {
    const rhs = buildModelValueRhs(modifiers, `${el}.value`, false)
    return `${el}${dot}addEventListener('change', () => { ${set(rhs)}${updateSuffix} })`
  }
  const evtName = modifiers.includes('lazy') ? 'change' : 'input'
  const autoNumber = tag === 'input' && (inputType === 'number' || inputType === 'range')
  const rhs = buildModelValueRhs(modifiers, `${el}.value`, autoNumber)
  return `${el}${dot}addEventListener('${evtName}', () => { ${set(rhs)}${updateSuffix} })`
}

export {
  BIND_ATTRS_HELPER_CODE,
  CLASS_HELPER_CODE,
  REPLACE_ANCHOR_HELPER_CODE,
  STYLE_HELPER_CODE,
  buildBindAttrsHelperCode,
  buildClassHelperCode,
  buildReplaceAnchorHelperCode,
  buildStyleHelperCode,
  collectDomHelperBlocks,
} from './helpers/dom-templates.js'

export function allocateElementQueryLines(params: {
  analyzed: AnalyzedScript
  bindings: ComponentRenderBindings
  useSignalRuntime: boolean
  isRoot: boolean
  queryRoot: string
  allocator?: IdentifierAllocator
}): {
  queryLines: string[]
  usedQueryVarNames: Set<string>
  reservedUserNames: Set<string>
  templateRefElVarByKey: Map<string, string>
  resolveElVar: (name: string) => string
} {
  const { analyzed, bindings, useSignalRuntime, isRoot, queryRoot, allocator } = params
  const userTemplateRefByKey = new Map<string, string>()
  for (const tplRef of analyzed.templateRefs.values()) {
    if (!tplRef.dynamic) userTemplateRefByKey.set(tplRef.refKey, tplRef.name)
  }

  const varRenames = new Map<string, string>()
  const templateRefElVarByKey = new Map<string, string>()
  const reservedUserNames = new Set<string>([
    ...(analyzed.hygiene?.declared ?? []),
    ...analyzed.templateRefs.keys(),
    ...analyzed.refs.keys(),
    ...analyzed.models.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.composableBindings,
    ...analyzed.props.map((p) => p.localName),
  ])
  if (!isRoot) reservedUserNames.add(queryRoot)

  const usedQueryVarNames = new Set<string>()
  const queryLines: string[] = []

  const isNameTaken = (name: string): boolean =>
    reservedUserNames.has(name) || usedQueryVarNames.has(name) || Boolean(allocator?.isTaken(name))

  for (const [selectorKey, { varName, attrName, attrValue }] of bindings.elementVarBySelector) {
    if (!useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      const existingName = userTemplateRefByKey.get(attrValue)!
      if (existingName !== varName) varRenames.set(varName, existingName)
      allocator?.reserve(existingName)
      continue
    }
    let finalVarName = varName
    if (isNameTaken(finalVarName)) {
      if (allocator) {
        finalVarName = allocator.allocate(varName, 'underscore')
      } else {
        let candidate = `__${varName}`
        let idx = 2
        while (isNameTaken(candidate)) candidate = `__${varName}${idx++}`
        finalVarName = candidate
      }
      varRenames.set(varName, finalVarName)
    } else {
      allocator?.reserve(finalVarName)
    }
    usedQueryVarNames.add(finalVarName)
    if (useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      templateRefElVarByKey.set(attrValue, finalVarName)
    }
    if (!isRoot && bindings.rootElementSelectors.has(selectorKey)) {
      queryLines.push(`const ${finalVarName} = ${queryRoot}`)
    } else {
      const selectorLit = formatAttrSelectorLiteral(attrName, attrValue)
      queryLines.push(`const ${finalVarName} = ${queryRoot}.querySelector(${selectorLit})`)
    }
  }

  return {
    queryLines,
    usedQueryVarNames,
    reservedUserNames,
    templateRefElVarByKey,
    resolveElVar: (name: string): string => varRenames.get(name) ?? name,
  }
}
