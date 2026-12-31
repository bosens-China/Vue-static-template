import type { CallExpression } from 'oxc-parser'
import { VueStaticCompileError, type PageMeta } from '../../types.js'
import {
  extractFreeIdentifiers,
  getStringLiteralValue,
  offsetToLineCol,
  sliceNodeSource,
} from '../../utils/ast.js'
import {
  BROWSER_SIDE_EFFECT_GLOBALS,
  evaluateStaticExpression,
  isDynamicExpression,
} from '../../utils/expr.js'
import type { AnalyzedScript } from '../analyze-script.js'
import { parsePageMetaLocalesValue } from './locales.js'
export { inspectPageMetaLocales, type PageMetaLocalesInspection } from './locales.js'

// Kept separate from `BROWSER_SIDE_EFFECT_GLOBALS` (read lazily at call time):
// spreading it at module load breaks when `utils/expr` is still initializing
// inside the `utils/expr -> pruning -> analyze-script -> page-meta` import cycle.
const DISALLOWED_PAGE_META_RUNTIME_GLOBALS = new Set([
  'process',
  'global',
  'globalThis',
  'Buffer',
  'self',
])

export interface PageMetaFieldExpr {
  expr: string
  line: number
  column: number
}

export interface PageMetaExprMap {
  title?: PageMetaFieldExpr
  description?: PageMetaFieldExpr
  lang?: PageMetaFieldExpr
  canonical?: PageMetaFieldExpr
  meta?: Record<string, PageMetaFieldExpr>
  links?: Array<Record<string, PageMetaFieldExpr>>
  locales?: false | readonly string[]
}

export function extractPageMetaExprs(
  call: CallExpression,
  source: string,
  scriptLineOffset: number,
): PageMetaExprMap | undefined {
  const arg = call.arguments[0]
  if (!arg || arg.type !== 'ObjectExpression') return undefined

  const makeField = (node: { start: number; end: number }): PageMetaFieldExpr => {
    const pos = offsetToLineCol(source, node.start)
    return {
      expr: sliceNodeSource(source, node),
      line: scriptLineOffset + pos.line,
      column: pos.column,
    }
  }

  const exprMap: PageMetaExprMap = {}
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (!key) continue

    if (key === 'meta' && prop.value.type === 'ObjectExpression') {
      const extra: Record<string, PageMetaFieldExpr> = {}
      for (const mp of prop.value.properties) {
        if (mp.type !== 'Property' || mp.computed) continue
        const mk = mp.key.type === 'Identifier' ? mp.key.name : getStringLiteralValue(mp.key)
        if (mk) extra[mk] = makeField(mp.value)
      }
      exprMap.meta = extra
    } else if (key === 'links' && prop.value.type === 'ArrayExpression') {
      const links: Array<Record<string, PageMetaFieldExpr>> = []
      for (const el of prop.value.elements) {
        if (!el || el.type !== 'ObjectExpression') continue
        const entry: Record<string, PageMetaFieldExpr> = {}
        for (const lp of el.properties) {
          if (lp.type !== 'Property' || lp.computed) continue
          const lk = lp.key.type === 'Identifier' ? lp.key.name : getStringLiteralValue(lp.key)
          if (lk) entry[lk] = makeField(lp.value)
        }
        links.push(entry)
      }
      exprMap.links = links
    } else if (key === 'locales') {
      const parsed = parsePageMetaLocalesValue(prop.value)
      if (parsed.ok) exprMap.locales = parsed.value
    } else if (key === 'title' || key === 'description' || key === 'lang' || key === 'canonical') {
      exprMap[key] = makeField(prop.value)
    }
  }
  return exprMap
}

export function collectPageMetaIdentifiers(
  metaExprs: PageMetaExprMap | undefined,
  out: Set<string>,
): void {
  if (!metaExprs) return
  const add = (field?: PageMetaFieldExpr): void => {
    if (!field) return
    for (const id of extractFreeIdentifiers(field.expr)) out.add(id)
  }
  add(metaExprs.title)
  add(metaExprs.description)
  add(metaExprs.lang)
  add(metaExprs.canonical)
  if (metaExprs.meta) {
    for (const field of Object.values(metaExprs.meta)) add(field)
  }
  if (metaExprs.links) {
    for (const link of metaExprs.links) {
      for (const field of Object.values(link)) add(field)
    }
  }
}

