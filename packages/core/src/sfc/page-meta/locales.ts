import type { Node } from 'oxc-parser'
import { enrichCompileDiagnostic } from '../../diagnostics/index.js'
import {
  getCompilerRuntime,
  withCompilerRuntime,
  type CompilerRuntime,
} from '../../runtime/adapter.js'
import type { CompileDiagnostic } from '../../types.js'
import { getStringLiteralValue, offsetToLineCol } from '../../utils/ast.js'
import { parseSfc } from '../parse.js'

export interface PageMetaLocalesInspection {
  /** Parsed static `definePageMeta({ locales })` literal, or `undefined` when omitted or invalid. */
  locales?: false | readonly string[]
  /** 1-based SFC line and column of `definePageMeta({ locales })` when declared. */
  localesLoc?: { line: number; column: number }
  /** Static string literal `lang` in `definePageMeta({ lang: '...' })`, if present. */
  staticLang?: string
  /** 1-based SFC line and column of `definePageMeta({ lang })` when `staticLang` is detected. */
  staticLangLoc?: { line: number; column: number }
  /** Structured `INVALID_PAGE_META` error if `locales` is invalid or declared in `layout.vue`. */
  error?: CompileDiagnostic
}

export function isLayoutFilePath(filePath: string): boolean {
  return /(?:^|\/)layout\.vue$/.test(filePath.replace(/\\/g, '/'))
}

function unwrapConstOrParens(node: Node): Node {
  let cur = node
  while (true) {
    if (cur.type === 'ParenthesizedExpression') {
      cur = cur.expression
      continue
    }
    if (
      cur.type === 'TSAsExpression' &&
      cur.typeAnnotation.type === 'TSTypeReference' &&
      cur.typeAnnotation.typeName.type === 'Identifier' &&
      cur.typeAnnotation.typeName.name === 'const'
    ) {
      cur = cur.expression
      continue
    }
    return cur
  }
}

export function parsePageMetaLocalesValue(
  rawNode: Node,
): { ok: true; value: false | string[] } | { ok: false; message: string; errorNode: Node } {
  const node = unwrapConstOrParens(rawNode)
  if (node.type === 'Literal' && node.value === false) {
    return { ok: true, value: false }
  }
  if (node.type === 'ArrayExpression') {
    if (node.elements.length === 0) {
      return {
        ok: false,
        message:
          '`definePageMeta({ locales })` must be `false` or a non-empty array of string literals (e.g. `locales: ["zh", "en"]`).',
        errorNode: node,
      }
    }
    const locales: string[] = []
    for (const el of node.elements) {
      if (!el || el.type === 'SpreadElement') {
        return {
          ok: false,
          message:
            '`definePageMeta({ locales })` only accepts string literals inside the array (spread and holes are not supported).',
          errorNode: el ?? node,
        }
      }
      const unwrapped = unwrapConstOrParens(el)
      const str = getStringLiteralValue(unwrapped)
      if (str === null || str.trim().length === 0) {
        return {
          ok: false,
          message:
            '`definePageMeta({ locales })` array entries must be non-empty static string literals.',
          errorNode: el,
        }
      }
      locales.push(str)
    }
    return { ok: true, value: locales }
  }
  return {
    ok: false,
    message:
      '`definePageMeta({ locales })` only accepts literal `false` or a static string literal array (e.g. `locales: false` or `locales: ["zh", "en"] as const`). Variables and expressions are not supported.',
    errorNode: rawNode,
  }
}

function getStaticLangLiteral(rawNode: Node): string | null {
  let cur = unwrapConstOrParens(rawNode)
  while (cur.type === 'TSAsExpression' && cur.typeAnnotation.type === 'TSStringKeyword') {
    cur = unwrapConstOrParens(cur.expression)
  }
  return getStringLiteralValue(cur)
}

/**
 * Lightweight AST inspection of `definePageMeta({ locales, lang })` for route scanning and
 * static checks. Returns parsed literal `locales`, static `lang` literal (if hardcoded),
 * and a structured `INVALID_PAGE_META` diagnostic when `locales` is invalid or in `layout.vue`.
 */
export function inspectPageMetaLocales(
  source: string,
  filePath: string,
  runtime?: CompilerRuntime,
): PageMetaLocalesInspection {
  if (!source.includes('definePageMeta')) return {}

  return withCompilerRuntime(runtime ?? getCompilerRuntime(), () => {
    let sfc
    try {
      sfc = parseSfc(source, filePath)
    } catch {
      return {}
    }
    if (!sfc.scriptAst || sfc.scriptContent === null) return {}

    const script = sfc.scriptContent
    const lineOffset = sfc.scriptLineOffset
    const makeError = (message: string, node: Node): CompileDiagnostic => {
      const start = 'start' in node && typeof node.start === 'number' ? node.start : 0
      const pos = offsetToLineCol(script, start)
      return enrichCompileDiagnostic(
        {
          code: 'INVALID_PAGE_META',
          message,
          file: filePath,
          line: lineOffset + pos.line,
          column: pos.column,
          severity: 'error',
        },
        source,
      )
    }

    const result: PageMetaLocalesInspection = {}
    for (const stmt of sfc.scriptAst.body) {
      if (
        stmt.type !== 'ExpressionStatement' ||
        stmt.expression.type !== 'CallExpression' ||
        stmt.expression.callee.type !== 'Identifier' ||
        stmt.expression.callee.name !== 'definePageMeta'
      ) {
        continue
      }
      const arg = stmt.expression.arguments[0]
      if (!arg || arg.type !== 'ObjectExpression') continue

      for (const prop of arg.properties) {
        if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init' || prop.method) {
          continue
        }
        const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
        if (key === 'locales') {
          const pos = offsetToLineCol(script, prop.start)
          result.localesLoc = { line: lineOffset + pos.line, column: pos.column }
          if (isLayoutFilePath(filePath)) {
            result.error = makeError(
              '`definePageMeta({ locales })` is not supported in `layout.vue`. Declare `locales` on individual page `.vue` files instead.',
              prop,
            )
            return result
          }
          const parsed = parsePageMetaLocalesValue(prop.value)
          if (!parsed.ok) {
            result.error = makeError(parsed.message, parsed.errorNode)
            return result
          }
          result.locales = parsed.value
        } else if (key === 'lang') {
          const langVal = getStaticLangLiteral(prop.value)
          if (langVal !== null) {
            const pos = offsetToLineCol(script, prop.start)
            result.staticLang = langVal
            result.staticLangLoc = { line: lineOffset + pos.line, column: pos.column }
          }
        }
      }
    }
    return result
  })
}
