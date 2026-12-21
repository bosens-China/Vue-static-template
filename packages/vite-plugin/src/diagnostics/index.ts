import type { DiagnosticSeverity } from '@vue-static-template/core'
import type { VueStaticPluginOptions } from '../types.js'

const OVERRIDABLE_POLICY_CODES = new Set([
  'MISSING_REQUIRED_PROP',
  'STRICT_STATIC_VIOLATION',
  'BROKEN_STATIC_LINK',
  'MISSING_STATIC_ASSET',
  'LARGE_INLINE_DATA',
  'BARE_SIDE_EFFECT_VENDOR',
  'DUPLICATE_COMPONENT_VARIANT',
  'SIDE_EFFECT_VENDOR_IMPORT',
])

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
