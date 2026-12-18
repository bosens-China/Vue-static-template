import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { nodeRuntime, type StaticDataResolver } from '@vue-static-template/core'
import type { NodeResolverOptions } from './types.js'
import { resolveEsmBarePackage, resolveWorkspaceSelfPackage } from './utils/pkg-exports.js'

const RESOLVE_EXTENSIONS = ['.vue', '.ts', '.mts', '.json', '.mjs', '.js', '.cjs']
const INDEX_FILES = RESOLVE_EXTENSIONS.map((ext) => `index${ext}`)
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

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}

function getFileMtimeToken(filePath: string): string {
  try {
    return String(Math.trunc(fs.statSync(filePath).mtimeMs))
  } catch {
    return '0'
  }
}

function resolveCandidate(basePath: string): string | null {
  if (isFile(basePath)) return basePath
  if (basePath.endsWith('.js') && isFile(`${basePath.slice(0, -3)}.ts`)) {
    return `${basePath.slice(0, -3)}.ts`
  }
  if (basePath.endsWith('.mjs') && isFile(`${basePath.slice(0, -4)}.mts`)) {
    return `${basePath.slice(0, -4)}.mts`
  }
  for (const ext of RESOLVE_EXTENSIONS) {
    if (isFile(`${basePath}${ext}`)) return `${basePath}${ext}`
  }
  for (const indexFile of INDEX_FILES) {
    const indexPath = path.join(basePath, indexFile)
    if (isFile(indexPath)) return indexPath
  }
  return null
}

function matchAlias(specifier: string, aliasEntries: Array<[string, string]>): string | null {
  for (const [find, replacement] of aliasEntries) {
    if (specifier === find) return replacement
    if (find.endsWith('/') && specifier.startsWith(find)) {
      return path.resolve(replacement, specifier.slice(find.length))
    }
    if (!find.endsWith('/') && specifier.startsWith(`${find}/`)) {
      return path.resolve(replacement, specifier.slice(find.length + 1))
    }
  }
  return null
}

function resolveBarePackage(specifier: string, importer: string, rootDir: string): string | null {
  for (const base of [importer, path.join(rootDir, 'package.json')]) {
    try {
      const resolved = createRequire(base).resolve(specifier)
      if (isFile(resolved)) return resolved
    } catch {
      // Try next resolution base
    }
  }
  return resolveEsmBarePackage(specifier, importer, rootDir)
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
  if (
    node.type === 'MemberExpression' &&
    node.computed === false &&
    isRecord(node.object) &&
    node.object.type === 'MetaProperty' &&
    isRecord(node.object.meta) &&
    node.object.meta.name === 'import' &&
    isRecord(node.object.property) &&
    node.object.property.name === 'meta' &&
    isRecord(node.property) &&
    node.property.type === 'Identifier' &&
    typeof node.start === 'number' &&
    typeof node.end === 'number'
  ) {
    const replacements: Record<string, string> = {
      url: pathToFileURL(filePath).href,
      dirname: path.dirname(filePath),
      filename: filePath,
    }
    const target =
      typeof node.property.name === 'string' && Object.hasOwn(replacements, node.property.name)
        ? replacements[node.property.name]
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
  rootDir: string,
  resolveImport: (specifier: string, importer: string) => string | null,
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
          const child = compileTsToDataUrl(
            resolved,
            rootDir,
            resolveImport,
            readFile,
            compiledUrls,
            inProgress,
          )
          edits.push({
            start: sourceNode.start,
            end: sourceNode.end,
            replacement: JSON.stringify(child.dataUrl),
          })
          continue
        }
        if (depExt === '.json') {
          usedLocalRewrite = true
          const jsonUrl = compileJsonToDataUrl(resolved, readFile)
          edits.push({
            start: sourceNode.start,
            end: sourceNode.end,
            replacement: JSON.stringify(jsonUrl),
          })
          continue
        }
        if (depExt === '.js' || depExt === '.mjs' || depExt === '.cjs') {
          usedLocalRewrite = true
          edits.push({
            start: sourceNode.start,
            end: sourceNode.end,
            replacement: JSON.stringify(toImportHref(resolved, depExt)),
          })
          continue
        }
      }

      if (!spec.startsWith('node:') && !spec.startsWith('data:') && !spec.startsWith('file:')) {
        const bareResolved = resolveBarePackage(spec, filePath, rootDir)
        if (bareResolved) {
          edits.push({
            start: sourceNode.start,
            end: sourceNode.end,
            replacement: JSON.stringify(pathToFileURL(bareResolved).href),
          })
        }
      }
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
  const aliasEntries = Object.entries(options.alias ?? {})
    .filter(([key]) => key.length > 0)
    .map(([key, target]): [string, string] => [key, path.resolve(rootDir, target)])
    .sort((a, b) => b[0].length - a[0].length)

  const readFile = (filePath: string): string => {
    const absPath = path.resolve(filePath)
    if (caches?.files.has(absPath)) return caches.files.get(absPath)!
    const content = fs.readFileSync(absPath, 'utf-8')
    caches?.files.set(absPath, content)
    return content
  }

  const resolveImport = (specifier: string, importer: string): string | null => {
    const aliased = matchAlias(specifier, aliasEntries)
    if (aliased !== null) return resolveCandidate(aliased)
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      return resolveCandidate(path.resolve(path.dirname(importer), specifier))
    }
    if (path.isAbsolute(specifier)) {
      const direct = isFile(specifier) ? specifier : path.resolve(rootDir, specifier.slice(1))
      return resolveCandidate(direct)
    }
    if (specifier.startsWith('@/')) {
      return resolveCandidate(path.resolve(rootDir, 'src', specifier.slice(2)))
    }
    const workspaceResolved = resolveWorkspaceSelfPackage(
      specifier,
      importer,
      rootDir,
      resolveCandidate,
    )
    if (workspaceResolved) return workspaceResolved
    return specifier.endsWith('.vue') ? resolveBarePackage(specifier, importer, rootDir) : null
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
        rootDir,
        resolveImport,
        readFile,
        new Map(),
        new Set(),
      )
      try {
        const loaded: unknown = await import(dataUrl)
        return isRecord(loaded) ? { ...loaded } : { default: loaded }
      } catch (err) {
        if (!usedLocalRewrite) {
          const loaded: unknown = await import(toImportHref(absPath, ext))
          return isRecord(loaded) ? { ...loaded } : { default: loaded }
        }
        throw err
      }
    }
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      const loaded: unknown = await import(toImportHref(absPath, ext))
      return isRecord(loaded) ? { ...loaded } : { default: loaded }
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
