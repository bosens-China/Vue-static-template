import type { ComponentRenderBindings } from '../../compiler/context.js'
import type { LiftedI18nProp } from '../../compiler/routing/i18n-lift.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import type { PageI18nConfig } from '../../types.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import { keepsFalseAttrValue } from '../../utils/html.js'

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
  resolveUtilImportPath?: (specifier: string, importerFile?: string) => string | null
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
  i18n?: PageI18nConfig
  locale?: string
}

export interface JsCodegenResult {
  code: string
  usedNpmPackages: string[]
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  returnsStop?: boolean
  hasSecondParam?: boolean
}

export function buildClassHelperCode(fnName = '__toClass'): string {
  return `function ${fnName}(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(${fnName}).filter(Boolean).join(' ')
  if (typeof val === 'object') {
    return Object.entries(val).filter(([, v]) => Boolean(v)).map(([k]) => k).join(' ')
  }
  return ''
}`
}

export function buildStyleHelperCode(fnName = '__toStyle'): string {
  return `function ${fnName}(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(${fnName}).filter(Boolean).join('; ')
  if (typeof val === 'object') {
    return Object.entries(val)
      .filter(([, v]) => v != null && v !== '' && v !== false)
      .map(([k, v]) => \`\${k.startsWith('--') ? k : k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: \${v}\`)
      .join('; ')
  }
  return ''
}`
}

export function buildBindAttrsHelperCode(
  fnName = '__bindAttrs',
  toClassName = '__toClass',
  toStyleName = '__toStyle',
  mergeAttrName?: string,
): string {
  const merge = (name: 'class' | 'style', value: string): string =>
    mergeAttrName
      ? `if (slot) ${mergeAttrName}(el, '${name}', ${name === 'class' ? 'baseClass' : 'baseStyle'}, slot, ${value})
      else `
      : ''
  return `function ${fnName}(el, entries, baseClass, baseStyle${mergeAttrName ? ', slot' : ''}) {
  const prev = el.__vba || new Set()
  const cur = new Set()
  for (const [k, v] of entries) {
    if (k === 'key' || !k || /[\\t\\n\\f\\r />"'=\\0]/.test(k)) continue
    if (k === 'class') {
      cur.add('class')
      const c = ((baseClass ? baseClass + ' ' : '') + ${toClassName}(v)).trim()
      ${merge('class', `${toClassName}(v)`)}if (c) el.setAttribute('class', c)
      else el.removeAttribute('class')
    } else if (k === 'style') {
      cur.add('style')
      const s = ((baseStyle ? baseStyle + '; ' : '') + ${toStyleName}(v)).trim()
      ${merge('style', `${toStyleName}(v)`)}if (s) el.setAttribute('style', s)
      else el.removeAttribute('style')
      if (el.__vsh) el.style.display = 'none'
    } else if (v == null || (v === false && !/^(aria-|data-|contenteditable$|draggable$|spellcheck$)/i.test(k))) {
      el.removeAttribute(k)
    } else {
      cur.add(k)
      el.setAttribute(k, v === true ? '' : String(v))
    }
  }
  for (const k of prev) {
    if (!cur.has(k)) {
      if (k === 'class') {
        ${merge('class', "''")}if (baseClass) el.setAttribute('class', baseClass)
        else el.removeAttribute('class')
      } else if (k === 'style') {
        ${merge('style', "''")}if (baseStyle) el.setAttribute('style', baseStyle)
        else el.removeAttribute('style')
        if (el.__vsh) el.style.display = 'none'
      } else {
        el.removeAttribute(k)
      }
    }
  }
  el.__vba = cur
}`
}

/** Slot reserved for the owner of a dynamically mounted child; static layers count up from 1. */
export const MOUNT_OWNER_SLOT = 9

