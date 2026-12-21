import { inspectSfcReactivity, type ReactivityReport } from '@vue-static-template/core'
import { viteCompilerRuntime } from '../runtime.js'
import type { ErasedBinding, ReactivityReason } from './types.js'

/** Reason codes the compiler emits when it cannot point at a concrete syntactic trigger. */
const INFERRED_CODES = new Set(['UNSAFE_REF_USAGE'])

export interface ReactivityAnalysis {
  mode: ReactivityReport['mode'] | null
  reasons: ReactivityReason[]
  erasedBindings: ErasedBinding[]
}

/**
 * Explains a component's reactivity tier by delegating to the AST-based
 * `inspectSfcReactivity()` from `@vue-static-template/core` (single source of truth shared with
 * `vue-static check` and the programmatic API), then maps the report into the devtools shape.
 */
export function analyzeReactivityReasons(source: string, filename: string): ReactivityAnalysis {
  let report: ReactivityReport
  try {
    report = inspectSfcReactivity(source, { filename, runtime: viteCompilerRuntime })
  } catch {
    return { mode: null, reasons: [], erasedBindings: [] }
  }
  const reasons = report.reasons.map((r): ReactivityReason => ({
    code: r.code,
    message: r.message,
    ...(r.identifier !== undefined ? { symbol: r.identifier } : {}),
    ...(r.line !== undefined ? { line: r.line } : {}),
    ...(r.column !== undefined ? { column: r.column } : {}),
    ...(INFERRED_CODES.has(r.code) ? { inferred: true } : {}),
  }))
  const erasedBindings = (report.erasedBindings ?? []).flatMap((b): ErasedBinding[] =>
    b.line === undefined ? [] : [{ symbol: b.identifier, kind: b.kind, line: b.line }],
  )
  return { mode: report.mode, reasons, erasedBindings }
}