function evalPageMetaStringField(
  label: string,
  field: PageMetaFieldExpr,
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  filePath: string,
): string {
  if (isDynamicExpression(field.expr, analyzed.reactiveVarNames)) {
    throw new VueStaticCompileError({
      code: 'INVALID_PAGE_META',
      message: `\`definePageMeta({ ${label} })\` cannot reference reactive state or mutable variables. Use a static string literal, template literal, or build-time constant.`,
      file: filePath,
      line: field.line,
      column: field.column,
    })
  }

  for (const id of extractFreeIdentifiers(field.expr)) {
    const disallowed =
      BROWSER_SIDE_EFFECT_GLOBALS.has(id) || DISALLOWED_PAGE_META_RUNTIME_GLOBALS.has(id)
    if (disallowed && !(id in staticScope)) {
      throw new VueStaticCompileError({
        code: 'INVALID_PAGE_META',
        message: `\`definePageMeta({ ${label} })\` cannot reference runtime global \`${id}\`. Use a static string literal, template literal, or build-time constant.`,
        file: filePath,
        line: field.line,
        column: field.column,
      })
    }
  }

  let value: unknown
  try {
    value = evaluateStaticExpression(field.expr, staticScope, filePath, field.line, field.column)
  } catch (err) {
    const reason =
      err instanceof VueStaticCompileError
        ? err.diagnostic.message
        : err instanceof Error
          ? err.message
          : String(err)
    throw new VueStaticCompileError({
      code: 'INVALID_PAGE_META',
      message: `\`definePageMeta({ ${label} })\` must be statically evaluable to a string at build time (${reason}).`,
      file: filePath,
      line: field.line,
      column: field.column,
    })
  }

  if (typeof value !== 'string') {
    const kind = value === null ? 'null' : typeof value
    throw new VueStaticCompileError({
      code: 'INVALID_PAGE_META',
      message: `\`definePageMeta({ ${label} })\` must evaluate to a string at build time (got ${kind}).`,
      file: filePath,
      line: field.line,
      column: field.column,
    })
  }

  return value
}

export function resolvePageMeta(
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  filePath: string,
): PageMeta | undefined {
  const exprs = analyzed.pageMetaExprs
  if (!exprs) return undefined

  const resolved: PageMeta = {}
  if (exprs.title) {
    resolved.title = evalPageMetaStringField('title', exprs.title, analyzed, staticScope, filePath)
  }
  if (exprs.description) {
    resolved.description = evalPageMetaStringField(
      'description',
      exprs.description,
      analyzed,
      staticScope,
      filePath,
    )
  }
  if (exprs.lang) {
    resolved.lang = evalPageMetaStringField('lang', exprs.lang, analyzed, staticScope, filePath)
  }
  if (exprs.canonical) {
    resolved.canonical = evalPageMetaStringField(
      'canonical',
      exprs.canonical,
      analyzed,
      staticScope,
      filePath,
    )
  }
  if (exprs.meta) {
    const extra: Record<string, string> = {}
    for (const [k, field] of Object.entries(exprs.meta)) {
      extra[k] = evalPageMetaStringField(`meta.${k}`, field, analyzed, staticScope, filePath)
    }
    resolved.meta = extra
  }
  if (exprs.links) {
    resolved.links = exprs.links.map((link, idx) => {
      const entry: Record<string, string> = {}
      for (const [k, field] of Object.entries(link)) {
        entry[k] = evalPageMetaStringField(
          `links[${idx}].${k}`,
          field,
          analyzed,
          staticScope,
          filePath,
        )
      }
      return entry
    })
  }
  if (exprs.locales !== undefined) {
    resolved.locales = exprs.locales
  }
  return resolved
}
