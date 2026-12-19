import path from 'node:path'
import { nodeRuntime } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'

export interface SideEffectVendorImportHit {
  importerFileName: string
  vendorFileName: string
  vendorBytes: number
}

const BUSINESS_SCRIPT_PREFIXES = [
  'assets/js/pages/',
  'assets/js/components/',
  'assets/js/composables/',
  'assets/js/utils/',
]

const VENDOR_SCRIPT_PREFIX = 'assets/js/vendor/'

function isBusinessScriptChunk(fileName: string): boolean {
  const normalized = fileName.replace(/\\/g, '/')
  return BUSINESS_SCRIPT_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

function resolveVendorImportTarget(importerFileName: string, specifier: string): string | null {
  const cleanSpecifier = specifier.split(/[?#]/)[0] ?? specifier
  if (!cleanSpecifier.startsWith('./') && !cleanSpecifier.startsWith('../')) {
    return null
  }
  const importerDir = path.posix.dirname(importerFileName.replace(/\\/g, '/'))
  const resolved = path.posix.normalize(path.posix.join(importerDir, cleanSpecifier))
  return resolved.startsWith(VENDOR_SCRIPT_PREFIX) ? resolved : null
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function analyzeSideEffectVendorImports(
  emittedScriptMap: ReadonlyMap<string, string>,
): SideEffectVendorImportHit[] {
  const hits: SideEffectVendorImportHit[] = []

  for (const [importerFileName, code] of emittedScriptMap) {
    if (!isBusinessScriptChunk(importerFileName)) continue

    const parsed = nodeRuntime.parseScriptAst(code)
    if (parsed.error) continue

    const seenVendors = new Set<string>()
    for (const stmt of parsed.program.body) {
      if (stmt.type !== 'ImportDeclaration') continue
      if (stmt.importKind === 'type') continue
      if (stmt.specifiers.length > 0) continue

      const vendorFileName = resolveVendorImportTarget(importerFileName, stmt.source.value)
      if (!vendorFileName || seenVendors.has(vendorFileName)) continue
      seenVendors.add(vendorFileName)

      const vendorCode = emittedScriptMap.get(vendorFileName)
      const vendorBytes = vendorCode !== undefined ? Buffer.byteLength(vendorCode, 'utf-8') : 0
      hits.push({
        importerFileName,
        vendorFileName,
        vendorBytes,
      })
    }
  }

  hits.sort(
    (a, b) =>
      b.vendorBytes - a.vendorBytes ||
      a.importerFileName.localeCompare(b.importerFileName) ||
      a.vendorFileName.localeCompare(b.vendorFileName),
  )

  return hits
}

export function formatSideEffectVendorWarningMessage(
  hits: readonly SideEffectVendorImportHit[],
): string | null {
  if (hits.length === 0) {
    return null
  }

  const lines: string[] = [
    '[vite-plugin-vue-static] Side-effect-only vendor import detected in client build output:',
  ]
  for (const hit of hits) {
    const sizeLabel = hit.vendorBytes > 0 ? ` (${formatKb(hit.vendorBytes)})` : ''
    lines.push(`  - ${hit.importerFileName} -> ${hit.vendorFileName}${sizeLabel}`)
  }
  lines.push(
    '  Tip: If this third-party package is only used at build time, split browser-side utility functions into a separate `.ts` module so Rolldown can eliminate the vendor dependency completely.',
  )
  return lines.join('\n')
}

export function reportSideEffectVendorWarnings(params: {
  emittedScriptMap: ReadonlyMap<string, string>
  resolvedConfig: ResolvedConfig
}): void {
  const hits = analyzeSideEffectVendorImports(params.emittedScriptMap)
  const message = formatSideEffectVendorWarningMessage(hits)
  if (message) {
    params.resolvedConfig.logger.warn(message)
  }
}
