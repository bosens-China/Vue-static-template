import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import {
  generateCodeFrame,
  mapVirtualOffsetToSfc,
  type CompileDiagnostic,
  type VirtualTsSpan,
} from '@vue-static-template/core'
import { normalizeFsPath } from '../path-utils.js'

const TSC_DIAG_LINE_RE = /^(.+?)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s*(.+)$/
const TSC_GLOBAL_DIAG_RE = /^(?:(.+?):\s+)?(error|warning)\s+(TS\d+):\s*(.+)$/
const SHADOW_SUFFIX_RE = /\.vue-static[\\/]typecheck[\\/](.+?\.vue)\.ts/g

export interface ShadowFileRecord {
  vueFile: string
  source: string
  shadowPath: string
  virtualCode: string
  spans: VirtualTsSpan[]
}

export function resolveFrameworkTypesPackage(root: string): string {
  // These packages export `types`/`import` conditions only, so `require.resolve()` never finds them.
  const pkg = [
    'vite-plugin-vue-static',
    '@vue-static-template/node',
    '@vue-static-template/core',
  ].find((name) => findInNodeModules(root, name, 'package.json'))
  return `${pkg ?? '@vue-static-template/core'}/reactivity`
}

function findInNodeModules(root: string, ...segments: string[]): string | null {
  let current = path.resolve(root)
  while (true) {
    const candidate = path.join(current, 'node_modules', ...segments)
    if (fs.existsSync(candidate)) return candidate
    const parent = path.dirname(current)
    if (parent === current) return null
    current = parent
  }
}

export function resolveTscScript(root: string): string | null {
  const local = findInNodeModules(root, 'typescript', 'bin', 'tsc')
  if (local) return local
  try {
    return createRequire(import.meta.url).resolve('typescript/bin/tsc')
  } catch {
    return null
  }
}

function stripJsoncCommentsAndTrailingCommas(raw: string): string {
  let out = ''
  let i = 0
  let inString = false
  while (i < raw.length) {
    const ch = raw[i]!
    const next = raw[i + 1]
    if (inString) {
      out += ch
      if (ch === '\\' && next !== undefined) {
        out += next
        i += 2
        continue
      }
      if (ch === '"') inString = false
      i++
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      i++
      continue
    }
    if (ch === '/' && next === '/') {
      i += 2
      while (i < raw.length && raw[i] !== '\n') i++
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++
      i += 2
      continue
    }
    if (ch === ',') {
      let j = i + 1
      while (j < raw.length) {
        const c = raw[j]!
        if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
          j++
          continue
        }
        if (c === '/' && raw[j + 1] === '/') {
          j += 2
          while (j < raw.length && raw[j] !== '\n') j++
          continue
        }
        if (c === '/' && raw[j + 1] === '*') {
          j += 2
          while (j < raw.length && !(raw[j] === '*' && raw[j + 1] === '/')) j++
          j += 2
          continue
        }
        break
      }
      if (raw[j] === '}' || raw[j] === ']') {
        i++
        continue
      }
    }
    out += ch
    i++
  }
  return out
}

export interface UserTsconfigInputs {
  extendsPath: string | null
  include: string[]
  files: string[]
  exclude: string[]
  rootDir: string | null
  usesBroadFallback: boolean
}

function resolveReferenceTsconfig(baseDir: string, refPath: string): string | null {
  const abs = path.resolve(baseDir, refPath)
  if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return abs
  const nested = path.join(abs, 'tsconfig.json')
  return fs.existsSync(nested) ? nested : null
}

function pickPreferredReference(targets: readonly string[]): string | null {
  if (targets.length === 0) return null
  return (
    targets.find((t) => /\bapp\b/i.test(path.basename(t))) ??
    targets.find(
      (t) => !/\b(node|vitest|test|spec|cypress|playwright)\b/i.test(path.basename(t)),
    ) ??
    targets[0]!
  )
}

