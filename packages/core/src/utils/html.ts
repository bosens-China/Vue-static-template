import { posixBasename, posixDirname, posixExtname } from './path.js'

export const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

export const BOOLEAN_HTML_ATTRS = new Set([
  'allowfullscreen',
  'async',
  'autofocus',
  'autoplay',
  'checked',
  'controls',
  'default',
  'defer',
  'disabled',
  'formnovalidate',
  'hidden',
  'inert',
  'ismap',
  'itemscope',
  'loop',
  'multiple',
  'muted',
  'nomodule',
  'novalidate',
  'open',
  'playsinline',
  'readonly',
  'required',
  'reversed',
  'selected',
])

const FALSE_VALUED_ATTR_RE = /^(?:aria-|data-|(?:contenteditable|draggable|spellcheck)$)/i

/** Attributes where `false` is a meaningful value (`aria-expanded="false"`), not an absence. */
export function keepsFalseAttrValue(name: string): boolean {
  return FALSE_VALUED_ATTR_RE.test(name)
}

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeTextNode(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

export function toKebabCase(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
}

export function toPascalCase(input: string): string {
  return input
    .split(/[-_\s.]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
}

export function toCamelCase(input: string): string {
  const pascal = toPascalCase(input)
  return pascal ? pascal.charAt(0).toLowerCase() + pascal.slice(1) : ''
}

export function toEmitCallbackName(eventName: string): string {
  const pascal = eventName
    .split(/[^a-zA-Z0-9$]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
  return pascal ? `on${pascal}` : 'onEvent'
}

const GENERIC_LAYOUT_PARENTS = new Set(['pages', 'src', 'layouts', '', '.', '/'])

export function componentBaseNameFromPath(filePath: string): string {
  const base = posixBasename(filePath, posixExtname(filePath))
  const isDynamicSegment = /\[.+\]/.test(base)
  const kebab = toKebabCase(base) || 'component'
  if (kebab === 'layout' || isDynamicSegment) {
    const rawParent = posixBasename(posixDirname(filePath))
    const cleanParent = rawParent.replace(/^\((.+)\)$/, '$1')
    if (cleanParent && !GENERIC_LAYOUT_PARENTS.has(cleanParent.toLowerCase())) {
      const parentKebab = toKebabCase(cleanParent)
      if (parentKebab) {
        return `${parentKebab}-${kebab}`
      }
    }
  }
  return kebab
}

export function normalizeClass(value: unknown): string {
  if (!value) {
    return ''
  }
  if (typeof value === 'string') {
    return value.trim()
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeClass(item))
      .filter(Boolean)
      .join(' ')
  }
  if (typeof value === 'object') {
    const classes: string[] = []
    for (const [key, active] of Object.entries(value as Record<string, unknown>)) {
      if (active) {
        classes.push(key)
      }
    }
    return classes.join(' ')
  }
  return ''
}

export function normalizeStyle(value: unknown): string {
  if (!value) {
    return ''
  }
  if (typeof value === 'string') {
    return value.trim().replace(/;$/, '')
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeStyle(item))
      .filter(Boolean)
      .join('; ')
  }
  if (typeof value === 'object') {
    const declarations: string[] = []
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val === null || val === undefined || val === '' || val === false) {
        continue
      }
      const prop = key.startsWith('--') ? key : toKebabCase(key)
      declarations.push(`${prop}: ${String(val)}`)
    }
    return declarations.join('; ')
  }
  return ''
}

export function mergeClassStrings(a: string | undefined, b: string | undefined): string {
  const list = [a?.trim(), b?.trim()].filter(Boolean)
  return list.join(' ')
}

export function mergeStyleStrings(a: string | undefined, b: string | undefined): string {
  const clean = (s?: string): string => (s ? s.trim().replace(/;+$/, '') : '')
  const parts = [clean(a), clean(b)].filter(Boolean)
  return parts.join('; ')
}

const INVALID_HTML_ATTR_NAME_RE = /[\t\n\f\r />"'=\0]/

export function isValidHtmlAttrName(name: string): boolean {
  return name.length > 0 && !INVALID_HTML_ATTR_NAME_RE.test(name)
}

export function serializeAttributes(attrs: Map<string, string | boolean>): string {
  const parts: string[] = []
  for (const [name, value] of attrs.entries()) {
    if (value === false || !isValidHtmlAttrName(name)) {
      continue
    }
    if (value === true) {
      parts.push(name)
    } else {
      parts.push(`${name}="${escapeAttr(value)}"`)
    }
  }
  return parts.length > 0 ? ' ' + parts.join(' ') : ''
}

interface VPreNodeLike {
  type: number
  tag?: string
  content?: string | { content: string }
  props?: ReadonlyArray<{
    type: number
    name: string
    rawName?: string
    value?: { content: string }
    exp?: { content: string }
  }>
  children?: ReadonlyArray<VPreNodeLike>
}

function preservePreLeadingNewline(tagLower: string, innerHtml: string): string {
  if (
    (tagLower === 'textarea' || tagLower === 'pre') &&
    (innerHtml.startsWith('\n') || innerHtml.startsWith('\r\n'))
  ) {
    return `\n${innerHtml}`
  }
  return innerHtml
}

export function serializeVPreChildrenHtml(nodes: ReadonlyArray<VPreNodeLike>): string {
  let out = ''
  for (const node of nodes) {
    if (node.type === 3) {
      out += `<!--${typeof node.content === 'string' ? node.content : ''}-->`
    } else if (node.type === 2) {
      out += escapeTextNode(typeof node.content === 'string' ? node.content : '')
    } else if (node.type === 5) {
      const expr = typeof node.content === 'object' && node.content ? node.content.content : ''
      out += escapeTextNode(`{{ ${expr} }}`)
    } else if (node.type === 1 && node.tag) {
      const attrs = new Map<string, string | boolean>()
      for (const prop of node.props ?? []) {
        if (prop.type === 6) {
          attrs.set(prop.name, prop.value ? prop.value.content : true)
        } else {
          const name = prop.rawName ?? `v-${prop.name}`
          attrs.set(name, prop.exp ? prop.exp.content : true)
        }
      }
      const tagLower = node.tag.toLowerCase()
      if (VOID_HTML_TAGS.has(tagLower)) {
        out += `<${node.tag}${serializeAttributes(attrs)}>`
      } else {
        const inner = preservePreLeadingNewline(
          tagLower,
          serializeVPreChildrenHtml(node.children ?? []),
        )
        out += `<${node.tag}${serializeAttributes(attrs)}>${inner}</${node.tag}>`
      }
    }
  }
  return out
}

export function serializeVPreElementHtml(
  el: VPreNodeLike & { tag: string },
  extraAttrs: ReadonlyArray<string> = [],
): string {
  const attrs = new Map<string, string | boolean>()
  for (const prop of el.props ?? []) {
    if (prop.type === 6) {
      if (prop.name === 'v-pre') continue
      attrs.set(prop.name, prop.value ? prop.value.content : true)
    } else if (prop.name !== 'pre') {
      const name = prop.rawName ?? `v-${prop.name}`
      attrs.set(name, prop.exp ? prop.exp.content : true)
    }
  }
  for (const attr of extraAttrs) attrs.set(attr, true)
  const tagLower = el.tag.toLowerCase()
  if (VOID_HTML_TAGS.has(tagLower)) {
    return `<${el.tag}${serializeAttributes(attrs)}>`
  }
  const inner = preservePreLeadingNewline(tagLower, serializeVPreChildrenHtml(el.children ?? []))
  return `<${el.tag}${serializeAttributes(attrs)}>${inner}</${el.tag}>`
}
