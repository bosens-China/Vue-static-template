import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  classifyViteImportQuery,
  encodeDataUri,
  isStaticAssetPath,
  nodeRuntime,
  parseImportSpecifier,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { checkOxcSyntaxError, scanOxcModuleMetadata } from './oxc-meta.js'

const JS_IDENTIFIER_RE = /^[A-Za-z_$][\w$]*$/
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const RESERVED_WORDS = new Set(
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await'.split(
    ' ',
  ),
)

const cjsRequire = createRequire(import.meta.url)
let nextCacheEpoch = 0

export interface TextEdit {
  start: number
  end: number
  replacement: string
}

export interface CompiledTsUrlEntry {
  dataUrl: string
  usedLocalRewrite: boolean
  deps: Set<string>
}

export interface TsCompileParams {
  resolveImport: (specifier: string, importer: string) => string | null
  resolveBarePackage: (specifier: string, importer: string) => string | null
  readFile: (fp: string) => string
  readBinaryFile: (fp: string) => Uint8Array
  loadCjs: (fp: string, deps: Set<string>) => unknown
  resolveAssetUrl: StaticDataResolver['resolveAssetUrl'] | undefined
  rootPrefix: string
  epoch: number
  mtimeToken: (fp: string) => string
  compiledUrls: Map<string, CompiledTsUrlEntry>
  inProgress: Set<string>
}

export function allocateCacheEpoch(): number {
  return ++nextCacheEpoch
}

export function buildNodeAliases(
  rootDir: string,
  rawAlias?: Record<string, string>,
): Record<string, string[]> {
  const entries = Object.entries(rawAlias ?? {})
    .filter(([find]) => find.length > 0)
    .sort((a, b) => b[0].length - a[0].length)
  const aliasMap: Record<string, string[]> = {}
  let hasAtAlias = false
  for (const [find, replacement] of entries) {
    if (find === '@' || find === '@/') hasAtAlias = true
    const absTarget = path.resolve(rootDir, replacement)
    const isTrailingSlash = find.endsWith('/')
    const key = isTrailingSlash ? `${find}*` : find
    const target = isTrailingSlash ? path.join(absTarget, '*') : absTarget
    const existing = aliasMap[key]
    if (existing) existing.push(target)
    else aliasMap[key] = [target]
  }
  if (!hasAtAlias) aliasMap['@/*'] = [path.join(rootDir, 'src', '*')]
  return aliasMap
}

function hasPackageName(pkgJsonPath: string): boolean {
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8')) as { name?: unknown }
    return typeof parsed.name === 'string' && parsed.name.trim().length > 0
  } catch {
    return false
  }
}

export function findEnclosingPackageRoot(
  startDir: string,
  cache: Map<string, string | null>,
): string | null {
  const visited: string[] = []
  let dir = startDir
  while (true) {
    if (cache.has(dir)) {
      const hit = cache.get(dir) ?? null
      for (const v of visited) cache.set(v, hit)
      return hit
    }
    visited.push(dir)
    const pkgJson = path.join(dir, 'package.json')
    if (fs.existsSync(pkgJson) && hasPackageName(pkgJson)) {
      for (const v of visited) cache.set(v, dir)
      return dir
    }
    const parent = path.dirname(dir)
    if (parent === dir) {
      for (const v of visited) cache.set(v, null)
      return null
    }
    dir = parent
  }
}

export function clearCjsRequireCache(cjsFiles?: Set<string>): void {
  if (!cjsFiles || cjsFiles.size === 0) return
  for (const fp of cjsFiles) {
    delete cjsRequire.cache[fp]
  }
  cjsFiles.clear()
}

