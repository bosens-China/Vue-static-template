import path from 'node:path'
import { parseSync } from 'oxc-parser'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  extractOxcModuleMetadata,
  findCompileOnlyMacroImports,
  FRAMEWORK_MACRO_SOURCES,
  VueStaticCompileError,
  type ScannedStaticImport,
  type StaticModuleSource,
} from '@vue-static-template/core'

export { COMPILE_TIME_ONLY_SYMBOLS, FRAMEWORK_MACRO_SOURCES }

export const REACTIVITY_RUNTIME_PACKAGE = '@vue-static-template/core/reactivity'

export const REACTIVITY_ALIAS_SOURCES: ReadonlySet<string> = new Set(
  [...FRAMEWORK_MACRO_SOURCES].filter((src) => src !== '@vue-static-template/core/browser'),
)

export const REACTIVITY_RUNTIME_SYMBOLS: ReadonlySet<string> = new Set([
  'ref',
  'computed',
  'effect',
  'watch',
  'watchEffect',
  'onWatcherCleanup',
  'isRef',
  'unref',
  'toValue',
])

const HEX_2_RE = /^[0-9a-fA-F]{2}$/
const HEX_4_RE = /^[0-9a-fA-F]{4}$/
const HEX_ANY_RE = /^[0-9a-fA-F]+$/

export interface SpanReplacement {
  start: number
  end: number
  text: string
}

export function isLocalOnlySpecifier(spec: string): boolean {
  return (
    spec === '.' ||
    spec === '..' ||
    spec.startsWith('./') ||
    spec.startsWith('../') ||
    spec.startsWith('/') ||
    spec === '@' ||
    spec.startsWith('@/') ||
    spec.startsWith('#')
  )
}

export function formatSingleQuotedString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

export function normalizePosixPath(fileName: string): string {
  return fileName.replace(/\\/g, '/').replace(/^\/+/, '')
}

export function applyReplacements(code: string, replacements: SpanReplacement[]): string {
  if (replacements.length === 0) return code
  let output = code
  for (const rep of [...replacements].sort((a, b) => b.start - a.start)) {
    output = `${output.slice(0, rep.start)}${rep.text}${output.slice(rep.end)}`
  }
  return output
}

export function toLocalModuleFileName(
  sourcePath: string,
  usedFileNames: ReadonlySet<string>,
  parentFileName: string,
): string {
  const base = path.basename(sourcePath, path.extname(sourcePath))
  const kebab =
    base
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'module'
  const bucket =
    parentFileName.startsWith('assets/js/utils/') && !/^use[A-Z]/.test(base)
      ? 'utils'
      : 'composables'
  let candidate = `assets/js/${bucket}/${kebab}.js`
  let suffix = 2
  while (usedFileNames.has(candidate)) {
    candidate = `assets/js/${bucket}/${kebab}-${suffix++}.js`
  }
  return candidate
}

function offsetToLineColumn(source: string, offset: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(offset, source.length))
  const before = source.slice(0, clamped)
  const line = before.split('\n').length
  return { line, column: clamped - (before.lastIndexOf('\n') + 1) + 1 }
}

export function assertNoCompileTimeOnlyMacroImports(
  imports: readonly ScannedStaticImport[],
  sourcePath: string,
  source?: string,
): void {
  const banned = findCompileOnlyMacroImports(imports)
  if (banned.length === 0) return
  const offending = imports.find(
    (imp) =>
      !imp.isTypeOnly &&
      FRAMEWORK_MACRO_SOURCES.has(imp.source) &&
      imp.named.some((name) => COMPILE_TIME_ONLY_SYMBOLS.has(name)),
  )
  const loc =
    offending && source !== undefined ? offsetToLineColumn(source, offending.sourceStart) : null
  const names = banned.map((m) => `\`${m}\``).join(', ')
  throw new VueStaticCompileError(
    {
      code: 'EXTERNAL_COMPILE_ONLY_MACRO',
      severity: 'error',
      file: sourcePath,
      ...(loc ?? {}),
      message: `Compile-time macro(s) ${names} imported from \`${offending?.source ?? REACTIVITY_RUNTIME_PACKAGE}\` can only be used inside \`.vue\` \`<script setup lang="ts">\` blocks, not in external \`.ts\`/\`.js\` modules.`,
    },
    source,
  )
}

