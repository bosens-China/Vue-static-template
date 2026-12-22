import fs from 'node:fs'
import path from 'node:path'
import {
  extractOxcModuleMetadata,
  type CompiledAsset,
  type CompiledLocalModule,
  type OxcModuleRecord,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { parseSync } from 'vite'

const LOCAL_CODE_EXT_RE = /\.(?:[cm]?ts|[cm]?js|json)$/i
const NODE_MODULES_SEG_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/

interface ExportSpanInfo {
  start: number
  end: number
  names: string[]
  isReExport: boolean
}

export interface ParsedLocalModuleInfo {
  source: string
  totalBytes: number
  imports: Array<{
    specifier: string
    all: boolean
    named: string[]
  }>
  reExports: string[]
  exports: ExportSpanInfo[]
}

export function readLocalModuleInfo(
  absPath: string,
  cache: Map<string, ParsedLocalModuleInfo | null>,
): ParsedLocalModuleInfo | null {
  if (cache.has(absPath)) return cache.get(absPath)!
  let source: string
  try {
    source = fs.readFileSync(absPath, 'utf-8')
  } catch {
    cache.set(absPath, null)
    return null
  }
  const totalBytes = Buffer.byteLength(source, 'utf-8')
  if (absPath.endsWith('.json')) {
    const info: ParsedLocalModuleInfo = {
      source,
      totalBytes,
      imports: [],
      reExports: [],
      exports: [],
    }
    cache.set(absPath, info)
    return info
  }
  const lang = /\.[cm]?ts$/i.test(absPath) ? 'ts' : 'js'
  const parsed = parseSync(absPath, source, { lang, sourceType: 'module' })
  if (parsed.errors.length > 0) {
    const info: ParsedLocalModuleInfo = {
      source,
      totalBytes,
      imports: [],
      reExports: [],
      exports: [],
    }
    cache.set(absPath, info)
    return info
  }
  const mod = parsed.module as unknown as OxcModuleRecord & {
    staticExports?: Array<{
      start: number
      end: number
      entries: Array<{
        moduleRequest?: { value: string } | null
        exportName?: { kind?: string; name?: string | null }
        isType?: boolean
      }>
    }>
  }
  const meta = extractOxcModuleMetadata(source, mod)
  const imports: ParsedLocalModuleInfo['imports'] = []
  for (const imp of meta.imports) {
    if (imp.isTypeOnly) continue
    imports.push({
      specifier: imp.source,
      all: imp.isSideEffectOnly || imp.hasDefault || imp.hasNamespace || imp.named.length === 0,
      named: imp.named,
    })
  }
  const reExports: string[] = []
  const exports: ExportSpanInfo[] = []
  for (const exp of mod.staticExports ?? []) {
    const names: string[] = []
    let isReExport = false
    for (const entry of exp.entries) {
      if (entry.isType) continue
      if (entry.moduleRequest?.value) {
        isReExport = true
        reExports.push(entry.moduleRequest.value)
      } else if (entry.exportName?.name) {
        names.push(entry.exportName.name)
      }
    }
    if (names.length > 0 || isReExport) {
      exports.push({ start: exp.start, end: exp.end, names, isReExport })
    }
  }
  const info: ParsedLocalModuleInfo = { source, totalBytes, imports, reExports, exports }
  cache.set(absPath, info)
  return info
}

function estimateReachableModuleBytes(
  info: ParsedLocalModuleInfo,
  demand: { all: boolean; named: Set<string> },
): number {
  if (demand.all || info.exports.length === 0) return info.totalBytes
  const deadSpans = info.exports.filter(
    (e) => !e.isReExport && e.names.length > 0 && e.names.every((n) => !demand.named.has(n)),
  )
  if (deadSpans.length === 0) return info.totalBytes
  const sorted = [...deadSpans].sort((a, b) => a.start - b.start)
  let keptText = ''
  let cursor = 0
  for (const span of sorted) {
    if (span.start > cursor) keptText += info.source.slice(cursor, span.start)
    cursor = Math.max(cursor, span.end)
  }
  if (cursor < info.source.length) keptText += info.source.slice(cursor)

  const deadSet = new Set(sorted)
  const liveTexts = [keptText]
  const idRegexCache = new Map<string, RegExp>()
  const matchesLive = (name: string): boolean => {
    let re = idRegexCache.get(name)
    if (!re) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      re = new RegExp(`(?<![\\w$])${escaped}(?![\\w$])`)
      idRegexCache.set(name, re)
    }
    return liveTexts.some((txt) => re!.test(txt))
  }
  let changed = true
  while (changed) {
    changed = false
    for (const span of [...deadSet]) {
      if (span.names.some(matchesLive)) {
        deadSet.delete(span)
        liveTexts.push(info.source.slice(span.start, span.end))
        changed = true
      }
    }
  }
  let subtracted = 0
  for (const span of deadSet) {
    subtracted += Buffer.byteLength(info.source.slice(span.start, span.end), 'utf-8')
  }
  return Math.max(0, info.totalBytes - subtracted)
}

