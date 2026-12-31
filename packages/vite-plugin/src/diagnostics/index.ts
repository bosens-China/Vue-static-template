import path from 'node:path'
import {
  DIAGNOSTIC_CATALOG,
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
  type DiagnosticSeverity,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import type { VueStaticPluginOptions } from '../types.js'

/**
 * Policy-style diagnostics that may be downgraded (`'warn'` / `'off'`) through
 * `diagnostics.rules` even when their call-site default severity is `'error'`.
 */
export const OVERRIDABLE_POLICY_CODES: ReadonlySet<string> = new Set([
  'MISSING_REQUIRED_PROP',
  'STRICT_STATIC_VIOLATION',
  'BROKEN_STATIC_LINK',
  'MISSING_STATIC_ASSET',
  'LARGE_INLINE_DATA',
  'LARGE_PAGE_SCRIPT',
  'LARGE_IMAGE_ASSET',
  'MISSING_IMAGE_DIMENSIONS',
  'OVERSIZED_IMAGE_DIMENSIONS',
  'BARE_SIDE_EFFECT_VENDOR',
  'STATIC_LANG_ON_MULTILOCALE_PAGE',
])

const EXTRA_KNOWN_DIAGNOSTIC_CODES = ['COMPILE_ERROR'] as const

const KNOWN_DIAGNOSTIC_CODES: ReadonlySet<string> = new Set([
  ...Object.keys(DIAGNOSTIC_CATALOG),
  ...OVERRIDABLE_POLICY_CODES,
  ...EXTRA_KNOWN_DIAGNOSTIC_CODES,
])

const SORTED_KNOWN_CODES = [...KNOWN_DIAGNOSTIC_CODES].sort()

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  let prev = new Array<number>(n + 1)
  let curr = new Array<number>(n + 1)
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    curr[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost)
    }
    ;[prev, curr] = [curr, prev]
  }
  return prev[n]!
}

function leadingToken(code: string): string {
  const idx = code.indexOf('_')
  return idx === -1 ? code : code.slice(0, idx)
}

function tokenCount(code: string): number {
  return code.split('_').filter(Boolean).length
}

function findClosestDiagnosticCode(
  input: string,
  candidates: readonly string[],
  strictExtensionMode: boolean,
): string | undefined {
  const normalized = input.trim().toUpperCase()
  if (!normalized) return undefined
  let bestCode: string | undefined
  let bestDistance = Number.POSITIVE_INFINITY
  for (const candidate of candidates) {
    const dist = levenshtein(normalized, candidate)
    if (dist < bestDistance) {
      bestDistance = dist
      bestCode = candidate
    }
  }
  if (!bestCode) return undefined
  if (strictExtensionMode) {
    if (bestDistance > 2 || normalized.length < 8 || bestCode.length < 8) return undefined
    if (bestDistance === 1) return bestCode
    const sharesLeading =
      leadingToken(normalized) === leadingToken(bestCode) ||
      (normalized[0] === bestCode[0] && tokenCount(normalized) === tokenCount(bestCode))
    return sharesLeading ? bestCode : undefined
  }
  const maxDistance = Math.min(6, Math.max(2, Math.floor(bestCode.length * 0.35)))
  return bestDistance <= maxDistance ? bestCode : undefined
}

/**
 * Validates keys configured under `diagnostics.rules` against known core, plugin, and extension
 * diagnostic codes. Returns `[UNKNOWN_DIAGNOSTIC_RULE]` warnings with closest-match suggestions.
 * When `extensions` are registered, extension `diagnosticCodes` are treated as known and
 * unregistered custom diagnostic codes are allowed unless they closely resemble a typo of a known code.
 */
export function validateDiagnosticRules(
  pluginOptions?: VueStaticPluginOptions,
  configFile?: string,
): CompileDiagnostic[] {
  const rules = pluginOptions?.diagnostics?.rules
  if (!rules) return []
  const extensions = pluginOptions?.extensions
  const hasExtensions = (extensions?.length ?? 0) > 0
  const extraExtensionCodes: string[] = []
  if (extensions) {
    for (const ext of extensions) {
      for (const code of ext.diagnosticCodes ?? []) {
        if (typeof code === 'string' && code.trim()) extraExtensionCodes.push(code.trim())
      }
    }
  }
  const knownCodes: ReadonlySet<string> =
    extraExtensionCodes.length > 0
      ? new Set([...KNOWN_DIAGNOSTIC_CODES, ...extraExtensionCodes])
      : KNOWN_DIAGNOSTIC_CODES
  const candidateCodes =
    extraExtensionCodes.length > 0 ? [...knownCodes].sort() : SORTED_KNOWN_CODES
  const file = configFile ?? 'vite.config.ts'
  const diagnostics: CompileDiagnostic[] = []
  for (const [code, severity] of Object.entries(rules)) {
    if (severity === undefined || knownCodes.has(code)) continue
    const suggestion = findClosestDiagnosticCode(code, candidateCodes, hasExtensions)
    if (!suggestion && hasExtensions) continue
    const message = suggestion
      ? `Unknown diagnostic rule "${code}" in diagnostics.rules. Did you mean \`${suggestion}\`?`
      : `Unknown diagnostic rule "${code}" in diagnostics.rules.`
    const hint = suggestion
      ? `Replace \`${code}\` with \`${suggestion}\` in \`diagnostics.rules\`, or remove it if unused.`
      : DIAGNOSTIC_CATALOG.UNKNOWN_DIAGNOSTIC_RULE?.hint
    diagnostics.push(
      enrichCompileDiagnostic({
        code: 'UNKNOWN_DIAGNOSTIC_RULE',
        severity: 'warn',
        file,
        message,
        ...(hint ? { hint } : {}),
      }),
    )
  }
  return diagnostics
}

