import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  extractOxcModuleMetadata,
} from '@vue-static-template/core'
import { parseSync, type ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import type { VueStaticPluginOptions } from '../../types.js'
import { createLayoutAssetPaths, type LayoutAssetPaths } from '../build/layout-paths.js'

export interface SideEffectVendorImportHit {
  importerFileName: string
  sourcePath?: string
  vendorFileName: string
  vendorBytes: number
}

export interface SideEffectVendorSourceLookup {
  localModuleByFile?: ReadonlyMap<string, string>
  actualScriptByLogical?: ReadonlyMap<string, string>
  root?: string
  assetsDir?: string
}

function isBusinessScriptChunk(fileName: string, layout: LayoutAssetPaths): boolean {
  return layout.isBusinessJsChunk(fileName)
}

function resolveVendorImportTarget(
  importerFileName: string,
  specifier: string,
  layout: LayoutAssetPaths,
): string | null {
  const cleanSpecifier = specifier.split(/[?#]/)[0] ?? specifier
  if (!cleanSpecifier.startsWith('./') && !cleanSpecifier.startsWith('../')) {
    return null
  }
  const importerDir = path.posix.dirname(importerFileName.replace(/\\/g, '/'))
  const resolved = path.posix.normalize(path.posix.join(importerDir, cleanSpecifier))
  return resolved.startsWith(layout.vendorJsPrefix) ? resolved : null
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function analyzeSideEffectVendorImports(
  emittedScriptMap: ReadonlyMap<string, string>,
  chunkImportsByFile?: ReadonlyMap<string, readonly string[]>,
  sourceLookup?: SideEffectVendorSourceLookup,
): SideEffectVendorImportHit[] {
  const layout = createLayoutAssetPaths(sourceLookup?.assetsDir)
  const hits: SideEffectVendorImportHit[] = []
  const logicalByActual = new Map<string, string>()
  if (sourceLookup?.actualScriptByLogical) {
    for (const [logical, actual] of sourceLookup.actualScriptByLogical) {
      logicalByActual.set(actual, logical)
    }
  }
  const resolveSourcePath = (importerFileName: string): string | undefined => {
    const localMap = sourceLookup?.localModuleByFile
    if (!localMap) return undefined
    const absSource =
      localMap.get(importerFileName) ?? localMap.get(logicalByActual.get(importerFileName) ?? '')
    if (!absSource) return undefined
    const rel = sourceLookup?.root
      ? path.relative(sourceLookup.root, absSource).split(path.sep).join('/')
      : absSource.replace(/\\/g, '/')
    return rel.length > 0 ? rel : undefined
  }

  for (const [importerFileName, code] of emittedScriptMap) {
    if (!isBusinessScriptChunk(importerFileName, layout)) continue
    if (
      chunkImportsByFile &&
      !(chunkImportsByFile.get(importerFileName) ?? []).some((dep) =>
        dep.startsWith(layout.vendorJsPrefix),
      )
    ) {
      continue
    }

    const parsed = parseSync(importerFileName, code, {
      lang: 'ts',
      sourceType: 'module',
      preserveParens: false,
    })
    if (parsed.errors.length > 0) continue

    const sourcePath = resolveSourcePath(importerFileName)
    const seenVendors = new Set<string>()
    for (const imp of extractOxcModuleMetadata(code, parsed.module).imports) {
      if (!imp.isSideEffectOnly) continue

      const vendorFileName = resolveVendorImportTarget(importerFileName, imp.source, layout)
      if (!vendorFileName || seenVendors.has(vendorFileName)) continue
      seenVendors.add(vendorFileName)

      const vendorCode = emittedScriptMap.get(vendorFileName)
      const vendorBytes = vendorCode !== undefined ? Buffer.byteLength(vendorCode, 'utf-8') : 0
      hits.push({
        importerFileName,
        ...(sourcePath ? { sourcePath } : {}),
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
    const sourceLabel = hit.sourcePath ? ` (from ${hit.sourcePath})` : ''
    const sizeLabel = hit.vendorBytes > 0 ? ` (${formatKb(hit.vendorBytes)})` : ''
    lines.push(`  - ${hit.importerFileName}${sourceLabel} -> ${hit.vendorFileName}${sizeLabel}`)
  }
  lines.push(
    '  Tip: If this third-party package is only used at build time, split browser-side utility functions into a separate `.ts` module so Rolldown can eliminate the vendor dependency completely.',
  )
  return lines.join('\n')
}

export function reportSideEffectVendorWarnings(params: {
  emittedScriptMap: ReadonlyMap<string, string>
  resolvedConfig: ResolvedConfig
  chunkImportsByFile?: ReadonlyMap<string, readonly string[]>
  localModuleByFile?: ReadonlyMap<string, string>
  actualScriptByLogical?: ReadonlyMap<string, string>
  pluginOptions?: VueStaticPluginOptions
}): void {
  const severity = resolveDiagnosticSeverity(
    'BARE_SIDE_EFFECT_VENDOR',
    'warn',
    params.pluginOptions,
  )
  if (severity === 'off') return
  const hits = analyzeSideEffectVendorImports(params.emittedScriptMap, params.chunkImportsByFile, {
    localModuleByFile: params.localModuleByFile,
    actualScriptByLogical: params.actualScriptByLogical,
    root: params.resolvedConfig.root,
    assetsDir: params.resolvedConfig.build?.assetsDir,
  })
  const message = formatSideEffectVendorWarningMessage(hits)
  if (message) {
    const first = hits[0]!
    const diag = enrichCompileDiagnostic({
      code: 'BARE_SIDE_EFFECT_VENDOR',
      severity,
      file: first.sourcePath ?? first.importerFileName,
      message,
    })
    params.pluginOptions?.onDiagnostic?.(diag)
    if (severity === 'error') throw new VueStaticCompileError(diag)
    params.resolvedConfig.logger.warn(message)
  }
}
