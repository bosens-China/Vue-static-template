import path from 'node:path'
import {
  classifyViteImportQuery,
  isStaticAssetPath,
  parseImportSpecifier,
  VueStaticCompileError,
  type CompiledAsset,
  type StaticDataResolver,
} from '@vue-static-template/core'
import {
  compileLocalModulesForNode,
  createLocalModuleCompileCache,
  type CompileLocalModulesParams,
  type LocalModuleCompileCache,
  type NodeLocalModule,
  type RewrittenScriptsResult,
} from './utils/local-modules.js'
import {
  applyReplacements,
  formatSingleQuotedString,
  isLocalOnlySpecifier,
  normalizePosixPath,
  REACTIVITY_ALIAS_SOURCES,
  REACTIVITY_RUNTIME_PACKAGE,
  scanOxcModuleMetadata,
  toLocalModuleFileName,
  type SpanReplacement,
} from './utils/oxc-meta.js'

export {
  compileLocalModulesForNode,
  createLocalModuleCompileCache,
  type CompileLocalModulesParams,
  type LocalModuleCompileCache,
  type NodeLocalModule,
  type RewrittenScriptsResult,
}

const VENDOR_DIR_PREFIX = 'assets/js/vendor/'

function extractVendorPackage(fromFileName: string, specifier: string): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null
  const normalizedFrom = normalizePosixPath(fromFileName)
  const dir = path.posix.dirname(normalizedFrom)
  const target = path.posix.normalize(path.posix.join(dir, specifier))
  if (!target.startsWith(VENDOR_DIR_PREFIX) || !target.endsWith('.js')) return null
  return target.slice(VENDOR_DIR_PREFIX.length, -'.js'.length)
}

function resolveLocalDep(fromFileName: string, specifier: string): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null
  const normalizedFrom = normalizePosixPath(fromFileName)
  const dir = path.posix.dirname(normalizedFrom)
  return path.posix.normalize(path.posix.join(dir, specifier))
}

