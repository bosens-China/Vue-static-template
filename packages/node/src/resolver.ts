import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { nodeRuntime, type StaticDataResolver } from '@vue-static-template/core'
import { ResolverFactory } from 'oxc-resolver'
import type { NodeResolverOptions } from './types.js'

const LOCAL_EXTENSIONS = ['.vue', '.ts', '.mts', '.json', '.mjs', '.js', '.cjs']
const NODE_PKG_EXTENSIONS = ['.mjs', '.js', '.cjs', '.json', '.node']
const EXTENSION_ALIAS: Record<string, string[]> = {
  '.js': ['.js', '.ts', '.mts'],
  '.mjs': ['.mjs', '.mts'],
}
const WORKSPACE_CONDITIONS = [
  'source',
  'browser',
  'development',
  'import',
  'module',
  'node',
  'default',
]
const NODE_PKG_CONDITIONS = ['import', 'node', 'default']
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const DECL_EXT_RE = /\.d\.[cm]?ts$/i
const RELATIVE_SPEC_RE = /^\.\.?(?:\/|$)/
const JS_IDENTIFIER_RE = /^[A-Za-z_$][\w$]*$/
const RESERVED_WORDS = new Set(
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await'.split(
    ' ',
  ),
)

interface TextEdit {
  start: number
  end: number
  replacement: string
}

export interface NodeResolverCaches {
  files: Map<string, string>
  data: Map<string, Promise<Record<string, unknown>>>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getFileMtimeToken(filePath: string): string {
  try {
    return String(Math.trunc(fs.statSync(filePath).mtimeMs))
  } catch {
    return '0'
  }
}

function isBareOrSubpathSpecifier(specifier: string): boolean {
  return (
    specifier.length > 0 &&
    !RELATIVE_SPEC_RE.test(specifier) &&
    !specifier.startsWith('/') &&
    !path.isAbsolute(specifier) &&
    !specifier.includes(':')
  )
}

function tryRealpath(filePath: string): string {
  try {
    return fs.realpathSync(filePath)
  } catch {
    return filePath
  }
}

function toModuleExports(loaded: unknown): Record<string, unknown> {
  return isRecord(loaded) ? { ...loaded } : { default: loaded }
}

function buildNodeAliases(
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

  if (!hasAtAlias) {
    aliasMap['@/*'] = [path.join(rootDir, 'src', '*')]
  }

  return aliasMap
}

function resolveFromDirs(
  resolver: ResolverFactory,
  importerDir: string,
  rootDir: string,
  specifier: string,
): string | null {
  const first = resolver.sync(importerDir, specifier)
  if (first.path) return first.path
  if (importerDir !== rootDir) {
    const fallback = resolver.sync(rootDir, specifier)
    if (fallback.path) return fallback.path
  }
  return null
}

function toJsDataUrl(code: string): string {
  return `data:text/javascript;base64,${Buffer.from(code, 'utf-8').toString('base64')}`
}

function applyTextEdits(source: string, edits: TextEdit[]): string {
  if (edits.length === 0) return source
  let output = source
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    output = `${output.slice(0, edit.start)}${edit.replacement}${output.slice(edit.end)}`
  }
  return output
}