export function loadCjsModuleWithTracking(
  entryPath: string,
  tryRealpath: (fp: string) => string,
  cjsFiles: Set<string> | undefined,
  deps: Set<string>,
): unknown {
  const loaded: unknown = cjsRequire(entryPath)
  const realEntry = tryRealpath(entryPath)
  deps.add(entryPath)
  cjsFiles?.add(entryPath)
  cjsFiles?.add(realEntry)

  const rootMod = cjsRequire.cache[realEntry] ?? cjsRequire.cache[entryPath]
  if (rootMod) {
    const visited = new Set<string>()
    const stack = [rootMod]
    while (stack.length > 0) {
      const mod = stack.pop()!
      if (visited.has(mod.id)) continue
      visited.add(mod.id)
      if (typeof mod.filename === 'string' && !NODE_MODULES_RE.test(mod.filename)) {
        deps.add(mod.filename)
        cjsFiles?.add(mod.filename)
        cjsFiles?.add(tryRealpath(mod.filename))
      }
      for (const child of mod.children) {
        if (!visited.has(child.id)) stack.push(child)
      }
    }
  }
  return loaded
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function withCacheEpoch(code: string, epoch?: number): string {
  return epoch === undefined ? code : `${code}\n//# vst-epoch=${epoch}`
}

export function toJsDataUrl(code: string, epoch?: number): string {
  const stamped = withCacheEpoch(code, epoch)
  return `data:text/javascript;base64,${Buffer.from(stamped, 'utf-8').toString('base64')}`
}

export function toEsmImportHref(filePath: string, mtime: string, epoch: number): string {
  return `${pathToFileURL(filePath).href}?t=${mtime}&e=${epoch}`
}

export function applyTextEdits(source: string, edits: TextEdit[]): string {
  if (edits.length === 0) return source
  let output = source
  for (const edit of [...edits].sort((a, b) => b.start - a.start || b.end - a.end)) {
    output = `${output.slice(0, edit.start)}${edit.replacement}${output.slice(edit.end)}`
  }
  return output
}

export function rewriteImportMetaSpans(
  source: string,
  importMetas: ReadonlyArray<{ start: number; end: number }>,
  filePath: string,
  edits: TextEdit[],
): void {
  if (importMetas.length === 0) return
  for (const span of importMetas) {
    edits.push({ start: span.start, end: span.end, replacement: '__vst_meta' })
  }
  const metaHeader = `const __vst_meta = Object.assign(Object.create(null), import.meta, { url: ${JSON.stringify(pathToFileURL(filePath).href)}, dirname: ${JSON.stringify(path.dirname(filePath))}, filename: ${JSON.stringify(filePath)} });\n`
  let insertAt = 0
  if (source.startsWith('#!')) {
    const nl = source.indexOf('\n')
    insertAt = nl === -1 ? source.length : nl + 1
  }
  edits.push({ start: insertAt, end: insertAt, replacement: metaHeader })
}

export function compileJsonModuleCode(rawJson: string): string {
  const parsed: unknown = JSON.parse(rawJson)
  const lines = [`const __data = ${JSON.stringify(parsed)};`, 'export default __data;']
  if (isRecord(parsed)) {
    for (const key of Object.keys(parsed)) {
      if (JS_IDENTIFIER_RE.test(key) && !RESERVED_WORDS.has(key)) {
        lines.push(`export const ${key} = __data[${JSON.stringify(key)}];`)
      }
    }
  }
  return lines.join('\n')
}

export function compileJsonToDataUrl(
  jsonPath: string,
  readFile: (fp: string) => string,
  epoch?: number,
): string {
  return toJsDataUrl(compileJsonModuleCode(readFile(jsonPath)), epoch)
}

export function compileCjsToDataUrl(cjsPath: string, loaded: unknown, epoch?: number): string {
  const lines = [
    'import { createRequire as __vstCreateRequire } from "node:module";',
    `const __mod = __vstCreateRequire(${JSON.stringify(pathToFileURL(cjsPath).href)})(${JSON.stringify(cjsPath)});`,
    'export default __mod;',
  ]
  if (isRecord(loaded)) {
    for (const key of Object.keys(loaded)) {
      if (key !== 'default' && JS_IDENTIFIER_RE.test(key) && !RESERVED_WORDS.has(key)) {
        lines.push(`export const ${key} = __mod[${JSON.stringify(key)}];`)
      }
    }
  }
  return toJsDataUrl(lines.join('\n'), epoch)
}

export function compileTsToDataUrl(filePath: string, ctx: TsCompileParams): CompiledTsUrlEntry {
  const urlCacheKey = ctx.resolveAssetUrl ? `${filePath}\0${ctx.rootPrefix}` : filePath
  const cached = ctx.compiledUrls.get(urlCacheKey)
  if (cached) return cached
  if (ctx.inProgress.has(filePath)) {
    throw new Error(`Circular static TypeScript data import detected involving "${filePath}".`)
  }
  ctx.inProgress.add(filePath)

  try {
    const deps = new Set<string>([filePath])
    const rawSource = ctx.readFile(filePath)
    const rawSyntaxErr = checkOxcSyntaxError(rawSource, filePath)
    if (rawSyntaxErr) {
      throw new Error(`Failed to parse static data module "${filePath}": ${rawSyntaxErr}`)
    }
    const stripped = nodeRuntime.stripTypeScript(rawSource, filePath)
    const meta = scanOxcModuleMetadata(stripped, filePath)
    if (meta.hasError) {
      throw new Error(
        `Failed to parse static data module "${filePath}": ${meta.error?.message ?? 'Syntax error'}`,
      )
    }

    const edits: TextEdit[] = []
    let usedLocalRewrite = false

    for (const sourceNode of meta.sources) {
      const spec = sourceNode.value
      const { cleanSpec, query } = parseImportSpecifier(spec)
      const queryClass = classifyViteImportQuery(query)
      const pushEdit = (val: string) =>
        edits.push({
          start: sourceNode.start,
          end: sourceNode.end,
          replacement: JSON.stringify(val),
        })

      const resolved = ctx.resolveImport(cleanSpec, filePath)
      if (resolved) {
        const assetMode =
          queryClass && 'mode' in queryClass
            ? queryClass.mode
            : isStaticAssetPath(resolved)
              ? 'asset'
              : undefined
        if (assetMode) {
          usedLocalRewrite = true
          deps.add(resolved)
          const assetVal =
            assetMode === 'raw'
              ? ctx.readFile(resolved)
              : ctx.resolveAssetUrl
                ? ctx.resolveAssetUrl(resolved, { rootPrefix: ctx.rootPrefix, mode: assetMode })
                : encodeDataUri(ctx.readBinaryFile(resolved), resolved)
          pushEdit(toJsDataUrl(`export default ${JSON.stringify(assetVal)};`, ctx.epoch))
          continue
        }
        const depExt = path.extname(resolved).toLowerCase()
        if (depExt === '.vue') {
          throw new Error(
            `Static data module "${filePath}" cannot import .vue component "${resolved}".`,
          )
        }
        if (depExt === '.ts' || depExt === '.mts') {
          usedLocalRewrite = true
          const child = compileTsToDataUrl(resolved, ctx)
          for (const dep of child.deps) deps.add(dep)
          pushEdit(child.dataUrl)
          continue
        }
        if (depExt === '.json') {
          usedLocalRewrite = true
          deps.add(resolved)
          pushEdit(compileJsonToDataUrl(resolved, ctx.readFile, ctx.epoch))
          continue
        }
        if (depExt === '.cjs') {
          usedLocalRewrite = true
          const loaded = ctx.loadCjs(resolved, deps)
          pushEdit(compileCjsToDataUrl(resolved, loaded, ctx.epoch))
          continue
        }
        if (depExt === '.js' || depExt === '.mjs') {
          usedLocalRewrite = true
          deps.add(resolved)
          pushEdit(toEsmImportHref(resolved, ctx.mtimeToken(resolved), ctx.epoch))
          continue
        }
      }

      const bareResolved = ctx.resolveBarePackage(cleanSpec, filePath)
      if (bareResolved) {
        const bareExt = path.extname(bareResolved).toLowerCase()
        if (bareExt === '.json') {
          usedLocalRewrite = true
          deps.add(bareResolved)
          pushEdit(compileJsonToDataUrl(bareResolved, ctx.readFile, ctx.epoch))
        } else {
          pushEdit(pathToFileURL(bareResolved).href)
        }
      }
    }

    if (meta.importMetas.length > 0) {
      usedLocalRewrite = true
      rewriteImportMetaSpans(stripped, meta.importMetas, filePath, edits)
    }

    const dataUrl = toJsDataUrl(applyTextEdits(stripped, edits), ctx.epoch)
    const entry: CompiledTsUrlEntry = { dataUrl, usedLocalRewrite, deps }
    ctx.compiledUrls.set(urlCacheKey, entry)
    return entry
  } finally {
    ctx.inProgress.delete(filePath)
  }
}