/**
 * Validates `diagnostics.rules` during `vite build`, respecting rule overrides, `onDiagnostic`,
 * and logger output.
 */
export function reportUnknownDiagnosticRules(
  pluginOptions: VueStaticPluginOptions | undefined,
  resolvedConfig: Pick<ResolvedConfig, 'root' | 'configFile' | 'logger'>,
): void {
  const configFile = resolvedConfig.configFile ?? path.join(resolvedConfig.root, 'vite.config.ts')
  const raw = validateDiagnosticRules(pluginOptions, configFile)
  if (raw.length === 0) return
  const effective: CompileDiagnostic[] = []
  for (const diag of raw) {
    const severity = resolveDiagnosticSeverity(diag.code, 'warn', pluginOptions)
    if (severity === 'off') continue
    const finalDiag = { ...diag, severity }
    effective.push(finalDiag)
    pluginOptions?.onDiagnostic?.(finalDiag)
  }
  const firstError = effective.find((d) => d.severity === 'error')
  if (firstError) throw new VueStaticCompileError(firstError)
  for (const diag of effective) {
    resolvedConfig.logger.warn(
      `[vite-plugin-vue-static] [${diag.code}] ${diag.message}${diag.hint ? `\n  Hint: ${diag.hint}` : ''}`,
    )
  }
}

export interface ExtractedVueStaticPluginApi {
  found: boolean
  options: VueStaticPluginOptions
  hasExplicitBaseGetter: boolean
  explicitBase: string | null
}

export function extractVueStaticPluginApi(config: ResolvedConfig): ExtractedVueStaticPluginApi {
  for (const plugin of config.plugins) {
    if (plugin.name === 'vite-plugin-vue-static') {
      const api = plugin.api as
        | {
            getOptions?: () => VueStaticPluginOptions
            getExplicitBase?: () => string | null
          }
        | undefined
      const hasExplicitBaseGetter = typeof api?.getExplicitBase === 'function'
      return {
        found: true,
        options: api?.getOptions?.() ?? {},
        hasExplicitBaseGetter,
        explicitBase: hasExplicitBaseGetter ? api!.getExplicitBase!() : null,
      }
    }
  }
  return { found: false, options: {}, hasExplicitBaseGetter: false, explicitBase: null }
}

export function createMissingPluginDiagnostic(
  resolvedConfig: Pick<ResolvedConfig, 'root' | 'configFile'>,
): CompileDiagnostic {
  const file = resolvedConfig.configFile ?? path.join(resolvedConfig.root, 'vite.config.ts')
  const message = resolvedConfig.configFile
    ? `Vite config "${path.relative(resolvedConfig.root, resolvedConfig.configFile) || path.basename(resolvedConfig.configFile)}" does not register vueStatic() ("vite-plugin-vue-static").`
    : 'No Vite config registering vueStatic() ("vite-plugin-vue-static") was found in this project.'
  return enrichCompileDiagnostic({
    code: 'MISSING_VUE_STATIC_PLUGIN',
    severity: 'error',
    file,
    message,
  })
}

/**
 * Resolves the effective severity of a diagnostic.
 *
 * Precedence (highest first):
 * 1. `diagnostics.rules[code]` — `'error'` always applies; `'warn'` / `'off'` apply to
 *    warning-by-default codes and {@link OVERRIDABLE_POLICY_CODES}.
 * 2. Legacy convenience flags that only ever escalate to `'error'`:
 *    `strictProps: true` (`MISSING_REQUIRED_PROP`) and `strictStatic` (`STRICT_STATIC_VIOLATION`).
 *    They are consulted only when no explicit rule was applied above.
 * 3. The call-site `defaultSeverity`.
 */
export function resolveDiagnosticSeverity(
  code: string,
  defaultSeverity: 'error' | 'warn',
  pluginOptions?: VueStaticPluginOptions,
): DiagnosticSeverity {
  const configured = pluginOptions?.diagnostics?.rules?.[code]
  const canOverrideToNonError = defaultSeverity === 'warn' || OVERRIDABLE_POLICY_CODES.has(code)
  if (configured === 'error') {
    return 'error'
  }
  if ((configured === 'warn' || configured === 'off') && canOverrideToNonError) {
    return configured
  }
  if (code === 'MISSING_REQUIRED_PROP' && pluginOptions?.strictProps === true) {
    return 'error'
  }
  if (code === 'STRICT_STATIC_VIOLATION' && pluginOptions?.strictStatic) {
    return 'error'
  }
  return defaultSeverity
}
