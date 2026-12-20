import type { ComponentRenderBindings } from '../compiler/context.js'
import { buildModelValueRhs } from '../compiler/fallthrough/model.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { parseJsExpression } from '../utils/ast.js'
import { rewriteExpressionForRuntime } from '../utils/expr.js'
import { wrapNullishFallback } from './helpers/shared-transform.js'

const EVENT_RENAME_MAP: ReadonlyMap<string, string> = new Map([['$event', 'event']])

export function formatAttrSelectorLiteral(attrName: string, attrValue: string): string {
  const escapedCssVal = attrValue
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\d ')
    .replace(/\n/g, '\\a ')
  return JSON.stringify(`[${attrName}="${escapedCssVal}"]`)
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
): string {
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

  if (isBareIdentifier && !hasPrevent && !hasStop) {
    return `${elVar}.addEventListener(${JSON.stringify(eventName)}, ${handlerExpr}${opts})`
  }

  const bodyLines: string[] = []
  if (hasPrevent) bodyLines.push('event.preventDefault()')
  if (hasStop) bodyLines.push('event.stopPropagation()')

  if (isBareIdentifier) {
    bodyLines.push(`${handlerExpr}(event)`)
  } else {
    const finalCall = rewriteExpressionForRuntime(
      handlerExpr,
      computedNames,
      templateRefNames,
      staticSubs,
      localVars,
      EVENT_RENAME_MAP,
    )
    bodyLines.push(finalCall)
  }

  return `${elVar}.addEventListener(${JSON.stringify(eventName)}, (event) => { ${bodyLines.join('; ')} }${opts})`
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
  modifiers: readonly string[]
  isMultipleSelect?: boolean
  updateSuffix: string
  optionalChain: boolean
}): string {
  const {
    el,
    tag,
    inputType,
    valueExpr,
    assignLhs,
    modifiers,
    isMultipleSelect,
    updateSuffix,
    optionalChain,
  } = params
  const dot = optionalChain ? '?.' : '.'

  if (tag === 'input' && inputType === 'checkbox') {
    const rhsItem = buildModelValueRhs(modifiers, `${el}.value`, false)
    return `${el}${dot}addEventListener('change', () => { const __mv = ${valueExpr}; if (Array.isArray(__mv)) { const __iv = ${rhsItem}; ${assignLhs} = ${el}.checked ? (__mv.includes(__iv) ? __mv : [...__mv, __iv]) : __mv.filter((__x) => __x !== __iv) } else { ${assignLhs} = ${el}.checked }${updateSuffix} })`
  }
  if (tag === 'input' && inputType === 'radio') {
    const rhs = buildModelValueRhs(modifiers, `${el}.value`, false)
    return `${el}${dot}addEventListener('change', () => { if (${el}.checked) { ${assignLhs} = ${rhs}${updateSuffix} } })`
  }
  if (tag === 'select' && isMultipleSelect) {
    const itemRhs = buildModelValueRhs(modifiers, '__o.value', false)
    return `${el}${dot}addEventListener('change', () => { ${assignLhs} = Array.from(${el}.selectedOptions ?? [], (__o) => ${itemRhs})${updateSuffix} })`
  }
  if (tag === 'select') {
    const rhs = buildModelValueRhs(modifiers, `${el}.value`, false)
    return `${el}${dot}addEventListener('change', () => { ${assignLhs} = ${rhs}${updateSuffix} })`
  }
  const evtName = modifiers.includes('lazy') ? 'change' : 'input'
  const autoNumber = tag === 'input' && (inputType === 'number' || inputType === 'range')
  const rhs = buildModelValueRhs(modifiers, `${el}.value`, autoNumber)
  return `${el}${dot}addEventListener('${evtName}', () => { ${assignLhs} = ${rhs}${updateSuffix} })`
}

export const CLASS_HELPER_CODE = `function __toClass(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(__toClass).filter(Boolean).join(' ')
  if (typeof val === 'object') {
    return Object.entries(val).filter(([, v]) => Boolean(v)).map(([k]) => k).join(' ')
  }
  return ''
}`

export const STYLE_HELPER_CODE = `function __toStyle(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(__toStyle).filter(Boolean).join('; ')
  if (typeof val === 'object') {
    return Object.entries(val)
      .filter(([, v]) => v != null && v !== '' && v !== false)
      .map(([k, v]) => \`\${k.startsWith('--') ? k : k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: \${v}\`)
      .join('; ')
  }
  return ''
}`

