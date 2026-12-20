import type { Expression, Program } from 'oxc-parser'

export type FormatParser = 'html' | 'css' | 'js'

export type CodeFormatter = (code: string, parser: FormatParser) => string | Promise<string>

export type FormatOption = boolean | CodeFormatter

export interface ScriptSyntaxError {
  message: string
  offset: number
}

export interface ScriptParseResult {
  program: Program
  error: ScriptSyntaxError | null
}

export interface JsExpressionParseResult {
  expr: Expression
  offsetShift: number
}

export interface StaticModuleSource {
  value: string
  start: number
  end: number
}

export interface ScannedStaticImport {
  source: string
  start: number
  end: number
  sourceStart: number
  sourceEnd: number
  isTypeOnly: boolean
  isSideEffectOnly: boolean
  hasDefault: boolean
  hasNamespace: boolean
  named: string[]
}

export interface ModuleMetadataResult {
  hasError: boolean
  error?: ScriptSyntaxError | null
  hasImportMeta?: boolean
  importMetas?: Array<{ start: number; end: number }>
  sources: StaticModuleSource[]
  imports: ScannedStaticImport[]
}

export interface OxcModuleSpan {
  readonly start: number
  readonly end: number
}

export interface OxcModuleValueSpan extends OxcModuleSpan {
  readonly value: string
}

export interface OxcStaticImportEntry {
  readonly importName: {
    readonly kind: string
    readonly name: string | null
  }
  readonly localName: {
    readonly value: string
  }
  readonly isType: boolean
}

export interface OxcStaticImport extends OxcModuleSpan {
  readonly moduleRequest: OxcModuleValueSpan
  readonly entries: readonly OxcStaticImportEntry[]
}

export interface OxcStaticExportEntry {
  readonly moduleRequest: OxcModuleValueSpan | null
  readonly isType: boolean
}

export interface OxcStaticExport {
  readonly entries: readonly OxcStaticExportEntry[]
}

export interface OxcDynamicImport extends OxcModuleSpan {
  readonly moduleRequest: OxcModuleSpan
}

export interface OxcModuleRecord {
  readonly staticImports: readonly OxcStaticImport[]
  readonly staticExports: readonly OxcStaticExport[]
  readonly dynamicImports?: readonly OxcDynamicImport[]
  readonly importMetas?: readonly OxcModuleSpan[]
}

const IMPORT_TYPE_PREFIX_RE = /^import(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*)+type\b/
const HEX2_RE = /^[0-9a-fA-F]{2}$/
const HEX4_RE = /^[0-9a-fA-F]{4}$/
const HEX_ANY_RE = /^[0-9a-fA-F]+$/

function parseExactJsStringLiteral(raw: string): string | null {
  if (raw.length < 2) return null
  const quote = raw[0]
  if (quote !== "'" && quote !== '"') return null

  let out = ''
  let i = 1
  while (i < raw.length) {
    const ch = raw[i]!
    if (ch === quote) return i === raw.length - 1 ? out : null
    if (ch === '\n' || ch === '\r') return null
    if (ch !== '\\') {
      out += ch
      i++
      continue
    }
    i++
    if (i >= raw.length) return null
    const esc = raw[i]!
    if (esc === 'n') out += '\n'
    else if (esc === 'r') out += '\r'
    else if (esc === 't') out += '\t'
    else if (esc === 'b') out += '\b'
    else if (esc === 'f') out += '\f'
    else if (esc === 'v') out += '\v'
    else if (esc === '0') {
      const next = raw[i + 1]
      if (next !== undefined && next >= '0' && next <= '9') return null
      out += '\0'
    } else if (esc === '\n') {
      // Line continuation
    } else if (esc === '\r') {
      if (raw[i + 1] === '\n') i++
    } else if (esc === 'x') {
      const hex = raw.slice(i + 1, i + 3)
      if (!HEX2_RE.test(hex)) return null
      out += String.fromCharCode(parseInt(hex, 16))
      i += 2
    } else if (esc === 'u') {
      if (raw[i + 1] === '{') {
        const close = raw.indexOf('}', i + 2)
        if (close === -1) return null
        const hex = raw.slice(i + 2, close)
        if (!HEX_ANY_RE.test(hex)) return null
        const cp = parseInt(hex, 16)
        if (cp > 0x10ffff) return null
        out += String.fromCodePoint(cp)
        i = close
      } else {
        const hex = raw.slice(i + 1, i + 5)
        if (!HEX4_RE.test(hex)) return null
        out += String.fromCharCode(parseInt(hex, 16))
        i += 4
      }
    } else {
      out += esc
    }
    i++
  }
  return null
}

