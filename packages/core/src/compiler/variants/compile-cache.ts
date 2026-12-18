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

export class InternalCompilePageCache implements CompilePageCache {
  private readonly sfcByFile = new Map<string, CachedSfcEntry>()
  private readonly styleByKey = new Map<string, CachedStyleEntry>()

  getSfc(filePath: string, inlineSource?: string): CachedSfcEntry | null {
    const entry = this.sfcByFile.get(filePath)
    if (!entry) return null
    if (inlineSource !== undefined && entry.source !== inlineSource) return null
    return entry
  }

  setSfc(filePath: string, source: string, sfc: ParsedSfc, analyzed: AnalyzedScript): void {
    this.sfcByFile.set(filePath, { source, sfc, analyzed })
  }

  getStyle(filePath: string, scopeAttr: string, source: string): CompiledStyleResult | null {
    const entry = this.styleByKey.get(`${filePath}\0${scopeAttr}`)
    if (!entry || entry.source !== source) return null
    return entry.result
  }

  setStyle(filePath: string, scopeAttr: string, source: string, result: CompiledStyleResult): void {
    this.styleByKey.set(`${filePath}\0${scopeAttr}`, { source, result })
  }

  clear(): void {
    this.sfcByFile.clear()
    this.styleByKey.clear()
  }
}

export function createCompilePageCache(): CompilePageCache {
  return new InternalCompilePageCache()
}

export function asInternalCompileCache(
  cache: CompilePageCache | undefined,
): InternalCompilePageCache | null {
  return cache instanceof InternalCompilePageCache ? cache : null
}
