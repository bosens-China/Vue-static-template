import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  classifyViteImportQuery,
  encodeDataUri,
  isStaticAssetPath,
  nodeRuntime,
  parseImportSpecifier,
  scanModuleMetadata,
  type CompilePageCache,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { ResolverFactory } from 'oxc-resolver'
import type { LocalModuleCompileCache } from './rewrite-imports.js'
import type { NodeResolverOptions } from './types.js'
import {
  applyTextEdits,
  collectImportMetaEdits,
  compileJsonToDataUrl,
  isRecord,
  toJsDataUrl,
  type TextEdit,
} from './utils/ts-data.js'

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
  'style',
  'default',
]
const NODE_PKG_CONDITIONS = ['import', 'node', 'default']
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const DECL_EXT_RE = /\.d\.[cm]?ts$/i
const RELATIVE_SPEC_RE = /^\.\.?(?:\/|$)/

export interface NodeResolverCaches {
  files: Map<string, string>
  compileCache?: CompilePageCache
  resolvers?: Map<string, StaticDataResolver>
  localModules?: LocalModuleCompileCache
}

interface CompiledTsUrlEntry {
  dataUrl: string
  usedLocalRewrite: boolean
}

function buildResolverCacheKey(rootDir: string, alias?: Record<string, string>): string {
  if (!alias) return rootDir
  const sorted = Object.entries(alias).sort(([a], [b]) => a.localeCompare(b))
  return `${rootDir}\0${JSON.stringify(sorted)}`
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

function toImportHref(filePath: string, ext: string): string {
  const base = pathToFileURL(filePath).href
  return ext === '.cjs' ? base : `${base}?t=${getFileMtimeToken(filePath)}`
}

function compileTsToDataUrl(
  filePath: string,
  resolveImport: (specifier: string, importer: string) => string | null,
  resolveBarePackage: (specifier: string, importer: string) => string | null,
  readFile: (fp: string) => string,
  readBinaryFile: (fp: string) => Uint8Array,
  resolveAssetUrl: StaticDataResolver['resolveAssetUrl'] | undefined,
  compiledUrls: Map<string, CompiledTsUrlEntry>,
  inProgress: Set<string>,
): CompiledTsUrlEntry {
  const cached = compiledUrls.get(filePath)
  if (cached) return cached
  if (inProgress.has(filePath)) {
    throw new Error(`Circular static TypeScript data import detected involving "${filePath}".`)
  }
  inProgress.add(filePath)

  try {
    const stripped = nodeRuntime.stripTypeScript(readFile(filePath), filePath)
    const meta = scanModuleMetadata(stripped, nodeRuntime)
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
      const resolved = resolveImport(cleanSpec, filePath)
      if (resolved) {
        const assetMode =
          queryClass && 'mode' in queryClass
            ? queryClass.mode
            : isStaticAssetPath(resolved)
              ? 'asset'
              : undefined
        if (assetMode) {
          usedLocalRewrite = true
          const assetVal =
            assetMode === 'raw'
              ? readFile(resolved)
              : resolveAssetUrl
                ? resolveAssetUrl(resolved, { rootPrefix: './', mode: assetMode })
                : encodeDataUri(readBinaryFile(resolved), resolved)
          pushEdit(toJsDataUrl(`export default ${JSON.stringify(assetVal)};`))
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
          pushEdit(
            compileTsToDataUrl(
              resolved,
              resolveImport,
              resolveBarePackage,
              readFile,
              readBinaryFile,
              resolveAssetUrl,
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

    if (meta.hasImportMeta ?? stripped.includes('import.meta')) {
      const parsed = nodeRuntime.parseScriptAst(stripped, false)
      collectImportMetaEdits(parsed.program, filePath, edits)
    }
    const dataUrl = toJsDataUrl(applyTextEdits(stripped, edits))
    const entry: CompiledTsUrlEntry = { dataUrl, usedLocalRewrite }
    compiledUrls.set(filePath, entry)
    return entry
  } finally {
    inProgress.delete(filePath)
  }
}

export function createNodeResolverWithCaches(
  options: NodeResolverOptions = {},
  caches?: NodeResolverCaches,
): StaticDataResolver {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const resolverKey =
    caches?.resolvers && !options.resolveAssetUrl
      ? buildResolverCacheKey(rootDir, options.alias)
      : null
  if (resolverKey) {
    const cached = caches!.resolvers!.get(resolverKey)
    if (cached) return cached
  }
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
  const resolveImportCache = new Map<string, string | null>()
  const dataCache = new Map<string, Promise<Record<string, unknown>>>()
  const compiledUrls = new Map<string, CompiledTsUrlEntry>()

  const readFile = (filePath: string): string => {
    const absPath = path.resolve(filePath)
    if (caches?.files.has(absPath)) return caches.files.get(absPath)!
    const content = fs.readFileSync(absPath, 'utf-8')
    caches?.files.set(absPath, content)
    return content
  }

  const resolveImportUncached = (specifier: string, importerDir: string): string | null => {
    if (RELATIVE_SPEC_RE.test(specifier)) {
      const resolved = localResolver.sync(importerDir, specifier).path ?? null
      return resolved && !DECL_EXT_RE.test(resolved) ? resolved : null
    }
    const resolved = resolveFromDirs(localResolver, importerDir, rootDir, specifier)
    if (!resolved || DECL_EXT_RE.test(resolved)) return null
    if (NODE_MODULES_RE.test(resolved)) {
      const ext = path.extname(resolved).toLowerCase()
      return ext === '.vue' || ext === '.css' || isStaticAssetPath(resolved)
        ? tryRealpath(resolved)
        : null
    }
    return resolved
  }

  const resolveImport = (specifier: string, importer: string): string | null => {
    if (!specifier) return null
    const importerDir = path.dirname(path.resolve(importer))
    const key = `${importerDir}\0${specifier}`
    if (resolveImportCache.has(key)) return resolveImportCache.get(key)!
    const result = resolveImportUncached(specifier, importerDir)
    resolveImportCache.set(key, result)
    return result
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

  const readBinaryFile = (filePath: string): Uint8Array => fs.readFileSync(path.resolve(filePath))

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
        readBinaryFile,
        options.resolveAssetUrl,
        caches ? compiledUrls : new Map(),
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
    if (caches && dataCache.has(absPath)) return dataCache.get(absPath)!
    const promise = loadModuleUncached(absPath)
    if (caches) {
      dataCache.set(absPath, promise)
      promise.catch(() => {
        if (dataCache.get(absPath) === promise) dataCache.delete(absPath)
      })
    }
    return promise
  }

  const resolver: StaticDataResolver = {
    resolveImport,
    readFile,
    readBinaryFile,
    loadStaticData,
    ...(options.resolveAssetUrl ? { resolveAssetUrl: options.resolveAssetUrl } : {}),
  }
  if (resolverKey) caches!.resolvers!.set(resolverKey, resolver)
  return resolver
}

export function createNodeResolver(options: NodeResolverOptions = {}): StaticDataResolver {
  return createNodeResolverWithCaches(options)
}