export function readUserTsconfigInputs(tsconfigPath: string, depth = 0): UserTsconfigInputs {
  const fallback: UserTsconfigInputs = {
    extendsPath: null,
    include: ['src/**/*.ts', 'src/**/*.d.ts'],
    files: [],
    exclude: [],
    rootDir: null,
    usesBroadFallback: false,
  }
  if (!fs.existsSync(tsconfigPath)) return fallback
  try {
    const raw = fs.readFileSync(tsconfigPath, 'utf-8')
    const parsed = JSON.parse(stripJsoncCommentsAndTrailingCommas(raw)) as {
      compilerOptions?: { rootDir?: unknown }
      include?: unknown
      files?: unknown
      exclude?: unknown
      references?: Array<{ path?: unknown }>
    }
    const pick = (value: unknown): string[] | null =>
      Array.isArray(value)
        ? value.filter(
            (item): item is string =>
              typeof item === 'string' && !item.includes('.vue') && !item.startsWith('.vue-static'),
          )
        : null
    const rawFiles = Array.isArray(parsed.files) ? parsed.files : null
    const rawInclude = Array.isArray(parsed.include) ? parsed.include : null
    if (
      depth < 2 &&
      rawFiles &&
      rawFiles.length === 0 &&
      !rawInclude &&
      Array.isArray(parsed.references)
    ) {
      const targets = parsed.references
        .map((ref) =>
          typeof ref?.path === 'string'
            ? resolveReferenceTsconfig(path.dirname(tsconfigPath), ref.path)
            : null,
        )
        .filter((t): t is string => t !== null)
      const preferred = pickPreferredReference(targets)
      if (preferred) return readUserTsconfigInputs(preferred, depth + 1)
    }
    const files = pick(parsed.files)
    const include = pick(parsed.include)
    const exclude = Array.isArray(parsed.exclude)
      ? parsed.exclude.filter((item): item is string => typeof item === 'string')
      : []
    const rootDir =
      typeof parsed.compilerOptions?.rootDir === 'string'
        ? path.resolve(path.dirname(tsconfigPath), parsed.compilerOptions.rootDir)
        : null
    if (include) {
      return {
        extendsPath: tsconfigPath,
        include,
        files: files ?? [],
        exclude,
        rootDir,
        usesBroadFallback: false,
      }
    }
    if (files && files.length > 0) {
      return {
        extendsPath: tsconfigPath,
        include: [],
        files,
        exclude,
        rootDir,
        usesBroadFallback: false,
      }
    }
    return {
      extendsPath: tsconfigPath,
      include: ['**/*.ts', '**/*.mts', '**/*.d.ts'],
      files: [],
      exclude,
      rootDir,
      usesBroadFallback: true,
    }
  } catch {
    return { ...fallback, extendsPath: tsconfigPath }
  }
}

