import path from 'node:path'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  enrichCompileDiagnostic,
  scanModuleMetadata,
  type ScannedStaticImport,
} from '@vue-static-template/core'
import type { AST, Rule } from 'eslint'

const SCRIPT_FILE_RE = /\.[cm]?[jt]s$/i

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function offsetToPosition(source: string, offset: number): { line: number; column: number } {
  const clamped = Math.min(Math.max(0, offset), source.length)
  let line = 1
  let lineStart = 0

  for (let i = 0; i < clamped; i++) {
    if (source.charCodeAt(i) === 10) {
      line++
      lineStart = i + 1
    }
  }

  return { line, column: clamped - lineStart }
}

function findImportedSymbolRange(
  source: string,
  imp: ScannedStaticImport,
  symbol: string,
): { start: number; end: number } {
  const header = source.slice(imp.start, imp.sourceStart)
  const braceStart = header.indexOf('{')
  const searchStart = braceStart >= 0 ? braceStart + 1 : 0
  const searchArea = header.slice(searchStart)
  const pattern = new RegExp(`(?<!['"\\w$])${escapeRegExp(symbol)}(?!['"\\w$])`)
  const match = pattern.exec(searchArea)

  if (match) {
    const start = imp.start + searchStart + match.index
    return { start, end: start + symbol.length }
  }

  const quotedPattern = new RegExp(`(['"])${escapeRegExp(symbol)}\\1`)
  const quotedMatch = quotedPattern.exec(searchArea)
  if (quotedMatch) {
    const start = imp.start + searchStart + quotedMatch.index
    return { start, end: start + quotedMatch[0].length }
  }

  return { start: imp.start, end: Math.min(imp.end, imp.start + 1) }
}

function rangeToLoc(source: string, start: number, end: number): AST.SourceLocation {
  return {
    start: offsetToPosition(source, start),
    end: offsetToPosition(source, end),
  }
}

export const noExternalCompileMacroRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow runtime imports of Vue Static Template compile-time-only macros in non-.vue modules.',
      recommended: true,
      url: 'https://bosens-china.github.io/Vue-static-template/api/macros.html',
    },
    schema: [],
    messages: {
      diagnostic: '{{message}}',
    },
  },
  create(context) {
    const filename = context.filename ?? ''
    const lower = filename.toLowerCase()
    if (lower.endsWith('.vue') || lower.endsWith('.d.ts') || !SCRIPT_FILE_RE.test(filename)) {
      return {}
    }

    return {
      Program() {
        const source = context.sourceCode.text
        const metadata = scanModuleMetadata(source)
        if (metadata.hasError) return

        const displayFile = filename ? path.basename(filename) : 'module'

        for (const imp of metadata.imports) {
          if (imp.isTypeOnly || !FRAMEWORK_MACRO_SOURCES.has(imp.source)) continue

          const seen = new Set<string>()
          for (const symbol of imp.named) {
            if (!COMPILE_TIME_ONLY_SYMBOLS.has(symbol) || seen.has(symbol)) continue
            seen.add(symbol)

            const range = findImportedSymbolRange(source, imp, symbol)
            const start = offsetToPosition(source, range.start)
            const enriched = enrichCompileDiagnostic({
              code: 'EXTERNAL_COMPILE_ONLY_MACRO',
              severity: 'error',
              file: filename || displayFile,
              line: start.line,
              column: start.column + 1,
              message: `Compile-time macro \`${symbol}\` cannot be imported at runtime in non-.vue module "${displayFile}".`,
            })
            const hint = enriched.hint ? ` — Hint: ${enriched.hint}` : ''

            context.report({
              loc: rangeToLoc(source, range.start, range.end),
              messageId: 'diagnostic',
              data: {
                message: `[${enriched.code}] ${enriched.message}${hint}`,
              },
            })
          }
        }
      },
    }
  },
}
