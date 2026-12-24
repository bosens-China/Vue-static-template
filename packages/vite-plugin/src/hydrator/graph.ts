import fs from 'node:fs'
import path from 'node:path'
import type { CompilePageResult, StaticDataResolver } from '@vue-static-template/core'
import { normalizeFsPath } from '../path-utils.js'
import { scanStoreModule, type ScannedStoreDefinition, type ScannedStoreModule } from './scan.js'

const JS_TS_EXT_RE = /\.[cm]?[jt]sx?$/i
const DECL_EXT_RE = /\.d\.[cm]?ts$/i
const FRAMEWORK_SELF_RE = /(?:^|\/)@vue-static-template\/(?:core|use)(?:\/|$)/

export interface StoreHeadHydrationEntry {
  storage: 'local' | 'session'
  key: string
  htmlAttrs: ReadonlyArray<readonly [stateKey: string, attrName: string]>
}

export interface PageStoreHeadHydrationResult {
  entries: StoreHeadHydrationEntry[]
  /** Normalized absolute paths of local `.ts`/`.js` files traversed during store discovery. */
  trackedFiles: string[]
}

type ExportDemand = '*' | Set<string>

function isScannableCodeFile(filePath: string): boolean {
  const clean = filePath.split('?')[0] ?? filePath
  return (
    JS_TS_EXT_RE.test(clean) &&
    !DECL_EXT_RE.test(clean) &&
    !FRAMEWORK_SELF_RE.test(normalizeFsPath(clean))
  )
}

function mergeDemand(
  existing: ExportDemand | undefined,
  incoming: ExportDemand,
): ExportDemand | null {
  if (existing === '*') return null
  if (incoming === '*') return '*'
  if (!existing) return new Set(incoming)
  const delta = new Set<string>()
  for (const name of incoming) {
    if (!existing.has(name)) {
      existing.add(name)
      delta.add(name)
    }
  }
  return delta.size > 0 ? delta : null
}

function recordSeedDemand(
  seeds: Map<string, ExportDemand>,
  filePath: string,
  demand: ExportDemand,
): void {
  const norm = normalizeFsPath(path.resolve(filePath))
  const existing = seeds.get(norm)
  if (existing === '*') return
  if (demand === '*') {
    seeds.set(norm, '*')
    return
  }
  if (!existing) {
    seeds.set(norm, new Set(demand))
    return
  }
  for (const name of demand) existing.add(name)
}

function demandFromImport(imp: {
  isSideEffectOnly: boolean
  hasNamespace: boolean
  hasDefault: boolean
  named: readonly string[]
}): ExportDemand {
  if (imp.isSideEffectOnly || imp.hasNamespace) return '*'
  const names = new Set<string>(imp.named)
  if (imp.hasDefault) names.add('default')
  return names.size > 0 ? names : '*'
}

function storeMatchesDemand(store: ScannedStoreDefinition, demand: ExportDemand): boolean {
  if (demand === '*' || store.exportedNames === null) return true
  return store.exportedNames.some((name) => demand.has(name))
}

function deduplicateEntries(
  rawStores: readonly ScannedStoreDefinition[],
): StoreHeadHydrationEntry[] {
  const byBucket = new Map<
    string,
    { storage: 'local' | 'session'; key: string; attrs: Map<string, string> }
  >()
  for (const store of rawStores) {
    const bucketKey = `${store.storage}\0${store.key}`
    let bucket = byBucket.get(bucketKey)
    if (!bucket) {
      bucket = { storage: store.storage, key: store.key, attrs: new Map() }
      byBucket.set(bucketKey, bucket)
    }
    for (const [stateKey, attrName] of store.htmlAttrs) {
      if (!bucket.attrs.has(stateKey)) bucket.attrs.set(stateKey, attrName)
    }
  }
  const entries: StoreHeadHydrationEntry[] = []
  for (const bucket of byBucket.values()) {
    if (bucket.attrs.size === 0) continue
    entries.push({
      storage: bucket.storage,
      key: bucket.key,
      htmlAttrs: Array.from(bucket.attrs.entries()),
    })
  }
  return entries
}