/** One root element, several `class`/`style` writers: each keeps its own slot so none erases another. */
export function buildMergeAttrHelperCode(fnName = '__mergeAttr'): string {
  return `function ${fnName}(el, name, base, slot, value) {
  const slots = ((el.__vma ??= {})[name] ??= [])
  slots[0] = base
  slots[slot] = value
  const next = slots.filter(Boolean).join(name === 'class' ? ' ' : '; ')
  if (next) el.setAttribute(name, next)
  else el.removeAttribute(name)
  if (name === 'style' && el.__vsh) el.style.display = 'none'
}`
}

export interface AttrWriteHelpers {
  toClass: string
  toStyle: string
  bindAttrs: string
  mergeAttr: string
}

export function buildClassWrite(
  el: string,
  base: string,
  expr: string,
  dh: AttrWriteHelpers,
  slot?: number,
): string {
  if (slot) {
    return `${dh.mergeAttr}(${el}, 'class', ${JSON.stringify(base)}, ${slot}, ${dh.toClass}(${expr}))`
  }
  const prefix = base ? `${JSON.stringify(base)} + ' ' + ` : ''
  return `{ const __c = (${prefix}${dh.toClass}(${expr})).trim(); if (__c) ${el}.setAttribute('class', __c); else ${el}.removeAttribute('class') }`
}

export function buildStyleWrite(
  el: string,
  base: string,
  expr: string,
  dh: AttrWriteHelpers,
  slot?: number,
): string {
  if (slot) {
    return `${dh.mergeAttr}(${el}, 'style', ${JSON.stringify(base)}, ${slot}, ${dh.toStyle}(${expr}))`
  }
  const prefix = base ? `${JSON.stringify(`${base}; `)} + ` : ''
  return `{ const __s = (${prefix}${dh.toStyle}(${expr})).trim(); if (__s) ${el}.setAttribute('style', __s); else ${el}.removeAttribute('style'); if (${el}.__vsh) ${el}.style.display = 'none' }`
}

export function buildSpreadWrite(
  el: string,
  base: { staticClass: string; staticStyle: string },
  entriesExpr: string,
  dh: AttrWriteHelpers,
  slot?: number,
): string {
  return `${dh.bindAttrs}(${el}, Object.entries(${entriesExpr}), ${JSON.stringify(base.staticClass)}, ${JSON.stringify(base.staticStyle)}${slot ? `, ${slot}` : ''})`
}

export function buildAttrWrite(el: string, name: string, expr: string, syncProp = ''): string {
  const key = JSON.stringify(name)
  const absent = keepsFalseAttrValue(name) ? '__v == null' : '__v == null || __v === false'
  return `{ const __v = ${expr}; if (${absent}) ${el}.removeAttribute(${key}); else ${el}.setAttribute(${key}, String(__v))${syncProp} }`
}

export function buildReplaceAnchorHelperCode(fnName = '__replaceAnchor'): string {
  return `function ${fnName}(host, frag) {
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
}

export const CLASS_HELPER_CODE = buildClassHelperCode()
export const STYLE_HELPER_CODE = buildStyleHelperCode()
export const BIND_ATTRS_HELPER_CODE = buildBindAttrsHelperCode()
export const REPLACE_ANCHOR_HELPER_CODE = buildReplaceAnchorHelperCode()

export function collectDomHelperBlocks(params: {
  bindings: ComponentRenderBindings
  domHelpers: {
    toClass: string
    toStyle: string
    bindAttrs: string
    mergeAttr: string
    replaceAnchor: string
  }
}): string[] {
  const { bindings, domHelpers: dh } = params
  const out: string[] = []
  if (bindings.needsClassHelper) out.push(buildClassHelperCode(dh.toClass))
  if (bindings.needsStyleHelper) out.push(buildStyleHelperCode(dh.toStyle))
  if (bindings.needsBindHelper) {
    const merge = bindings.needsMergeHelper ? dh.mergeAttr : undefined
    out.push(buildBindAttrsHelperCode(dh.bindAttrs, dh.toClass, dh.toStyle, merge))
  }
  if (bindings.needsMergeHelper) out.push(buildMergeAttrHelperCode(dh.mergeAttr))
  if (bindings.needsAnchorHelper) out.push(buildReplaceAnchorHelperCode(dh.replaceAnchor))
  return out
}
