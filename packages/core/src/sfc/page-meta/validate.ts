import type { Node } from 'oxc-parser'
import { isLayoutFilePath, parsePageMetaLocalesValue } from './locales.js'

export const ALLOWED_PAGE_META_KEYS = new Set([
  'title',
  'description',
  'lang',
  'canonical',
  'meta',
  'links',
  'locales',
])

const HTML_ATTR_NAME_RE = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/

type RaiseFn = (code: string, message: string, n: Node) => void

export function validateDefinePageMetaCall(
  node: Node & { type: 'CallExpression' },
  raise: RaiseFn,
  filePath?: string,
): void {
  if (node.arguments.length !== 1 || node.arguments[0]?.type !== 'ObjectExpression') {
    raise(
      'INVALID_PAGE_META',
      "`definePageMeta()` requires a static object literal, e.g. `definePageMeta({ title: 'Home', description: '...' })`.",
      node,
    )
    return
  }

  const obj = node.arguments[0]!
  if (obj.type !== 'ObjectExpression') return

  for (const prop of obj.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init' || prop.method) {
      raise(
        'INVALID_PAGE_META',
        '`definePageMeta()` only accepts static key-value properties (spread, computed keys, methods, and accessors are not supported).',
        prop,
      )
      continue
    }
    const key =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal' && typeof prop.key.value === 'string'
          ? prop.key.value
          : null
    if (!key || !ALLOWED_PAGE_META_KEYS.has(key)) {
      raise(
        'INVALID_PAGE_META',
        `Unsupported field \`${key ?? ''}\` in \`definePageMeta()\`. Allowed fields: title, description, lang, canonical, meta, links, locales.`,
        prop,
      )
      continue
    }
    if (key === 'locales') {
      if (filePath && isLayoutFilePath(filePath)) {
        raise(
          'INVALID_PAGE_META',
          '`definePageMeta({ locales })` is not supported in `layout.vue`. Declare `locales` on individual page `.vue` files instead.',
          prop,
        )
        continue
      }
      const parsed = parsePageMetaLocalesValue(prop.value)
      if (!parsed.ok) {
        raise('INVALID_PAGE_META', parsed.message, parsed.errorNode)
      }
    } else if (key === 'meta') {
      validateStaticStringRecord(prop.value, 'meta', raise)
    } else if (key === 'links') {
      if (prop.value.type !== 'ArrayExpression') {
        raise(
          'INVALID_PAGE_META',
          '`definePageMeta({ links })` expects `links` to be a static array of object literals with string values.',
          prop.value,
        )
        continue
      }
      for (const el of prop.value.elements) {
        if (!el || el.type !== 'ObjectExpression') {
          raise(
            'INVALID_PAGE_META',
            'Every entry inside `definePageMeta({ links })` must be a static object literal.',
            el ?? prop.value,
          )
          continue
        }
        if (el.properties.length === 0) {
          raise(
            'INVALID_PAGE_META',
            'Entries inside `definePageMeta({ links })` cannot be empty objects.',
            el,
          )
          continue
        }
        validateStaticStringRecord(el, 'links[]', raise, HTML_ATTR_NAME_RE)
      }
    }
  }
}

function validateStaticStringRecord(
  node: Node,
  label: string,
  raise: RaiseFn,
  keyPattern?: RegExp,
): void {
  if (node.type !== 'ObjectExpression') {
    raise(
      'INVALID_PAGE_META',
      `\`definePageMeta({ ${label} })\` expects a static object literal with statically evaluable string values.`,
      node,
    )
    return
  }
  for (const mProp of node.properties) {
    const rawKey =
      mProp.type === 'Property' && !mProp.computed && mProp.kind === 'init' && !mProp.method
        ? mProp.key.type === 'Identifier'
          ? mProp.key.name
          : mProp.key.type === 'Literal' && typeof mProp.key.value === 'string'
            ? mProp.key.value
            : null
        : null
    if (rawKey === null) {
      raise(
        'INVALID_PAGE_META',
        `Every entry inside \`definePageMeta({ ${label} })\` must be a static string-keyed property.`,
        mProp,
      )
    } else if (keyPattern && !keyPattern.test(rawKey)) {
      raise(
        'INVALID_PAGE_META',
        `Invalid HTML attribute name \`${rawKey}\` in \`definePageMeta({ ${label} })\`.`,
        mProp,
      )
    }
  }
}