export function rewriteScriptAssets(
  scripts: CompiledAsset[],
  npmImports: string[],
  resolveImport?: (specifier: string) => string,
  dynamicLocalContext?: {
    entryFile: string
    resolver: StaticDataResolver
    initialLocalModules?: readonly NodeLocalModule[]
    existingFileNames: Set<string>
    extraLocalModules: NodeLocalModule[]
  },
): RewrittenScriptsResult {
  for (const pkg of npmImports) {
    if (isLocalOnlySpecifier(pkg)) {
      throw new VueStaticCompileError({
        code: 'LOCAL_MODULE_NOT_FOUND',
        file: dynamicLocalContext?.entryFile ?? '',
        message: `Cannot resolve local module "${pkg}".`,
      })
    }
  }

  const npmSet = new Set(npmImports)
  const localDeps = new Map<string, string[]>()
  const rewrittenScripts: CompiledAsset[] = []
  const dynamicSourceToFile = new Map<string, string>()
  for (const mod of dynamicLocalContext?.initialLocalModules ?? []) {
    const key = mod.query ? `${mod.sourcePath}${mod.query}` : mod.sourcePath
    dynamicSourceToFile.set(key, normalizePosixPath(mod.fileName))
  }

  for (const script of scripts) {
    const fileName = normalizePosixPath(script.fileName)
    const importerFile = script.sourceFile ?? dynamicLocalContext?.entryFile ?? fileName
    const deps: string[] = []
    const replacements: SpanReplacement[] = []
    const meta = scanOxcModuleMetadata(script.code, fileName)

    if (!meta.hasError) {
      for (const sourceNode of meta.sources) {
        const spec = sourceNode.value
        const vendorPkg = extractVendorPackage(fileName, spec)
        if (vendorPkg && npmSet.has(vendorPkg)) {
          const finalSpec = resolveImport ? resolveImport(vendorPkg) : vendorPkg
          replacements.push({
            start: sourceNode.start,
            end: sourceNode.end,
            text: formatSingleQuotedString(finalSpec),
          })
          continue
        }

        const localTarget = resolveLocalDep(fileName, spec)
        if (localTarget && !sourceNode.isDynamic) {
          if (!deps.includes(localTarget)) deps.push(localTarget)
          continue
        }

        if (sourceNode.isDynamic && dynamicLocalContext) {
          if (REACTIVITY_ALIAS_SOURCES.has(spec)) {
            if (!npmSet.has(REACTIVITY_RUNTIME_PACKAGE)) {
              npmSet.add(REACTIVITY_RUNTIME_PACKAGE)
              npmImports.push(REACTIVITY_RUNTIME_PACKAGE)
            }
            const finalSpec = resolveImport
              ? resolveImport(REACTIVITY_RUNTIME_PACKAGE)
              : REACTIVITY_RUNTIME_PACKAGE
            replacements.push({
              start: sourceNode.start,
              end: sourceNode.end,
              text: formatSingleQuotedString(finalSpec),
            })
            continue
          }

          const { cleanSpec, query } = parseImportSpecifier(spec)
          const depQueryClass = classifyViteImportQuery(query)
          const resolvedDyn = dynamicLocalContext.resolver.resolveImport(cleanSpec, importerFile)
          if (resolvedDyn) {
            const depExt = path.extname(resolvedDyn).toLowerCase()
            const depAssetMode =
              depQueryClass && 'mode' in depQueryClass
                ? depQueryClass.mode
                : isStaticAssetPath(resolvedDyn)
                  ? 'asset'
                  : undefined
            if (!depAssetMode && depExt === '.css') {
              throw new VueStaticCompileError({
                code: 'UNSUPPORTED_LOCAL_CSS_IMPORT',
                file: importerFile,
                message: `Dynamic browser import in "${importerFile}" cannot import CSS file "${spec}".`,
              })
            }
            if (!depAssetMode && depExt === '.vue') {
              throw new VueStaticCompileError({
                code: 'UNSUPPORTED_LOCAL_VUE_IMPORT',
                file: importerFile,
                message: `Dynamic browser import in "${importerFile}" cannot import Vue component "${spec}".`,
              })
            }
            const queueKey = query ? `${resolvedDyn}${query}` : resolvedDyn
            let targetFile = dynamicSourceToFile.get(queueKey)
            if (!targetFile) {
              targetFile = toLocalModuleFileName(
                resolvedDyn,
                dynamicLocalContext.existingFileNames,
                'assets/js/utils/entry.js',
              )
              dynamicSourceToFile.set(queueKey, targetFile)
              dynamicLocalContext.existingFileNames.add(targetFile)
              dynamicLocalContext.extraLocalModules.push({
                fileName: targetFile,
                sourcePath: resolvedDyn,
                ...(query ? { query } : {}),
              })
            }
            const rel = path.posix.relative(path.posix.dirname(fileName), targetFile)
            replacements.push({
              start: sourceNode.start,
              end: sourceNode.end,
              text: formatSingleQuotedString(rel.startsWith('.') ? rel : `./${rel}`),
            })
            continue
          }

          if (localTarget && dynamicLocalContext.existingFileNames.has(localTarget)) {
            continue
          }
        } else if (sourceNode.isDynamic && localTarget) {
          continue
        }

        if (isLocalOnlySpecifier(spec)) {
          throw new VueStaticCompileError({
            code: 'LOCAL_MODULE_NOT_FOUND',
            file: importerFile,
            message: `Cannot resolve local module "${spec}".`,
          })
        }

        if (!spec.startsWith('virtual:')) {
          if (!npmSet.has(spec)) {
            npmSet.add(spec)
            npmImports.push(spec)
          }
          if (resolveImport) {
            replacements.push({
              start: sourceNode.start,
              end: sourceNode.end,
              text: formatSingleQuotedString(resolveImport(spec)),
            })
          }
        }
      }
    }

    localDeps.set(fileName, deps)
    rewrittenScripts.push({
      fileName,
      code: applyReplacements(script.code, replacements),
    })
  }

  return { scripts: rewrittenScripts, localDeps }
}

export function collectModulePreloads(
  entryScriptFiles: string[],
  allScripts: CompiledAsset[],
  localDeps: Map<string, string[]>,
): string[] {
  const available = new Set(allScripts.map((s) => normalizePosixPath(s.fileName)))
  const entries = new Set(entryScriptFiles.map((f) => normalizePosixPath(f)))
  const visited = new Set<string>(entries)
  const queue = [...entries]
  const preloads: string[] = []

  while (queue.length > 0) {
    const current = queue.shift()!
    const deps = localDeps.get(current) ?? []
    for (const dep of deps) {
      if (visited.has(dep)) continue
      visited.add(dep)
      if (available.has(dep) && !entries.has(dep)) {
        preloads.push(dep)
        queue.push(dep)
      }
    }
  }

  return preloads
}
