import type { CompileDiagnostic, DiagnosticLocation, OwnerStackFrame } from '../types.js'

function normalizePath(file: string): string {
  return file.replace(/\\/g, '/')
}

function locationKey(loc: DiagnosticLocation): string {
  return `${normalizePath(loc.file)}:${loc.line ?? ''}:${loc.column ?? ''}:${loc.message ?? ''}`
}

function frameIdentityKey(loc: DiagnosticLocation): string {
  return `${normalizePath(loc.file)}:${loc.message ?? ''}`
}

function frameToLocation(frame: OwnerStackFrame): DiagnosticLocation {
  return {
    file: frame.file,
    ...(frame.line !== undefined ? { line: frame.line } : {}),
    ...(frame.column !== undefined ? { column: frame.column } : {}),
    message: frame.routePath
      ? `${frame.componentName} [route "${frame.routePath}"]`
      : frame.componentName,
  }
}

/**
 * Attach compile-time owner stack frames to `diagnostic.related` (closest owner first),
 * skipping the trailing frame when it refers to the failing file itself and avoiding duplicates.
 */
export function attachOwnerStackToDiagnostic(
  diagnostic: CompileDiagnostic,
  stack: readonly OwnerStackFrame[],
): CompileDiagnostic {
  if (stack.length === 0) return diagnostic
  const diagFile = normalizePath(diagnostic.file)
  const last = stack[stack.length - 1]
  const endIdx = last && normalizePath(last.file) === diagFile ? stack.length - 1 : stack.length
  if (endIdx <= 0) return diagnostic

  const existing = diagnostic.related ?? []
  const seen = new Set(existing.map(locationKey))
  const seenWithLine = new Set(existing.filter((l) => l.line !== undefined).map(frameIdentityKey))
  const appended: DiagnosticLocation[] = []

  for (let i = endIdx - 1; i >= 0; i--) {
    const loc = frameToLocation(stack[i]!)
    const key = locationKey(loc)
    if (seen.has(key)) continue
    if (loc.line === undefined && seenWithLine.has(frameIdentityKey(loc))) continue
    seen.add(key)
    if (loc.line !== undefined) seenWithLine.add(frameIdentityKey(loc))
    appended.push(loc)
  }

  if (appended.length === 0) return diagnostic
  return {
    ...diagnostic,
    related: [...existing, ...appended],
  }
}

export function formatOwnerStackRelated(related: readonly DiagnosticLocation[]): string {
  const lines = ['Rendered by:']
  for (const loc of related) {
    const pos =
      loc.line !== undefined
        ? `:${loc.line}${loc.column !== undefined ? `:${loc.column}` : ''}`
        : ''
    const target = `${loc.file}${pos}`
    lines.push(loc.message ? `  at ${loc.message} (${target})` : `  at ${target}`)
  }
  return lines.join('\n')
}

export function markOwnerCallSite(
  stack: OwnerStackFrame[],
  ownerFile: string,
  loc?: { line?: number; column?: number },
): () => void {
  const top = stack[stack.length - 1]
  if (!top || normalizePath(top.file) !== normalizePath(ownerFile)) return () => {}
  const prevLine = top.line
  const prevColumn = top.column
  top.line = loc?.line
  top.column = loc?.column
  return () => {
    top.line = prevLine
    top.column = prevColumn
  }
}

export async function withOwnerCallSiteAsync<T>(
  stack: OwnerStackFrame[],
  ownerFile: string,
  loc: { line?: number; column?: number } | undefined,
  fn: () => Promise<T>,
  onError?: (err: unknown, currentStack: readonly OwnerStackFrame[]) => never,
): Promise<T> {
  const restore = markOwnerCallSite(stack, ownerFile, loc)
  try {
    return await fn()
  } catch (err) {
    if (onError) onError(err, stack)
    throw err
  } finally {
    restore()
  }
}

function ownerChainKey(chain: readonly OwnerStackFrame[]): string {
  return chain.map((f) => `${normalizePath(f.file)}:${f.line ?? ''}:${f.column ?? ''}`).join('->')
}

export function recordOwnerChain(
  existing: OwnerStackFrame[][] | undefined,
  chain: readonly OwnerStackFrame[],
): OwnerStackFrame[][] {
  if (chain.length === 0) return existing ?? []
  const nextKey = ownerChainKey(chain)
  if (existing?.some((item) => ownerChainKey(item) === nextKey)) {
    return existing
  }
  return [...(existing ?? []), chain.map((frame) => ({ ...frame }))]
}