export function extractOxcModuleMetadata(
  code: string,
  oxcModule: OxcModuleRecord,
): ModuleMetadataResult & {
  hasImportMeta: boolean
  importMetas: Array<{ start: number; end: number }>
} {
  const sourceByStart = new Map<number, StaticModuleSource>()
  const imports: ScannedStaticImport[] = []

  for (const imp of oxcModule.staticImports) {
    const req = imp.moduleRequest
    if (!sourceByStart.has(req.start)) {
      sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
    }

    if (imp.entries.length === 0) {
      const hasTypePrefix = IMPORT_TYPE_PREFIX_RE.test(code.slice(imp.start, imp.end).trimStart())
      imports.push({
        source: req.value,
        start: imp.start,
        end: imp.end,
        sourceStart: req.start,
        sourceEnd: req.end,
        isTypeOnly: hasTypePrefix,
        isSideEffectOnly: !hasTypePrefix,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      continue
    }

    let hasDefault = false
    let hasNamespace = false
    let hasRuntimeEntry = false
    const named: string[] = []
    for (const entry of imp.entries) {
      if (entry.isType) continue
      hasRuntimeEntry = true
      if (entry.importName.kind === 'Default') {
        hasDefault = true
      } else if (entry.importName.kind === 'NamespaceObject') {
        hasNamespace = true
      } else if (entry.importName.kind === 'Name') {
        named.push(entry.importName.name ?? entry.localName.value)
      }
    }

    imports.push({
      source: req.value,
      start: imp.start,
      end: imp.end,
      sourceStart: req.start,
      sourceEnd: req.end,
      isTypeOnly: !hasRuntimeEntry,
      isSideEffectOnly: false,
      hasDefault,
      hasNamespace,
      named,
    })
  }

  for (const exp of oxcModule.staticExports) {
    for (const entry of exp.entries) {
      if (entry.isType) continue
      const req = entry.moduleRequest
      if (req && !sourceByStart.has(req.start)) {
        sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
      }
    }
  }

  for (const dyn of oxcModule.dynamicImports ?? []) {
    const req = dyn.moduleRequest
    if (sourceByStart.has(req.start)) continue
    const literalValue = parseExactJsStringLiteral(code.slice(req.start, req.end))
    if (literalValue !== null) {
      sourceByStart.set(req.start, { value: literalValue, start: req.start, end: req.end })
    }
  }

  const importMetas = (oxcModule.importMetas ?? []).map((m) => ({
    start: m.start,
    end: m.end,
  }))
  const sources = [...sourceByStart.values()].sort((a, b) => a.start - b.start)

  return {
    hasError: false,
    error: null,
    hasImportMeta: importMetas.length > 0,
    importMetas,
    sources,
    imports,
  }
}

export interface CompilerRuntime {
  parseScriptAst(code: string, enableJsx?: boolean): ScriptParseResult
  parseJsExpression(code: string): JsExpressionParseResult
  stripTypeScript(code: string, filename?: string): string
  formatCode(code: string, parser: FormatParser): Promise<string>
  checkScriptSyntax?(code: string, enableJsx?: boolean): ScriptSyntaxError | null
  scanModuleMetadata?(code: string): ModuleMetadataResult
}

let defaultRuntime: CompilerRuntime | null = null
let activeRuntime: CompilerRuntime | null = null

export function setDefaultCompilerRuntime(runtime: CompilerRuntime, override = true): void {
  if (override || defaultRuntime === null) {
    defaultRuntime = runtime
  }
}

export function getCompilerRuntime(): CompilerRuntime {
  const runtime = activeRuntime ?? defaultRuntime
  if (!runtime) {
    throw new Error(
      'CompilerRuntime is not initialized. Import from "@vue-static-template/core" or "@vue-static-template/core/browser".',
    )
  }
  return runtime
}

export function withCompilerRuntime<T>(runtime: CompilerRuntime, fn: () => T): T {
  const prev = activeRuntime
  activeRuntime = runtime
  try {
    return fn()
  } finally {
    activeRuntime = prev
  }
}