export function collectPageStoreHeadHydrations(params: {
  result: Pick<CompilePageResult, 'scripts' | 'localModules'>
  resolveImport?: StaticDataResolver['resolveImport']
  readFile?: (filePath: string) => string
  cache?: Map<string, ScannedStoreModule>
}): PageStoreHeadHydrationResult {
  const { result, resolveImport, cache } = params
  const localModules = result.localModules ?? []
  if (localModules.length === 0 && result.scripts.length === 0) {
    return { entries: [], trackedFiles: [] }
  }

  const readFile = params.readFile ?? ((filePath: string) => fs.readFileSync(filePath, 'utf-8'))
  const localByLogical = new Map<string, string>()
  const absByNorm = new Map<string, string>()
  for (const mod of localModules) {
    localByLogical.set(mod.fileName, mod.sourcePath)
    absByNorm.set(normalizeFsPath(path.resolve(mod.sourcePath)), mod.sourcePath)
  }

  const seeds = new Map<string, ExportDemand>()
  const matchedStores: ScannedStoreDefinition[] = []

  // Scan compiled page/component scripts: extract exact imported bindings for `localModules`
  // and catch any inline `defineStore(...)` defined directly inside a `.vue` `<script setup>`.
  for (const script of result.scripts) {
    if (!script.code.trim()) continue
    const scanned = scanStoreModule(script.fileName, script.code)
    for (const store of scanned.stores) matchedStores.push(store)

    if (localByLogical.size === 0) continue
    const scriptDir = path.posix.dirname(script.fileName)
    for (const imp of scanned.imports) {
      if (!imp.specifier.startsWith('./') && !imp.specifier.startsWith('../')) continue
      const targetLogical = path.posix.normalize(path.posix.join(scriptDir, imp.specifier))
      const sourcePath = localByLogical.get(targetLogical)
      if (!sourcePath) continue
      recordSeedDemand(seeds, sourcePath, demandFromImport(imp))
    }
  }

  // Fallback safety: if a localModule wasn't matched via relative import, still inspect it.
  for (const mod of localModules) {
    const norm = normalizeFsPath(path.resolve(mod.sourcePath))
    if (!seeds.has(norm)) seeds.set(norm, '*')
  }

  const getScannedModule = (absPath: string, normPath: string): ScannedStoreModule | null => {
    const cached = cache?.get(normPath)
    if (cached) return cached
    let source: string
    try {
      source = readFile(absPath)
    } catch {
      return null
    }
    const scanned = scanStoreModule(absPath, source)
    cache?.set(normPath, scanned)
    return scanned
  }

  const visitedDemand = new Map<string, ExportDemand>()
  const trackedFiles: string[] = []
  const trackedSet = new Set<string>()
  const queue: Array<{ normPath: string; absPath: string; demand: ExportDemand }> = []

  for (const [normPath, demand] of seeds) {
    const absPath = absByNorm.get(normPath) ?? normPath
    if (!isScannableCodeFile(absPath)) continue
    visitedDemand.set(normPath, demand === '*' ? '*' : new Set(demand))
    queue.push({ normPath, absPath, demand })
  }

  const enqueue = (targetAbs: string, demand: ExportDemand): void => {
    if (!isScannableCodeFile(targetAbs)) return
    const targetNorm = normalizeFsPath(path.resolve(targetAbs))
    const existing = visitedDemand.get(targetNorm)
    const nextDelta = mergeDemand(existing, demand)
    if (!nextDelta) return
    if (!existing) {
      visitedDemand.set(targetNorm, nextDelta === '*' ? '*' : new Set(nextDelta))
    } else if (nextDelta === '*') {
      visitedDemand.set(targetNorm, '*')
    }
    queue.push({ normPath: targetNorm, absPath: targetAbs, demand: nextDelta })
  }

  while (queue.length > 0) {
    const current = queue.shift()!
    if (!trackedSet.has(current.normPath)) {
      trackedSet.add(current.normPath)
      trackedFiles.push(current.normPath)
    }

    const scanned = getScannedModule(current.absPath, current.normPath)
    if (!scanned) continue

    for (const store of scanned.stores) {
      if (storeMatchesDemand(store, current.demand)) matchedStores.push(store)
    }

    if (!resolveImport) continue

    for (const reExp of scanned.reExports) {
      let targetDemand: ExportDemand | null = null
      if (current.demand === '*') {
        targetDemand =
          reExp.exportAll || reExp.namespaceExportName !== null
            ? '*'
            : new Set(reExp.named.map((n) => n.importedName))
      } else {
        const needed = new Set<string>()
        if (reExp.namespaceExportName && current.demand.has(reExp.namespaceExportName)) {
          targetDemand = '*'
        } else {
          for (const n of reExp.named) {
            if (current.demand.has(n.exportName)) needed.add(n.importedName)
          }
          if (reExp.exportAll) {
            for (const name of current.demand) needed.add(name)
          }
          if (needed.size > 0) targetDemand = needed
        }
      }
      if (!targetDemand) continue
      const resolved = resolveImport(reExp.specifier, current.absPath)
      if (resolved) enqueue(resolved, targetDemand)
    }

    for (const imp of scanned.imports) {
      const resolved = resolveImport(imp.specifier, current.absPath)
      if (!resolved) continue
      enqueue(resolved, demandFromImport(imp))
    }
  }

  return {
    entries: deduplicateEntries(matchedStores),
    trackedFiles,
  }
}
