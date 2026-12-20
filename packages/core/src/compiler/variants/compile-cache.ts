import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import type { CompiledStyleResult } from '../../sfc/style.js'
import type { CompilePageCache } from '../../types.js'

interface CachedSfcEntry {
  source: string
  sfc: ParsedSfc
  analyzed: AnalyzedScript
}

interface CachedStyleEntry {
  source: string
  result: CompiledStyleResult
}

const DEFAULT_MAX_COMPILE_CACHE_ENTRIES = 2048

function getLruEntry<K, V>(map: Map<K, V>, key: K): V | undefined {
  const value = map.get(key)
  if (value !== undefined) {
    map.delete(key)
    map.set(key, value)
  }
  return value
}

function setLruEntry<K, V>(map: Map<K, V>, key: K, value: V, maxEntries: number): void {
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= maxEntries) {
    const oldest = map.keys().next()
    if (!oldest.done) {
      map.delete(oldest.value)
    }
  }
  map.set(key, value)
}

export class InternalCompilePageCache implements CompilePageCache {
  private readonly sfcByFile = new Map<string, CachedSfcEntry>()
  private readonly styleByKey = new Map<string, CachedStyleEntry>()
  private readonly maxEntries: number

  constructor(maxEntries = DEFAULT_MAX_COMPILE_CACHE_ENTRIES) {
    this.maxEntries = Math.max(1, maxEntries)
  }

  getSfc(filePath: string, inlineSource?: string): CachedSfcEntry | null {
    const entry = getLruEntry(this.sfcByFile, filePath)
    if (!entry) return null
    if (inlineSource !== undefined && entry.source !== inlineSource) return null
    return entry
  }

  setSfc(filePath: string, source: string, sfc: ParsedSfc, analyzed: AnalyzedScript): void {
    setLruEntry(this.sfcByFile, filePath, { source, sfc, analyzed }, this.maxEntries)
  }

  getStyle(filePath: string, scopeAttr: string, source: string): CompiledStyleResult | null {
    const entry = getLruEntry(this.styleByKey, `${filePath}\0${scopeAttr}`)
    if (!entry || entry.source !== source) return null
    return entry.result
  }

  setStyle(filePath: string, scopeAttr: string, source: string, result: CompiledStyleResult): void {
    setLruEntry(this.styleByKey, `${filePath}\0${scopeAttr}`, { source, result }, this.maxEntries)
  }

  clear(): void {
    this.sfcByFile.clear()
    this.styleByKey.clear()
  }
}

export function createCompilePageCache(maxEntries?: number): CompilePageCache {
  return new InternalCompilePageCache(maxEntries)
}

export function asInternalCompileCache(
  cache: CompilePageCache | undefined,
): InternalCompilePageCache | null {
  return cache instanceof InternalCompilePageCache ? cache : null
}