function collectImportMetaEdits(node: unknown, filePath: string, edits: TextEdit[]): void {
  if (!isRecord(node)) return
  const obj = isRecord(node.object) ? node.object : null
  const prop = isRecord(node.property) ? node.property : null
  if (
    node.type === 'MemberExpression' &&
    node.computed === false &&
    obj?.type === 'MetaProperty' &&
    isRecord(obj.meta) &&
    obj.meta.name === 'import' &&
    isRecord(obj.property) &&
    obj.property.name === 'meta' &&
    prop?.type === 'Identifier' &&
    typeof prop.name === 'string' &&
    typeof node.start === 'number' &&
    typeof node.end === 'number'
  ) {
    const target =
      prop.name === 'url'
        ? pathToFileURL(filePath).href
        : prop.name === 'dirname'
          ? path.dirname(filePath)
          : prop.name === 'filename'
            ? filePath
            : undefined
    if (target !== undefined) {
      edits.push({ start: node.start, end: node.end, replacement: JSON.stringify(target) })
      return
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end') continue
    if (Array.isArray(value)) {
      for (const item of value) collectImportMetaEdits(item, filePath, edits)
    } else if (isRecord(value)) {
      collectImportMetaEdits(value, filePath, edits)
    }
  }
}

function compileJsonToDataUrl(jsonPath: string, readFile: (fp: string) => string): string {
  const parsed: unknown = JSON.parse(readFile(jsonPath))
  const lines = [`const __data = ${JSON.stringify(parsed)};`, 'export default __data;']
  if (isRecord(parsed)) {
    for (const key of Object.keys(parsed)) {
      if (JS_IDENTIFIER_RE.test(key) && !RESERVED_WORDS.has(key)) {
        lines.push(`export const ${key} = __data[${JSON.stringify(key)}];`)
      }
    }
  }
  return toJsDataUrl(lines.join('\n'))
}

function toImportHref(filePath: string, ext: string): string {
  const base = pathToFileURL(filePath).href
  return ext === '.cjs' ? base : `${base}?t=${getFileMtimeToken(filePath)}`
}

function compileTsToDataUrl(
  filePath: string,
  resolveImport: (specifier: string, importer: string) => string | null,
  resolveBarePackage: (specifier: string, importer: string) => string | null,
  readFile: (fp: string) => string,
  compiledUrls: Map<string, string>,
  inProgress: Set<string>,
): { dataUrl: string; usedLocalRewrite: boolean } {
  const cachedUrl = compiledUrls.get(filePath)
  if (cachedUrl) return { dataUrl: cachedUrl, usedLocalRewrite: false }
  if (inProgress.has(filePath)) {
    throw new Error(`Circular static TypeScript data import detected involving "${filePath}".`)
  }
  inProgress.add(filePath)

  try {
    const stripped = nodeRuntime.stripTypeScript(readFile(filePath), filePath)
    const parsed = nodeRuntime.parseScriptAst(stripped, false)
    if (parsed.error) {
      throw new Error(`Failed to parse static data module "${filePath}": ${parsed.error.message}`)
    }

    const edits: TextEdit[] = []
    let usedLocalRewrite = false

    for (const stmt of parsed.program.body) {
      const sourceNode =
        stmt.type === 'ImportDeclaration' || stmt.type === 'ExportAllDeclaration'
          ? stmt.source
          : stmt.type === 'ExportNamedDeclaration' && stmt.source
            ? stmt.source
            : null
      if (!sourceNode) continue

      const spec = sourceNode.value
      const pushEdit = (val: string) =>
        edits.push({
          start: sourceNode.start,
          end: sourceNode.end,
          replacement: JSON.stringify(val),
        })
      const resolved = resolveImport(spec, filePath)
      if (resolved) {
        const depExt = path.extname(resolved).toLowerCase()
        if (depExt === '.vue') {
          throw new Error(
            `Static data module "${filePath}" cannot import .vue component "${resolved}".`,
          )
        }
        if (depExt === '.ts' || depExt === '.mts') {
          usedLocalRewrite = true
          pushEdit(
            compileTsToDataUrl(
              resolved,
              resolveImport,
              resolveBarePackage,
              readFile,
              compiledUrls,
              inProgress,
            ).dataUrl,
          )
          continue
        }
        if (depExt === '.json') {
          usedLocalRewrite = true
          pushEdit(compileJsonToDataUrl(resolved, readFile))
          continue
        }
        if (depExt === '.js' || depExt === '.mjs' || depExt === '.cjs') {
          usedLocalRewrite = true
          pushEdit(toImportHref(resolved, depExt))
          continue
        }
      }

      const bareResolved = resolveBarePackage(spec, filePath)
      if (bareResolved) pushEdit(pathToFileURL(bareResolved).href)
    }

    collectImportMetaEdits(parsed.program, filePath, edits)
    const dataUrl = toJsDataUrl(applyTextEdits(stripped, edits))
    compiledUrls.set(filePath, dataUrl)
    return { dataUrl, usedLocalRewrite }
  } finally {
    inProgress.delete(filePath)
  }
}

export function createNodeResolverWithCaches(
  options: NodeResolverOptions = {},
  caches?: NodeResolverCaches,
): StaticDataResolver {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const localResolver = new ResolverFactory({
    symlinks: false,
    extensions: LOCAL_EXTENSIONS,
    extensionAlias: EXTENSION_ALIAS,
    conditionNames: WORKSPACE_CONDITIONS,
    mainFields: ['module', 'main'],
    roots: [rootDir],
    preferAbsolute: true,
    builtinModules: true,
    alias: buildNodeAliases(rootDir, options.alias),
  })
  const barePkgResolver = new ResolverFactory({
    extensions: NODE_PKG_EXTENSIONS,
    conditionNames: NODE_PKG_CONDITIONS,
    mainFields: ['module', 'main'],
    builtinModules: true,
  })

  const readFile = (filePath: string): string => {
    const absPath = path.resolve(filePath)
    if (caches?.files.has(absPath)) return caches.files.get(absPath)!
    const content = fs.readFileSync(absPath, 'utf-8')
    caches?.files.set(absPath, content)
    return content
  }

  const resolveImport = (specifier: string, importer: string): string | null => {
    if (!specifier) return null
    const importerDir = path.dirname(path.resolve(importer))
    if (RELATIVE_SPEC_RE.test(specifier)) {
      const resolved = localResolver.sync(importerDir, specifier).path ?? null
      return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
    }
    const resolved = resolveFromDirs(localResolver, importerDir, rootDir, specifier)
    if (!resolved || DECL_EXT_RE.test(resolved)) return null
    if (NODE_MODULES_RE.test(resolved)) {
      return path.extname(resolved).toLowerCase() === '.vue' ? tryRealpath(resolved) : null
    }
    return resolved
  }

  const resolveBarePackage = (specifier: string, importer: string): string | null => {
    if (!isBareOrSubpathSpecifier(specifier)) return null
    const resolved = resolveFromDirs(
      barePkgResolver,
      path.dirname(path.resolve(importer)),
      rootDir,
      specifier,
    )
    return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
  }

  const loadModuleUncached = async (absPath: string): Promise<Record<string, unknown>> => {
    const ext = path.extname(absPath).toLowerCase()
    if (ext === '.vue') {
      throw new Error(
        `Refusing to execute .vue file "${absPath}" as static data. Browser scripts are never executed at build or render time.`,
      )
    }
    if (ext === '.json') {
      const parsed: unknown = JSON.parse(readFile(absPath))
      return isRecord(parsed) ? { ...parsed, default: parsed } : { default: parsed }
    }
    if (ext === '.ts' || ext === '.mts') {
      const { dataUrl, usedLocalRewrite } = compileTsToDataUrl(
        absPath,
        resolveImport,
        resolveBarePackage,
        readFile,
        new Map(),
        new Set(),
      )
      try {
        return toModuleExports(await import(dataUrl))
      } catch (err) {
        if (!usedLocalRewrite) return toModuleExports(await import(toImportHref(absPath, ext)))
        throw err
      }
    }
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      return toModuleExports(await import(toImportHref(absPath, ext)))
    }
    throw new Error(
      `The Node.js resolver cannot load "${absPath}" directly (supported static data formats: .json, .ts, .mts, .js, .mjs, .cjs).`,
    )
  }

  const loadStaticData = (filePath: string): Promise<Record<string, unknown>> => {
    const absPath = path.resolve(filePath)
    if (caches?.data.has(absPath)) return caches.data.get(absPath)!
    const promise = loadModuleUncached(absPath)
    if (caches) {
      caches.data.set(absPath, promise)
      promise.catch(() => {
        if (caches.data.get(absPath) === promise) caches.data.delete(absPath)
      })
    }
    return promise
  }

  return { resolveImport, readFile, loadStaticData }
}

export function createNodeResolver(options: NodeResolverOptions = {}): StaticDataResolver {
  return createNodeResolverWithCaches(options)
}
