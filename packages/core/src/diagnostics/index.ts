import type { CompileDiagnostic } from '../types.js'
import {
  DIAGNOSTIC_CATALOG,
  DOCS_BASE_URL,
  type DiagnosticCatalogCode,
  type DiagnosticCatalogEntry,
} from './catalog.js'
import { formatOwnerStackRelated } from './owner-stack.js'

export {
  DIAGNOSTIC_CATALOG,
  DOCS_BASE_URL,
  type DiagnosticCatalogCode,
  type DiagnosticCatalogEntry,
}
export {
  attachOwnerStackToDiagnostic,
  formatOwnerStackRelated,
  markOwnerCallSite,
  recordOwnerChain,
  withOwnerCallSiteAsync,
} from './owner-stack.js'

function expandLeadingTabs(
  line: string,
  tabWidth = 2,
): { text: string; mapColumn: (col: number) => number } {
  const expanded = line.replace(/\t/g, ' '.repeat(tabWidth))
  return {
    text: expanded,
    mapColumn(col: number) {
      let extra = 0
      const limit = Math.max(0, Math.min(col - 1, line.length))
      for (let i = 0; i < limit; i++) {
        if (line.charCodeAt(i) === 9) extra += tabWidth - 1
      }
      return col + extra
    },
  }
}

export function generateCodeFrame(
  source: string,
  line?: number,
  column?: number,
  contextLines = 1,
): string | undefined {
  if (!source || line === undefined || !Number.isInteger(line) || line < 1) return undefined
  const lines = source.split(/\r?\n/)
  if (line > lines.length) return undefined

  const start = Math.max(1, line - contextLines)
  const end = Math.min(lines.length, line + contextLines)
  const gutterWidth = String(end).length
  const out: string[] = []

  for (let current = start; current <= end; current++) {
    const rawLine = lines[current - 1] ?? ''
    const { text, mapColumn } = expandLeadingTabs(rawLine)
    const num = String(current).padStart(gutterWidth, ' ')
    out.push(`${num} | ${text}`)
    if (current === line && column !== undefined && column >= 1) {
      const caretCol = Math.min(mapColumn(column), text.length + 1)
      const pad = ' '.repeat(Math.max(0, caretCol - 1))
      out.push(`${' '.repeat(gutterWidth)} | ${pad}^`)
    }
  }
  return out.join('\n')
}

export function enrichCompileDiagnostic(
  diagnostic: CompileDiagnostic,
  source?: string,
): CompileDiagnostic {
  const entry = DIAGNOSTIC_CATALOG[diagnostic.code]
  const frame =
    diagnostic.frame ??
    (source !== undefined
      ? generateCodeFrame(source, diagnostic.line, diagnostic.column)
      : undefined)
  const hint = diagnostic.hint ?? entry?.hint
  const docsUrl = diagnostic.docsUrl ?? (entry ? `${DOCS_BASE_URL}${entry.docsPath}` : undefined)
  return {
    ...diagnostic,
    ...(frame !== undefined ? { frame } : {}),
    ...(hint !== undefined ? { hint } : {}),
    ...(docsUrl !== undefined ? { docsUrl } : {}),
  }
}

export function formatCompileDiagnostic(diagnostic: CompileDiagnostic): string {
  const loc =
    diagnostic.line !== undefined
      ? `:${diagnostic.line}${diagnostic.column !== undefined ? `:${diagnostic.column}` : ''}`
      : ''
  const parts = [`[${diagnostic.code}] ${diagnostic.file}${loc}\n${diagnostic.message}`]
  if (diagnostic.frame) parts.push(`\n${diagnostic.frame}`)
  if (diagnostic.related && diagnostic.related.length > 0) {
    parts.push(formatOwnerStackRelated(diagnostic.related))
  }
  if (diagnostic.hint) parts.push(`Hint: ${diagnostic.hint}`)
  if (diagnostic.docsUrl) parts.push(`Docs: ${diagnostic.docsUrl}`)
  return parts.join('\n')
}

export { checkSfc, type CheckSfcOptions, type CheckSfcResult } from './check-sfc.js'
