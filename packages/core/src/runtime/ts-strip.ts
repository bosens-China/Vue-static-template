import { babelParse } from '@vue/compiler-sfc'
import { transform } from 'sucrase'

interface BabelSpanNode {
  type: string
  start?: number | null
  end?: number | null
  source?: { start?: number | null; end?: number | null } | null
  declaration?: unknown
  specifiers?: Array<{
    type: string
    start?: number | null
    end?: number | null
  }>
}

function cleanTopLevelEmptyModuleStmts(
  transformed: string,
  stripEmptyNamedImports: boolean,
): string {
  let body: BabelSpanNode[]
  try {
    const parsed = babelParse(transformed, { sourceType: 'module' }) as unknown as {
      program?: { body?: BabelSpanNode[] }
    }
    body = parsed.program?.body ?? []
  } catch {
    return transformed
  }

  const patches: Array<{ start: number; end: number; replacement: string }> = []

  for (const stmt of body) {
    const start = stmt.start
    const end = stmt.end
    if (typeof start !== 'number' || typeof end !== 'number') continue

    if (
      stmt.type === 'ExportNamedDeclaration' &&
      stmt.declaration == null &&
      stmt.source == null &&
      (stmt.specifiers?.length ?? 0) === 0
    ) {
      patches.push({ start, end, replacement: '' })
      continue
    }

    if (stmt.type !== 'ImportDeclaration' || !stmt.source) continue
    const srcStart = stmt.source.start
    if (typeof srcStart !== 'number') continue
    const specs = stmt.specifiers ?? []

    if (specs.length === 0) {
      if (stripEmptyNamedImports && transformed.slice(start, srcStart).includes('{')) {
        patches.push({ start, end, replacement: '' })
      }
      continue
    }

    if (specs.length === 1 && specs[0]!.type === 'ImportDefaultSpecifier') {
      const defEnd = specs[0]!.end
      if (
        stripEmptyNamedImports &&
        typeof defEnd === 'number' &&
        transformed.slice(defEnd, srcStart).includes('{')
      ) {
        patches.push({ start: defEnd, end: srcStart, replacement: ' from ' })
      }
      continue
    }

    const lastSpec = specs[specs.length - 1]!
    if (lastSpec.type === 'ImportSpecifier' && typeof lastSpec.end === 'number') {
      const tail = transformed.slice(lastSpec.end, srcStart)
      const closeBraceOffset = tail.indexOf('}')
      if (closeBraceOffset !== -1) {
        const beforeBrace = tail.slice(0, closeBraceOffset)
        if (beforeBrace.includes(',')) {
          const isMultiline = transformed.slice(start, srcStart).includes('\n')
          const cleaned = isMultiline ? beforeBrace.replace(/,/, '') : ' '
          patches.push({
            start: lastSpec.end,
            end: lastSpec.end + closeBraceOffset,
            replacement: cleaned,
          })
        }
      }
    }
  }

  if (patches.length === 0) return transformed
  let out = transformed
  for (let i = patches.length - 1; i >= 0; i--) {
    const p = patches[i]!
    out = out.slice(0, p.start) + p.replacement + out.slice(p.end)
  }
  return out
}

/**
 * Strip TypeScript syntax in browser environments via `sucrase`.
 * Uses `keepUnusedImports: true` to match Node's `oxc-transform`
 * (`onlyRemoveTypeImports: true`) when stripping standalone import lines,
 * and cleans up empty/trailing-comma named import/export declarations strictly
 * via top-level AST statement spans so string/template literals are untouched.
 */
export function stripTypeScriptBrowser(code: string, filename = 'component.ts'): string {
  const trimmed = code.trim()
  if (!trimmed) return ''

  let transformed: string
  try {
    transformed = transform(code, {
      transforms: ['typescript'],
      disableESTransforms: true,
      keepUnusedImports: true,
      filePath: filename,
    }).code
  } catch {
    return trimmed
  }

  const normalized = cleanTopLevelEmptyModuleStmts(transformed, /\btype\b/.test(code))
  return normalized.replace(/\n{3,}/g, '\n\n').trim()
}
