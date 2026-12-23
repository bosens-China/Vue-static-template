import type { DiagnosticSeverity } from '@vue-static-template/core'
import type { VueStaticPluginOptions } from '../types.js'

/**
 * Policy-style diagnostics that may be downgraded (`'warn'` / `'off'`) through
 * `diagnostics.rules` even when their call-site default severity is `'error'`.
 */
const OVERRIDABLE_POLICY_CODES = new Set([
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
])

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
