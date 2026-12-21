import path from 'node:path'
import {
  classifyViteImportQuery,
  encodeDataUri,
  isStaticAssetPath,
  nodeRuntime,
  parseImportSpecifier,
  VueStaticCompileError,
  type CompiledAsset,
  type CompiledLocalModule,
  type ScannedStaticImport,
  type StaticDataResolver,
} from '@vue-static-template/core'
import {
  applyReplacements,
  assertNoCompileTimeOnlyMacroImports,
  checkOxcSyntaxError,
  formatSingleQuotedString,
  isLocalOnlySpecifier,
  isPureReactivityBrowserImport,
  normalizePosixPath,
  REACTIVITY_RUNTIME_PACKAGE,
  scanOxcModuleMetadata,
  toLocalModuleFileName,
  type OxcModuleSource,
  type SpanReplacement,
} from './oxc-meta.js'
import { compileJsonModuleCode } from './ts-data.js'

export interface RewrittenScriptsResult {
  scripts: CompiledAsset[]
  localDeps: Map<string, string[]>
}

interface StrippedLocalModuleEntry {
  raw: string
  js: string
  hasError: boolean
  errorMessage?: string
  sources: readonly OxcModuleSource[]
  imports: readonly ScannedStaticImport[]
}

export interface NodeLocalModule extends CompiledLocalModule {
  query?: string | null
}

interface QueuedLocalModule {
  fileName: string
  sourcePath: string
  query?: string | null
}

interface CompiledLocalModuleBatch {
  assets: CompiledAsset[]
  localDeps: Array<[string, string[]]>
  addedNpmImports: string[]
  addedUsedFiles: string[]
  rawBySource: Array<[string, string]>
}

export interface LocalModuleCompileCache {
  stripped: Map<string, StrippedLocalModuleEntry>
  readonly batches: WeakMap<StaticDataResolver, Map<string, CompiledLocalModuleBatch>>
  clear(): void
}

export function createLocalModuleCompileCache(): LocalModuleCompileCache {
  const stripped = new Map<string, StrippedLocalModuleEntry>()
  let batches = new WeakMap<StaticDataResolver, Map<string, CompiledLocalModuleBatch>>()
  return {
    stripped,
    get batches() {
      return batches
    },
    clear() {
      stripped.clear()
      batches = new WeakMap()
    },
  }
}

export interface CompileLocalModulesParams {
  localModules: readonly NodeLocalModule[] | undefined
  resolver: StaticDataResolver
  cacheKeyResolver?: StaticDataResolver
  rootPrefix?: string
  npmImports: string[]
  usedFiles: string[]
  resolveImport?: (specifier: string) => string
  cache?: LocalModuleCompileCache
}

