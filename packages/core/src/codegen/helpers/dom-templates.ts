import type { ComponentRenderBindings } from '../../compiler/context.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'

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
  emitMountTemplateHtml?: string
}

export interface JsCodegenResult {
  code: string
  usedNpmPackages: string[]
  needsRootPrefix?: boolean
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
): string {
  return `function ${fnName}(el, entries, baseClass, baseStyle) {
  const prev = el.__vba || new Set()
  const cur = new Set()
  for (const [k, v] of entries) {
    if (k === 'key' || !k || /[\\t\\n\\f\\r />"'=\\0]/.test(k)) continue
    if (k === 'class') {
      cur.add('class')
      const c = ((baseClass ? baseClass + ' ' : '') + ${toClassName}(v)).trim()
      if (c) el.setAttribute('class', c)
      else el.removeAttribute('class')
    } else if (k === 'style') {
      cur.add('style')
      const s = ((baseStyle ? baseStyle + '; ' : '') + ${toStyleName}(v)).trim()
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
    replaceAnchor: string
  }
}): string[] {
  const { bindings, domHelpers: dh } = params
  const out: string[] = []
  if (bindings.needsClassHelper) out.push(buildClassHelperCode(dh.toClass))
  if (bindings.needsStyleHelper) out.push(buildStyleHelperCode(dh.toStyle))
  if (bindings.needsBindHelper) {
    out.push(buildBindAttrsHelperCode(dh.bindAttrs, dh.toClass, dh.toStyle))
  }
  if (bindings.needsAnchorHelper) out.push(buildReplaceAnchorHelperCode(dh.replaceAnchor))
  return out
}
