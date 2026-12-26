import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
  type CompiledAsset,
  type CompiledLocalModule,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../../diagnostics/index.js'
import type { CachedPageCompilation, VueStaticPluginOptions } from '../../../types.js'
import { measureTransitiveLocalModules, type ParsedLocalModuleInfo } from './local-module-size.js'

export type { ParsedLocalModuleInfo }

export const DEFAULT_LARGE_PAGE_SCRIPT_BYTES = 48 * 1024

const BUSINESS_SCRIPT_PREFIXES = [
  'assets/js/pages/',
  'assets/js/components/',
  'assets/js/composables/',
  'assets/js/utils/',
  'assets/js/chunks/',
]

const PAGE_DATA_SCRIPT_PREFIXES = ['assets/js/pages/', 'assets/js/composables/', 'assets/js/utils/']

export interface PageScriptContributor {
  fileName: string
  bytes: number
}

export interface LargePageScriptHit {
  htmlFileName: string
  entryFile: string
  totalBytes: number
  contributors: PageScriptContributor[]
}

export function resolveLargePageScriptThreshold(options?: VueStaticPluginOptions): number {
  const value = options?.largePageScriptThreshold
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_LARGE_PAGE_SCRIPT_BYTES
}

function isBusinessScriptFile(fileName: string): boolean {
  const normalized = fileName.replace(/\\/g, '/')
  return BUSINESS_SCRIPT_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

function isPageOrLocalDataScript(fileName: string): boolean {
  const normalized = fileName.replace(/\\/g, '/')
  return PAGE_DATA_SCRIPT_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

function resolvePageEntryLogicalScripts(
  scripts: readonly CompiledAsset[],
  pagePrefix: string,
  sharedEntry?: string,
): string[] {
  if (sharedEntry) return [sharedEntry]
  const nonEmpty = scripts.filter((s) => s.code.trim().length > 0)
  if (nonEmpty.length === 0) return []
  const pageEntry = `assets/js/pages/${pagePrefix}.js`
  if (nonEmpty.some((s) => s.fileName === pageEntry)) return [pageEntry]
  return nonEmpty.map((s) => s.fileName)
}

function createLargePageScriptDiagnostic(
  hit: LargePageScriptHit,
  thresholdBytes: number,
  severity: 'error' | 'warn',
): CompileDiagnostic {
  const topContributors = hit.contributors
    .slice(0, 5)
    .map((c) => `${c.fileName} (${formatKb(c.bytes)})`)
    .join(', ')
  const suffix = topContributors ? ` [${topContributors}]` : ''
  return enrichCompileDiagnostic({
    code: 'LARGE_PAGE_SCRIPT',
    severity,
    file: hit.entryFile,
    message: `Page "${hit.htmlFileName}" emits ${formatKb(hit.totalBytes)} of client-side business JS, exceeding the ${formatKb(thresholdBytes)} threshold${suffix}.`,
    hint: 'Avoid referencing large compile-time static datasets inside client-side reactive code (`computed`, watchers, event handlers), or move large datasets into a static `.json.ts` endpoint loaded on demand via `fetch()`. Raise `largePageScriptThreshold` or set `diagnostics.rules.LARGE_PAGE_SCRIPT` to `off` to silence this.',
  })
}

export function collectBuildLargePageScriptHits(params: {
  compiledList: readonly CachedPageCompilation[]
  sharedBatchScripts: ReadonlyMap<string, string>
  actualScriptByLogical: ReadonlyMap<string, string>
  emittedScriptMap: ReadonlyMap<string, string>
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>
  thresholdBytes: number
}): LargePageScriptHit[] {
  const {
    compiledList,
    sharedBatchScripts,
    actualScriptByLogical,
    emittedScriptMap,
    chunkImportsByFile,
    thresholdBytes,
  } = params

  const bytesByFile = new Map<string, number>()
  const getBytes = (fileName: string): number => {
    const cached = bytesByFile.get(fileName)
    if (cached !== undefined) return cached
    const code = emittedScriptMap.get(fileName)
    const size = code ? Buffer.byteLength(code, 'utf-8') : 0
    bytesByFile.set(fileName, size)
    return size
  }

  const hits: LargePageScriptHit[] = []
  for (const compiled of compiledList) {
    const logicalEntries = resolvePageEntryLogicalScripts(
      compiled.result.scripts,
      compiled.route.pagePrefix,
      sharedBatchScripts.get(compiled.route.htmlFileName),
    )
    if (logicalEntries.length === 0) continue

    const visited = new Set<string>()
    const queue: string[] = []
    for (const logical of logicalEntries) {
      const actual = actualScriptByLogical.get(logical) ?? logical
      if (!visited.has(actual)) {
        visited.add(actual)
        queue.push(actual)
      }
    }

    const contributors: PageScriptContributor[] = []
    let totalBytes = 0
    while (queue.length > 0) {
      const file = queue.shift()!
      if (isBusinessScriptFile(file)) {
        const bytes = getBytes(file)
        if (bytes > 0 && (isPageOrLocalDataScript(file) || bytes > thresholdBytes)) {
          totalBytes += bytes
          contributors.push({ fileName: file, bytes })
        }
      }
      for (const imp of chunkImportsByFile.get(file) ?? []) {
        if (!visited.has(imp) && isBusinessScriptFile(imp)) {
          visited.add(imp)
          queue.push(imp)
        }
      }
    }

    if (totalBytes > thresholdBytes) {
      contributors.sort((a, b) => b.bytes - a.bytes)
      hits.push({
        htmlFileName: compiled.route.htmlFileName,
        entryFile: compiled.route.entryFile,
        totalBytes,
        contributors,
      })
    }
  }

  hits.sort((a, b) => b.totalBytes - a.totalBytes)
  return hits
}

/** Reports pages whose emitted client-side business JS exceeds `largePageScriptThreshold`. */
export function reportLargePageScripts(params: {
  compiledList: readonly CachedPageCompilation[]
  sharedBatchScripts: ReadonlyMap<string, string>
  actualScriptByLogical: ReadonlyMap<string, string>
  emittedScriptMap: ReadonlyMap<string, string>
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
}): void {
  const { resolvedConfig, pluginOptions } = params
  const severity = resolveDiagnosticSeverity('LARGE_PAGE_SCRIPT', 'warn', pluginOptions)
  if (severity === 'off') return
  const thresholdBytes = resolveLargePageScriptThreshold(pluginOptions)
  const hits = collectBuildLargePageScriptHits({ ...params, thresholdBytes })
  if (hits.length === 0) return

  const diagnostics = hits.map((hit) =>
    createLargePageScriptDiagnostic(hit, thresholdBytes, severity),
  )
  for (const diag of diagnostics) pluginOptions?.onDiagnostic?.(diag)
  if (severity === 'error') throw new VueStaticCompileError(diagnostics[0]!)
  for (const diag of diagnostics) {
    resolvedConfig.logger.warn(
      `[vite-plugin-vue-static] [LARGE_PAGE_SCRIPT] ${diag.message}\n  Hint: ${diag.hint}`,
    )
  }
}

/**
 * Checks a single compiled route during `vue-static check --full` against
 * `largePageScriptThreshold` using emitted script bytes plus transitive local module closure.
 */
export function checkCompiledPageLargeScript(params: {
  htmlFileName: string
  entryFile: string
  scripts: readonly CompiledAsset[]
  localModules?: readonly CompiledLocalModule[]
  resolver?: Pick<StaticDataResolver, 'resolveImport'>
  root: string
  thresholdBytes: number
  moduleMetaCache: Map<string, ParsedLocalModuleInfo | null>
}): CompileDiagnostic | null {
  const { htmlFileName, entryFile, scripts, localModules, resolver, root, thresholdBytes } = params
  const contributors: PageScriptContributor[] = []
  let totalBytes = 0

  for (const script of scripts) {
    if (!script.code.trim()) continue
    const bytes = Buffer.byteLength(script.code, 'utf-8')
    if (isPageOrLocalDataScript(script.fileName) || bytes > thresholdBytes) {
      totalBytes += bytes
      contributors.push({ fileName: script.fileName, bytes })
    }
  }

  for (const item of measureTransitiveLocalModules({
    scripts,
    localModules,
    resolver,
    root,
    moduleMetaCache: params.moduleMetaCache,
  })) {
    totalBytes += item.bytes
    contributors.push(item)
  }

  if (totalBytes <= thresholdBytes) return null
  contributors.sort((a, b) => b.bytes - a.bytes)
  return createLargePageScriptDiagnostic(
    { htmlFileName, entryFile, totalBytes, contributors },
    thresholdBytes,
    'warn',
  )
}