function collectDirectScriptDemands(
  scripts: readonly CompiledAsset[],
  localModules: readonly CompiledLocalModule[],
): Map<string, { all: boolean; named: Set<string> }> {
  const pathByLogical = new Map<string, string>()
  for (const mod of localModules) {
    if (!mod.isExternalPackage) pathByLogical.set(mod.fileName.replace(/\\/g, '/'), mod.sourcePath)
  }
  const demands = new Map<string, { all: boolean; named: Set<string> }>()
  for (const script of scripts) {
    if (!script.code.trim()) continue
    const parsed = parseSync(script.fileName, script.code, { lang: 'js', sourceType: 'module' })
    if (parsed.errors.length > 0) continue
    const meta = extractOxcModuleMetadata(script.code, parsed.module as unknown as OxcModuleRecord)
    const fromDir = path.posix.dirname(script.fileName.replace(/\\/g, '/'))
    for (const imp of meta.imports) {
      if (imp.isTypeOnly || (!imp.source.startsWith('./') && !imp.source.startsWith('../'))) {
        continue
      }
      const targetLogical = path.posix.normalize(path.posix.join(fromDir, imp.source))
      const absPath = pathByLogical.get(targetLogical)
      if (!absPath) continue
      let entry = demands.get(absPath)
      if (!entry) {
        entry = { all: false, named: new Set<string>() }
        demands.set(absPath, entry)
      }
      if (imp.isSideEffectOnly || imp.hasDefault || imp.hasNamespace || imp.named.length === 0) {
        entry.all = true
      } else {
        for (const n of imp.named) entry.named.add(n)
      }
    }
  }
  return demands
}

export function measureTransitiveLocalModules(params: {
  scripts: readonly CompiledAsset[]
  localModules?: readonly CompiledLocalModule[]
  resolver?: Pick<StaticDataResolver, 'resolveImport'>
  root: string
  moduleMetaCache: Map<string, ParsedLocalModuleInfo | null>
}): Array<{ fileName: string; bytes: number }> {
  const { scripts, localModules, resolver, root, moduleMetaCache } = params
  const rootLocalModules = (localModules ?? []).filter((m) => !m.isExternalPackage)
  if (rootLocalModules.length === 0) return []

  const demandsByPath = collectDirectScriptDemands(scripts, rootLocalModules)
  const queue: string[] = []
  const visited = new Set<string>()
  const enqueue = (absPath: string, demand: { all: boolean; named: readonly string[] }): void => {
    const prev = demandsByPath.get(absPath)
    if (!prev) {
      demandsByPath.set(absPath, { all: demand.all, named: new Set(demand.named) })
    } else {
      if (demand.all) prev.all = true
      for (const n of demand.named) prev.named.add(n)
    }
    if (!visited.has(absPath)) {
      visited.add(absPath)
      queue.push(absPath)
    }
  }

  for (const mod of rootLocalModules) {
    const existing = demandsByPath.get(mod.sourcePath)
    enqueue(
      mod.sourcePath,
      existing ? { all: existing.all, named: [...existing.named] } : { all: true, named: [] },
    )
  }

  while (queue.length > 0) {
    const absPath = queue.shift()!
    const info = readLocalModuleInfo(absPath, moduleMetaCache)
    if (!info || !resolver) continue
    for (const imp of info.imports) {
      const cleanSpec = imp.specifier.split(/[?#]/)[0] ?? imp.specifier
      if (!cleanSpec || cleanSpec.endsWith('.css') || cleanSpec.endsWith('.vue')) continue
      const resolved = resolver.resolveImport(cleanSpec, absPath)
      if (!resolved || NODE_MODULES_SEG_RE.test(resolved) || !LOCAL_CODE_EXT_RE.test(resolved)) {
        continue
      }
      enqueue(resolved, { all: imp.all, named: imp.named })
    }
    for (const reExp of info.reExports) {
      const cleanSpec = reExp.split(/[?#]/)[0] ?? reExp
      const resolved = resolver.resolveImport(cleanSpec, absPath)
      if (!resolved || NODE_MODULES_SEG_RE.test(resolved) || !LOCAL_CODE_EXT_RE.test(resolved)) {
        continue
      }
      enqueue(resolved, { all: true, named: [] })
    }
  }

  const out: Array<{ fileName: string; bytes: number }> = []
  for (const absPath of visited) {
    const info = readLocalModuleInfo(absPath, moduleMetaCache)
    if (!info) continue
    const demand = demandsByPath.get(absPath) ?? { all: true, named: new Set<string>() }
    const bytes = estimateReachableModuleBytes(info, demand)
    if (bytes > 0) {
      const rel = path.relative(root, absPath).split(path.sep).join('/')
      out.push({ fileName: rel || absPath, bytes })
    }
  }
  return out
}