export const BIND_ATTRS_HELPER_CODE = `function __bindAttrs(el, entries, baseClass, baseStyle) {
  const prev = el.__vba || new Set()
  const cur = new Set()
  for (const [k, v] of entries) {
    if (k === 'key' || !k || /[\\t\\n\\f\\r />"'=\\0]/.test(k)) continue
    if (k === 'class') {
      cur.add('class')
      const c = ((baseClass ? baseClass + ' ' : '') + __toClass(v)).trim()
      if (c) el.setAttribute('class', c)
      else el.removeAttribute('class')
    } else if (k === 'style') {
      cur.add('style')
      const s = ((baseStyle ? baseStyle + '; ' : '') + __toStyle(v)).trim()
      if (s) el.setAttribute('style', s)
      else el.removeAttribute('style')
      if (el.__vsh) el.style.display = 'none'
    } else if (v == null || v === false) {
      el.removeAttribute(k)
    } else {
      cur.add(k)
      el.setAttribute(k, v === true ? '' : String(v))
    }
  }
  for (const k of prev) {
    if (!cur.has(k)) {
      if (k === 'class') {
        if (baseClass) el.setAttribute('class', baseClass)
        else el.removeAttribute('class')
      } else if (k === 'style') {
        if (baseStyle) el.setAttribute('style', baseStyle)
        else el.removeAttribute('style')
        if (el.__vsh) el.style.display = 'none'
      } else {
        el.removeAttribute(k)
      }
    }
  }
  el.__vba = cur
}`

export const REPLACE_ANCHOR_HELPER_CODE = `function __replaceAnchor(host, frag) {
  if (host.tagName !== 'TEMPLATE') {
    host.replaceChildren(frag)
    return
  }
  if (host.__vn) {
    for (const n of host.__vn) n.parentNode?.removeChild(n)
  } else {
    let rem = Number(host.getAttribute?.('data-vn') || 0)
    while (rem > 0 && host.nextSibling) {
      const next = host.nextSibling
      next.parentNode?.removeChild(next)
      if (next.nodeType === 1) rem--
    }
  }
  const nodes = [...(frag.childNodes ?? frag.children ?? [])]
  host.__vn = nodes
  const parent = host.parentNode
  if (parent) parent.insertBefore(frag, host.nextSibling)
}`

export function allocateElementQueryLines(params: {
  analyzed: AnalyzedScript
  bindings: ComponentRenderBindings
  useSignalRuntime: boolean
  isRoot: boolean
  queryRoot: string
}): {
  queryLines: string[]
  usedQueryVarNames: Set<string>
  reservedUserNames: Set<string>
  templateRefElVarByKey: Map<string, string>
  resolveElVar: (name: string) => string
} {
  const { analyzed, bindings, useSignalRuntime, isRoot, queryRoot } = params
  const userTemplateRefByKey = new Map<string, string>()
  for (const tplRef of analyzed.templateRefs.values()) {
    userTemplateRefByKey.set(tplRef.refKey, tplRef.name)
  }

  const varRenames = new Map<string, string>()
  const templateRefElVarByKey = new Map<string, string>()
  const reservedUserNames = new Set<string>([
    ...analyzed.templateRefs.keys(),
    ...analyzed.refs.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.composableBindings,
    ...analyzed.props.map((p) => p.localName),
  ])
  const usedQueryVarNames = new Set<string>()
  const queryLines: string[] = []

  for (const [selectorKey, { varName, attrName, attrValue }] of bindings.elementVarBySelector) {
    if (!useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      const existingName = userTemplateRefByKey.get(attrValue)!
      if (existingName !== varName) varRenames.set(varName, existingName)
      continue
    }
    let finalVarName = varName
    if (
      useSignalRuntime &&
      (reservedUserNames.has(finalVarName) || usedQueryVarNames.has(finalVarName))
    ) {
      let candidate = `__${varName}`
      let idx = 2
      while (reservedUserNames.has(candidate) || usedQueryVarNames.has(candidate)) {
        candidate = `__${varName}${idx++}`
      }
      finalVarName = candidate
      varRenames.set(varName, finalVarName)
    }
    usedQueryVarNames.add(finalVarName)
    if (useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      templateRefElVarByKey.set(attrValue, finalVarName)
    }
    if (!isRoot && bindings.rootElementSelectors.has(selectorKey)) {
      queryLines.push(`const ${finalVarName} = root`)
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