export function cleanStaleShadowFiles(dir: string, expectedFiles: ReadonlySet<string>): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      cleanStaleShadowFiles(full, expectedFiles)
      try {
        if (fs.readdirSync(full).length === 0) fs.rmdirSync(full)
      } catch {
        // ignore cleanup errors
      }
    } else if (entry.isFile() && !expectedFiles.has(normalizeFsPath(full))) {
      try {
        fs.unlinkSync(full)
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export function writeIfChanged(filePath: string, content: string): void {
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf-8') === content) return
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content, 'utf-8')
}

export function generateAmbientDtsContent(frameworkTypesPackage?: string, root?: string): string {
  if (frameworkTypesPackage && root) {
    const pkg = frameworkTypesPackage.replace(/\/reactivity$/, '')
    if (findInNodeModules(root, ...pkg.split('/'), 'package.json')) {
      return `/// <reference types=${JSON.stringify(`${pkg}/client`)} />\n`
    }
  }
  return `declare module '*.vue' {
  const component: Record<string, unknown>
  export default component
}
declare module '*.css' {}
declare module '*?raw' { const src: string; export default src }
declare module '*?url' { const src: string; export default src }
declare module '*?inline' { const src: string; export default src }
declare module '*.png' { const src: string; export default src }
declare module '*.jpg' { const src: string; export default src }
declare module '*.jpeg' { const src: string; export default src }
declare module '*.gif' { const src: string; export default src }
declare module '*.svg' { const src: string; export default src }
declare module '*.ico' { const src: string; export default src }
declare module '*.webp' { const src: string; export default src }
declare module '*.avif' { const src: string; export default src }
declare module '*.woff' { const src: string; export default src }
declare module '*.woff2' { const src: string; export default src }
declare module '*.ttf' { const src: string; export default src }
declare module '*.otf' { const src: string; export default src }
declare module '*.pdf' { const src: string; export default src }
declare module '*.txt' { const src: string; export default src }
`
}

export function toPosixRelativeImport(fromDir: string, toFile: string): string {
  const rel = normalizeFsPath(path.relative(fromDir, toFile))
  return rel.startsWith('.') ? rel : `./${rel}`
}

export function parseTscOutput(
  output: string,
  root: string,
  typecheckDir: string,
  shadowByPath: ReadonlyMap<string, ShadowFileRecord>,
): CompileDiagnostic[] {
  const lines = output.split(/\r?\n/)
  const rawEntries: Array<{
    file: string
    line?: number
    column?: number
    severity: 'error' | 'warn'
    code: string
    messageLines: string[]
  }> = []

  for (const rawLine of lines) {
    const match = TSC_DIAG_LINE_RE.exec(rawLine)
    if (match) {
      rawEntries.push({
        file: match[1]!,
        line: Number(match[2]),
        column: Number(match[3]),
        severity: match[4] === 'warning' ? 'warn' : 'error',
        code: match[5]!,
        messageLines: [match[6]!],
      })
      continue
    }
    const globalMatch = TSC_GLOBAL_DIAG_RE.exec(rawLine)
    if (globalMatch) {
      rawEntries.push({
        file: globalMatch[1] ?? path.join(typecheckDir, 'tsconfig.json'),
        severity: globalMatch[2] === 'warning' ? 'warn' : 'error',
        code: globalMatch[3]!,
        messageLines: [globalMatch[4]!],
      })
    } else if (rawEntries.length > 0 && /^\s+\S/.test(rawLine)) {
      rawEntries[rawEntries.length - 1]!.messageLines.push(rawLine.trimEnd())
    }
  }

  return rawEntries.map((entry) => {
    const absFromRoot = path.isAbsolute(entry.file) ? entry.file : path.resolve(root, entry.file)
    const absFromTc = path.isAbsolute(entry.file)
      ? entry.file
      : path.resolve(typecheckDir, entry.file)
    const shadow =
      shadowByPath.get(normalizeFsPath(absFromRoot)) ?? shadowByPath.get(normalizeFsPath(absFromTc))
    const cleanedMessage = entry.messageLines
      .join('\n')
      .replace(SHADOW_SUFFIX_RE, (_m, relVue: string) => normalizeFsPath(relVue))

    if (shadow && entry.line !== undefined && entry.column !== undefined) {
      const mapped = mapVirtualOffsetToSfc(
        shadow.source,
        shadow.virtualCode,
        shadow.spans,
        entry.line,
        entry.column,
      )
      const line = mapped?.line
      const column = mapped?.column
      const frame = line !== undefined ? generateCodeFrame(shadow.source, line, column) : undefined
      return {
        code: entry.code,
        severity: entry.severity,
        file: shadow.vueFile,
        ...(line !== undefined ? { line } : {}),
        ...(column !== undefined ? { column } : {}),
        message: cleanedMessage,
        ...(frame !== undefined ? { frame } : {}),
      }
    }

    const actualFile = fs.existsSync(absFromRoot) ? absFromRoot : absFromTc
    let frame: string | undefined
    if (entry.line !== undefined && entry.column !== undefined) {
      try {
        const src = fs.readFileSync(actualFile, 'utf-8')
        frame = generateCodeFrame(src, entry.line, entry.column)
      } catch {
        frame = undefined
      }
    }
    return {
      code: entry.code,
      severity: entry.severity,
      file: actualFile,
      ...(entry.line !== undefined ? { line: entry.line } : {}),
      ...(entry.column !== undefined ? { column: entry.column } : {}),
      message: cleanedMessage,
      ...(frame !== undefined ? { frame } : {}),
    }
  })
}