export function isPureReactivityBrowserImport(
  sourceNode: OxcModuleSource,
  imports: readonly ScannedStaticImport[],
): boolean {
  if (REACTIVITY_ALIAS_SOURCES.has(sourceNode.value)) return true
  if (sourceNode.value !== '@vue-static-template/core/browser' || sourceNode.isDynamic) return false
  const imp = imports.find((item) => item.sourceStart === sourceNode.start)
  if (!imp || imp.hasDefault || imp.hasNamespace || imp.isSideEffectOnly || imp.named.length === 0)
    return false
  return imp.named.every((name) => REACTIVITY_RUNTIME_SYMBOLS.has(name))
}

export interface OxcModuleSource extends StaticModuleSource {
  isDynamic?: boolean
}

export interface OxcModuleMetadata {
  hasError: boolean
  error: { message: string; offset: number } | null
  importMetas: Array<{ start: number; end: number }>
  sources: OxcModuleSource[]
  imports: ScannedStaticImport[]
}

function inferOxcLang(filename: string): 'js' | 'jsx' | 'ts' | 'tsx' {
  const ext = path.extname(filename).toLowerCase()
  if (ext === '.tsx') return 'tsx'
  if (ext === '.jsx') return 'jsx'
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'js'
  return 'ts'
}

export function parseStaticStringLiteral(raw: string): string | null {
  if (raw.length < 2) return null
  const quote = raw[0]!
  if ((quote !== "'" && quote !== '"' && quote !== '`') || raw[raw.length - 1] !== quote) {
    return null
  }
  const end = raw.length - 1
  let out = ''
  for (let i = 1; i < end; i++) {
    const ch = raw[i]!
    if (quote === '`' && ch === '$' && raw[i + 1] === '{') return null
    if (ch === quote) return null
    if (ch !== '\\') {
      out += ch
      continue
    }
    i++
    if (i >= end) return null
    const esc = raw[i]!
    if (esc === '\n') continue
    if (esc === '\r') {
      if (raw[i + 1] === '\n') i++
      continue
    }
    if (esc === 'n') out += '\n'
    else if (esc === 'r') out += '\r'
    else if (esc === 't') out += '\t'
    else if (esc === 'b') out += '\b'
    else if (esc === 'f') out += '\f'
    else if (esc === 'v') out += '\v'
    else if (esc === '0' && !/[0-9]/.test(raw[i + 1] ?? '')) out += '\0'
    else if (esc === 'x') {
      const hex = raw.slice(i + 1, i + 3)
      if (!HEX_2_RE.test(hex)) return null
      out += String.fromCharCode(Number.parseInt(hex, 16))
      i += 2
    } else if (esc === 'u') {
      if (raw[i + 1] === '{') {
        const close = raw.indexOf('}', i + 2)
        if (close === -1 || close >= end) return null
        const hex = raw.slice(i + 2, close)
        if (!HEX_ANY_RE.test(hex)) return null
        const cp = Number.parseInt(hex, 16)
        if (cp > 0x10ffff) return null
        out += String.fromCodePoint(cp)
        i = close
      } else {
        const hex = raw.slice(i + 1, i + 5)
        if (!HEX_4_RE.test(hex)) return null
        out += String.fromCharCode(Number.parseInt(hex, 16))
        i += 4
      }
    } else {
      out += esc
    }
  }
  return out
}

export function checkOxcSyntaxError(code: string, filename = 'module.ts'): string | null {
  const res = parseSync(filename, code, {
    lang: inferOxcLang(filename),
    sourceType: 'module',
    preserveParens: false,
  })
  return res.errors.length > 0 ? res.errors[0]!.message : null
}

export function scanOxcModuleMetadata(code: string, filename = 'module.ts'): OxcModuleMetadata {
  const res = parseSync(filename, code, {
    lang: inferOxcLang(filename),
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return {
      hasError: true,
      error: { message: first.message, offset: first.labels[0]?.start ?? 0 },
      importMetas: [],
      sources: [],
      imports: [],
    }
  }

  const base = extractOxcModuleMetadata(code, res.module)
  const sourceByStart = new Map<number, OxcModuleSource>(
    base.sources.map((s) => [s.start, { ...s }]),
  )

  for (const dyn of res.module.dynamicImports) {
    const req = dyn.moduleRequest
    const existing = sourceByStart.get(req.start)
    if (existing) {
      existing.isDynamic = true
      continue
    }
    const literal = parseStaticStringLiteral(code.slice(req.start, req.end))
    if (literal !== null) {
      sourceByStart.set(req.start, {
        value: literal,
        start: req.start,
        end: req.end,
        isDynamic: true,
      })
    }
  }

  return {
    hasError: false,
    error: null,
    importMetas: base.importMetas,
    sources: [...sourceByStart.values()].sort((a, b) => a.start - b.start),
    imports: base.imports,
  }
}
