import {
  getCompilerRuntime,
  withCompilerRuntime,
  type CompilerRuntime,
} from '../runtime/adapter.js'
import { parseSfc } from '../sfc/parse.js'
import { validateScript } from '../sfc/validate-script.js'
import { validateTemplate } from '../sfc/validate-template.js'
import { VueStaticCompileError, type CompileDiagnostic } from '../types.js'
import { enrichCompileDiagnostic } from './index.js'

export interface CheckSfcOptions {
  filename?: string
  runtime?: CompilerRuntime
}

export interface CheckSfcResult {
  ok: boolean
  errors: CompileDiagnostic[]
  warnings: CompileDiagnostic[]
}

export function checkSfc(source: string, options: CheckSfcOptions = {}): CheckSfcResult {
  const filename = options.filename ?? 'Component.vue'
  const runtime = options.runtime ?? getCompilerRuntime()
  const errors: CompileDiagnostic[] = []
  const warnings: CompileDiagnostic[] = []
  const seen = new Set<string>()

  const pushError = (diag: CompileDiagnostic): void => {
    const key = `${diag.code}:${diag.line ?? ''}:${diag.column ?? ''}:${diag.message}`
    if (seen.has(key)) return
    seen.add(key)
    errors.push({ ...diag, severity: 'error' })
  }

  return withCompilerRuntime(runtime, () => {
    let sfc
    try {
      sfc = parseSfc(source, filename, pushError)
    } catch (err) {
      if (err instanceof VueStaticCompileError) {
        pushError(err.diagnostic)
        return { ok: false, errors, warnings }
      }
      pushError(
        enrichCompileDiagnostic(
          {
            code: 'SFC_PARSE_ERROR',
            file: filename,
            message: err instanceof Error ? err.message : String(err),
          },
          source,
        ),
      )
      return { ok: false, errors, warnings }
    }

    validateScript(sfc, pushError)
    validateTemplate(sfc, pushError)

    return { ok: errors.length === 0, errors, warnings }
  })
}