export function compileLocalModulesForNode(
  params: CompileLocalModulesParams,
): RewrittenScriptsResult {
  const {
    localModules,
    resolver,
    cacheKeyResolver = resolver,
    rootPrefix = './',
    npmImports,
    usedFiles,
    resolveImport,
    cache,
  } = params
  if (!localModules || localModules.length === 0) return { scripts: [], localDeps: new Map() }

  const batchKey =
    !resolveImport && cache
      ? `${rootPrefix}\0\0${localModules.map((m) => `${normalizePosixPath(m.fileName)}\0${m.sourcePath}${m.query ?? ''}`).join('\0\0')}`
      : null
  if (batchKey && cache) {
    const cached = cache.batches.get(cacheKeyResolver)?.get(batchKey)
    const isFresh =
      cached !== undefined &&
      cached.rawBySource.every(([fp, raw]) => {
        try {
          return resolver.readFile(fp) === raw
        } catch {
          return false
        }
      })
    if (isFresh && cached) {
      for (const pkg of cached.addedNpmImports) {
        if (!npmImports.includes(pkg)) npmImports.push(pkg)
      }
      for (const fp of cached.addedUsedFiles) {
        if (!usedFiles.includes(fp)) usedFiles.push(fp)
      }
      return {
        scripts: cached.assets.map((asset) => ({ ...asset })),
        localDeps: new Map(cached.localDeps.map(([k, deps]) => [k, [...deps]])),
      }
    }
  }

  const queue: QueuedLocalModule[] = []
  const sourceToFile = new Map<string, string>()
  const usedFileNames = new Set<string>()
  const out: CompiledAsset[] = []
  const localDeps = new Map<string, string[]>()
  const addedNpmImports: string[] = []
  const addedUsedFiles: string[] = []
  const rawBySource: Array<[string, string]> = []
  let hasUncacheableBinaryAsset = false

  const trackNpm = (pkg: string): void => {
    if (!addedNpmImports.includes(pkg)) addedNpmImports.push(pkg)
    if (!npmImports.includes(pkg)) npmImports.push(pkg)
  }
  const trackUsedFile = (fp: string): void => {
    if (!addedUsedFiles.includes(fp)) addedUsedFiles.push(fp)
    if (!usedFiles.includes(fp)) usedFiles.push(fp)
  }

  for (const mod of localModules) {
    const fileName = normalizePosixPath(mod.fileName)
    const queueKey = mod.query ? `${mod.sourcePath}${mod.query}` : mod.sourcePath
    sourceToFile.set(queueKey, fileName)
    usedFileNames.add(fileName)
    queue.push({ fileName, sourcePath: mod.sourcePath, query: mod.query })
  }

  while (queue.length > 0) {
    const mod = queue.shift()!
    trackUsedFile(mod.sourcePath)
    const modExt = path.extname(mod.sourcePath).toLowerCase()
    const queryClass = classifyViteImportQuery(mod.query ?? null)
    const selfAssetMode =
      queryClass && 'mode' in queryClass
        ? queryClass.mode
        : isStaticAssetPath(mod.sourcePath)
          ? 'asset'
          : undefined

    if (selfAssetMode) {
      let assetVal: string
      if (selfAssetMode === 'raw') {
        const raw = resolver.readFile(mod.sourcePath)
        rawBySource.push([mod.sourcePath, raw])
        assetVal = raw
      } else if (resolver.resolveAssetUrl) {
        hasUncacheableBinaryAsset = true
        assetVal = resolver.resolveAssetUrl(mod.sourcePath, { rootPrefix, mode: selfAssetMode })
      } else if (resolver.readBinaryFile) {
        hasUncacheableBinaryAsset = true
        assetVal = encodeDataUri(resolver.readBinaryFile(mod.sourcePath), mod.sourcePath)
      } else {
        const raw = resolver.readFile(mod.sourcePath)
        rawBySource.push([mod.sourcePath, raw])
        assetVal = encodeDataUri(Buffer.from(raw, 'utf-8'), mod.sourcePath)
      }
      localDeps.set(mod.fileName, [])
      out.push({ fileName: mod.fileName, code: `export default ${JSON.stringify(assetVal)};` })
      continue
    }

    if (modExt === '.css') {
      throw new VueStaticCompileError({
        code: 'UNSUPPORTED_LOCAL_CSS_IMPORT',
        file: mod.sourcePath,
        message: `External browser module cannot import CSS file "${mod.sourcePath}".`,
      })
    }

    if (modExt === '.json') {
      const raw = resolver.readFile(mod.sourcePath)
      rawBySource.push([mod.sourcePath, raw])
      let jsonCode: string
      try {
        jsonCode = compileJsonModuleCode(raw)
      } catch (err) {
        throw new VueStaticCompileError({
          code: 'LOCAL_MODULE_SYNTAX_ERROR',
          file: mod.sourcePath,
          message: `Failed to parse JSON module "${mod.sourcePath}": ${err instanceof Error ? err.message : String(err)}`,
        })
      }
      localDeps.set(mod.fileName, [])
      out.push({ fileName: mod.fileName, code: jsonCode })
      continue
    }

    const raw = resolver.readFile(mod.sourcePath)
    rawBySource.push([mod.sourcePath, raw])

    let entry = cache?.stripped.get(mod.sourcePath)
    if (!entry || entry.raw !== raw) {
      const rawSyntaxErr = checkOxcSyntaxError(raw, mod.sourcePath)
      if (rawSyntaxErr) {
        entry = {
          raw,
          js: '',
          hasError: true,
          errorMessage: rawSyntaxErr,
          sources: [],
          imports: [],
        }
      } else {
        const js = nodeRuntime.stripTypeScript(raw, mod.sourcePath)
        const meta = scanOxcModuleMetadata(js, mod.sourcePath)
        entry = {
          raw,
          js,
          hasError: meta.hasError,
          errorMessage: meta.error?.message,
          sources: meta.sources,
          imports: meta.imports,
        }
      }
      cache?.stripped.set(mod.sourcePath, entry)
    }

    if (entry.hasError) {
      throw new VueStaticCompileError({
        code: 'LOCAL_MODULE_SYNTAX_ERROR',
        file: mod.sourcePath,
        message: `Failed to parse local module "${mod.sourcePath}": ${entry.errorMessage ?? 'Syntax error'}`,
      })
    }

    assertNoCompileTimeOnlyMacroImports(entry.imports, mod.sourcePath, entry.js)

    const replacements: SpanReplacement[] = []
    const modDeps: string[] = []
    const modDir = path.posix.dirname(mod.fileName)

    for (const sourceNode of entry.sources) {
      const spec = sourceNode.value
      if (isPureReactivityBrowserImport(sourceNode, entry.imports)) {
        trackNpm(REACTIVITY_RUNTIME_PACKAGE)
        const target = resolveImport
          ? resolveImport(REACTIVITY_RUNTIME_PACKAGE)
          : REACTIVITY_RUNTIME_PACKAGE
        replacements.push({
          start: sourceNode.start,
          end: sourceNode.end,
          text: formatSingleQuotedString(target),
        })
        continue
      }

      const { cleanSpec, query } = parseImportSpecifier(spec)
      const depQueryClass = classifyViteImportQuery(query)
      const resolvedLocal = resolver.resolveImport(cleanSpec, mod.sourcePath)
      if (resolvedLocal) {
        const depExt = path.extname(resolvedLocal).toLowerCase()
        const depAssetMode =
          depQueryClass && 'mode' in depQueryClass
            ? depQueryClass.mode
            : isStaticAssetPath(resolvedLocal)
              ? 'asset'
              : undefined

        if (!depAssetMode && depExt === '.css') {
          throw new VueStaticCompileError({
            code: 'UNSUPPORTED_LOCAL_CSS_IMPORT',
            file: mod.sourcePath,
            message: `External browser module "${mod.sourcePath}" cannot import CSS file "${spec}".`,
          })
        }
        if (!depAssetMode && depExt === '.vue') {
          throw new VueStaticCompileError({
            code: 'UNSUPPORTED_LOCAL_VUE_IMPORT',
            file: mod.sourcePath,
            message: `External browser module "${mod.sourcePath}" cannot import Vue component "${spec}".`,
          })
        }

        const queueKey = query ? `${resolvedLocal}${query}` : resolvedLocal
        let targetFile = sourceToFile.get(queueKey)
        if (!targetFile) {
          targetFile = toLocalModuleFileName(resolvedLocal, usedFileNames, mod.fileName)
          sourceToFile.set(queueKey, targetFile)
          usedFileNames.add(targetFile)
          queue.push({ fileName: targetFile, sourcePath: resolvedLocal, query })
        }
        if (!sourceNode.isDynamic && !modDeps.includes(targetFile)) modDeps.push(targetFile)
        const rel = path.posix.relative(modDir, targetFile)
        replacements.push({
          start: sourceNode.start,
          end: sourceNode.end,
          text: formatSingleQuotedString(rel.startsWith('.') ? rel : `./${rel}`),
        })
        continue
      }

      if (isLocalOnlySpecifier(cleanSpec)) {
        throw new VueStaticCompileError({
          code: 'LOCAL_MODULE_NOT_FOUND',
          file: mod.sourcePath,
          message: `Cannot resolve local module "${spec}" imported from "${mod.sourcePath}".`,
        })
      }

      if (!cleanSpec.startsWith('virtual:')) {
        trackNpm(spec)
        if (resolveImport) {
          replacements.push({
            start: sourceNode.start,
            end: sourceNode.end,
            text: formatSingleQuotedString(resolveImport(spec)),
          })
        }
      }
    }

    localDeps.set(mod.fileName, modDeps)
    out.push({ fileName: mod.fileName, code: applyReplacements(entry.js, replacements) })
  }

  if (batchKey && cache && !hasUncacheableBinaryAsset) {
    let byBatch = cache.batches.get(cacheKeyResolver)
    if (!byBatch) {
      byBatch = new Map()
      cache.batches.set(cacheKeyResolver, byBatch)
    }
    byBatch.set(batchKey, {
      assets: out.map((asset) => ({ ...asset })),
      localDeps: [...localDeps.entries()].map(([k, deps]) => [k, [...deps]]),
      addedNpmImports,
      addedUsedFiles,
      rawBySource,
    })
  }

  return { scripts: out, localDeps }
}
