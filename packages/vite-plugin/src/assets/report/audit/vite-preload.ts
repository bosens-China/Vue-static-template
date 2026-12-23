import type { parseSync } from 'vite'

function unwrapParens(node: unknown): Record<string, unknown> | null {
  let cur = node as Record<string, unknown> | null | undefined
  while (cur && cur.type === 'ParenthesizedExpression' && cur.expression) {
    cur = cur.expression as Record<string, unknown>
  }
  return cur ?? null
}

function isFunctionNode(node: Record<string, unknown> | null): boolean {
  return (
    node !== null &&
    (node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression')
  )
}

function isVitePreloadFnNode(code: string, node: Record<string, unknown> | null): boolean {
  if (!isFunctionNode(node)) return false
  const start = node!.start
  const end = node!.end
  if (typeof start !== 'number' || typeof end !== 'number') return false
  const slice = code.slice(start, end)
  return slice.includes('vite:preloadError') && slice.includes('dispatchEvent')
}

/**
 * Strips Vite / Rolldown's inlined `\0vite/preload-helper.js` function (`__vitePreload`) from an
 * emitted chunk body so its internal `link.addEventListener("load" | "error", ...)` and
 * `window.dispatchEvent(new Event("vite:preloadError", ...))` boilerplate are not misattributed to
 * user component code. Skips AST access completely when no preload marker is present.
 */
export function stripVitePreloadHelper(
  code: string,
  maxImportEnd: number,
  parsed: ReturnType<typeof parseSync>,
): string {
  if (
    parsed.errors.length > 0 ||
    (!code.includes('__vitePreload') && !code.includes('vite:preloadError'))
  ) {
    return code.slice(maxImportEnd)
  }

  const excludeRanges: Array<[number, number]> = []
  for (const rawStmt of parsed.program.body as unknown as Array<Record<string, unknown>>) {
    const stmt =
      rawStmt.type === 'ExportNamedDeclaration' && rawStmt.declaration
        ? (rawStmt.declaration as Record<string, unknown>)
        : rawStmt

    if (stmt.type === 'FunctionDeclaration') {
      const id = stmt.id as Record<string, unknown> | null | undefined
      if (
        (id?.type === 'Identifier' && id.name === '__vitePreload') ||
        isVitePreloadFnNode(code, stmt)
      ) {
        if (typeof stmt.start === 'number' && typeof stmt.end === 'number') {
          excludeRanges.push([stmt.start, stmt.end])
        }
      }
      continue
    }

    if (stmt.type === 'VariableDeclaration' && Array.isArray(stmt.declarations)) {
      for (const decl of stmt.declarations as Array<Record<string, unknown>>) {
        const id = decl.id as Record<string, unknown> | undefined
        const init = unwrapParens(decl.init)
        const isNamed =
          id?.type === 'Identifier' && id.name === '__vitePreload' && isFunctionNode(init)
        if (isNamed || isVitePreloadFnNode(code, init)) {
          if (typeof decl.start === 'number' && typeof decl.end === 'number') {
            excludeRanges.push([decl.start, decl.end])
          }
        }
      }
    }
  }

  const ranges = excludeRanges
    .filter(([start, end]) => end > maxImportEnd && end > start)
    .sort((a, b) => a[0] - b[0])
  if (ranges.length === 0) return code.slice(maxImportEnd)

  let out = ''
  let cursor = maxImportEnd
  for (const [start, end] of ranges) {
    const startPos = Math.max(start, cursor)
    if (startPos > cursor) out += code.slice(cursor, startPos)
    if (end > cursor) {
      out += ' '
      cursor = end
    }
  }
  if (cursor < code.length) out += code.slice(cursor)
  return out
}
