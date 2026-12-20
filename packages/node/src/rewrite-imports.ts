import path from 'node:path'
import {
  nodeRuntime,
  scanModuleMetadata,
  VueStaticCompileError,
  type CompiledAsset,
  type CompiledLocalModule,
  type ScannedStaticImport,
  type StaticDataResolver,
  type StaticModuleSource,
} from '@vue-static-template/core'

const VENDOR_DIR_PREFIX = 'assets/js/vendor/'
const REACTIVITY_PKG = '@vue-static-template/core/reactivity'
const COMPILE_TIME_ONLY_MACROS = new Set(['useId', 'useTemplateRef', 'definePageMeta'])
const REACTIVITY_ALIAS_SOURCES = new Set([
  'vite-plugin-vue-static',
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/node',
  '@vue-static-template/node/reactivity',
  '@vue-static-template/core',
  REACTIVITY_PKG,
])

interface SpanReplacement {
  start: number
  end: number
  text: string
}

export interface RewrittenScriptsResult {
  scripts: CompiledAsset[]
  localDeps: Map<string, string[]>
}

interface StrippedLocalModuleEntry {
  raw: string
  js: string
  hasError: boolean
  sources: readonly StaticModuleSource[]
  imports: readonly ScannedStaticImport[]
}

function assertNoCompileTimeOnlyMacroImports(
  imports: readonly ScannedStaticImport[],
  sourcePath: string,
): void {
  for (const imp of imports) {
    if (imp.isTypeOnly || !REACTIVITY_ALIAS_SOURCES.has(imp.source)) continue
    const banned = imp.named.filter((name) => COMPILE_TIME_ONLY_MACROS.has(name))
    if (banned.length > 0) {
      throw new VueStaticCompileError({
        code: 'COMPILE_TIME_ONLY_MACRO_IMPORT',
        file: sourcePath,
        message: `Compile-time macro(s) ${banned.map((m) => `\`${m}\``).join(', ')} imported from \`${imp.source}\` can only be used inside \`.vue\` \`<script setup lang="ts">\` blocks, not in external \`.ts\`/\`.js\` modules.`,
      })
    }
  }
}

interface CompiledLocalModuleBatch {
  assets: CompiledAsset[]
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

function formatSingleQuotedString(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  return `'${escaped}'`
}

function normalizePosixPath(fileName: string): string {
  return fileName.replace(/\\/g, '/').replace(/^\/+/, '')
}

function extractVendorPackage(fromFileName: string, specifier: string): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return null
  }
  const normalizedFrom = normalizePosixPath(fromFileName)
  const dir = path.posix.dirname(normalizedFrom)
  const target = path.posix.normalize(path.posix.join(dir, specifier))
  if (!target.startsWith(VENDOR_DIR_PREFIX) || !target.endsWith('.js')) {
    return null
  }
  return target.slice(VENDOR_DIR_PREFIX.length, -'.js'.length)
}

function resolveLocalDep(fromFileName: string, specifier: string): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return null
  }
  const normalizedFrom = normalizePosixPath(fromFileName)
  const dir = path.posix.dirname(normalizedFrom)
  return path.posix.normalize(path.posix.join(dir, specifier))
}

function applyReplacements(code: string, replacements: SpanReplacement[]): string {
  if (replacements.length === 0) {
    return code
  }
  const sorted = [...replacements].sort((a, b) => b.start - a.start)
  let output = code
  for (const rep of sorted) {
    output = `${output.slice(0, rep.start)}${rep.text}${output.slice(rep.end)}`
  }
  return output
}

function toLocalModuleFileName(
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

export function compileLocalModulesForNode(
  localModules: readonly CompiledLocalModule[] | undefined,
  resolver: StaticDataResolver,
  npmImports: string[],
  usedFiles: string[],
  resolveImport?: (specifier: string) => string,
  cache?: LocalModuleCompileCache,
): CompiledAsset[] {
  if (!localModules || localModules.length === 0) return []

  const batchKey =
    !resolveImport && cache
      ? localModules.map((m) => `${normalizePosixPath(m.fileName)}\0${m.sourcePath}`).join('\0\0')
      : null
  if (batchKey && cache) {
    const cached = cache.batches.get(resolver)?.get(batchKey)
    if (cached && cached.rawBySource.every(([fp, raw]) => resolver.readFile(fp) === raw)) {
      for (const pkg of cached.addedNpmImports) {
        if (!npmImports.includes(pkg)) npmImports.push(pkg)
      }
      for (const fp of cached.addedUsedFiles) {
        if (!usedFiles.includes(fp)) usedFiles.push(fp)
      }
      return cached.assets.map((asset) => ({ ...asset }))
    }
  }

  const queue: CompiledLocalModule[] = []
  const sourceToFile = new Map<string, string>()
  const usedFileNames = new Set<string>()
  const out: CompiledAsset[] = []
  const addedNpmImports: string[] = []
  const addedUsedFiles: string[] = []
  const rawBySource: Array<[string, string]> = []

  const trackNpm = (pkg: string): void => {
    if (!addedNpmImports.includes(pkg)) addedNpmImports.push(pkg)
    if (!npmImports.includes(pkg)) npmImports.push(pkg)
  }

  for (const mod of localModules) {
    const fileName = normalizePosixPath(mod.fileName)
    sourceToFile.set(mod.sourcePath, fileName)
    usedFileNames.add(fileName)
    queue.push({ fileName, sourcePath: mod.sourcePath })
  }

  while (queue.length > 0) {
    const mod = queue.shift()!
    if (!addedUsedFiles.includes(mod.sourcePath)) addedUsedFiles.push(mod.sourcePath)
    if (!usedFiles.includes(mod.sourcePath)) usedFiles.push(mod.sourcePath)
    const raw = resolver.readFile(mod.sourcePath)
    rawBySource.push([mod.sourcePath, raw])

    let entry = cache?.stripped.get(mod.sourcePath)
    if (!entry || entry.raw !== raw) {
      const js = nodeRuntime.stripTypeScript(raw, mod.sourcePath)
      const meta = scanModuleMetadata(js, nodeRuntime)
      entry = { raw, js, hasError: meta.hasError, sources: meta.sources, imports: meta.imports }
      cache?.stripped.set(mod.sourcePath, entry)
    }

    if (!entry.hasError) {
      assertNoCompileTimeOnlyMacroImports(entry.imports, mod.sourcePath)
    }

    const replacements: SpanReplacement[] = []
    if (!entry.hasError) {
      const modDir = path.posix.dirname(mod.fileName)
      for (const sourceNode of entry.sources) {
        const spec = sourceNode.value
        if (REACTIVITY_ALIAS_SOURCES.has(spec)) {
          trackNpm(REACTIVITY_PKG)
          const target = resolveImport ? resolveImport(REACTIVITY_PKG) : REACTIVITY_PKG
          replacements.push({
            start: sourceNode.start,
            end: sourceNode.end,
            text: formatSingleQuotedString(target),
          })
          continue
        }

        const resolvedLocal = resolver.resolveImport(spec, mod.sourcePath)
        if (resolvedLocal && !resolvedLocal.endsWith('.vue')) {
          let targetFile = sourceToFile.get(resolvedLocal)
          if (!targetFile) {
            targetFile = toLocalModuleFileName(resolvedLocal, usedFileNames, mod.fileName)
            sourceToFile.set(resolvedLocal, targetFile)
            usedFileNames.add(targetFile)
            queue.push({ fileName: targetFile, sourcePath: resolvedLocal })
          }
          const rel = path.posix.relative(modDir, targetFile)
          replacements.push({
            start: sourceNode.start,
            end: sourceNode.end,
            text: formatSingleQuotedString(rel.startsWith('.') ? rel : `./${rel}`),
          })
          continue
        }

        if (!spec.startsWith('.') && !spec.startsWith('/') && !spec.startsWith('virtual:')) {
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
    }
    out.push({
      fileName: mod.fileName,
      code: applyReplacements(entry.js, replacements),
    })
  }

  if (batchKey && cache) {
    let byBatch = cache.batches.get(resolver)
    if (!byBatch) {
      byBatch = new Map()
      cache.batches.set(resolver, byBatch)
    }
    byBatch.set(batchKey, {
      assets: out.map((asset) => ({ ...asset })),
      addedNpmImports,
      addedUsedFiles,
      rawBySource,
    })
  }
  return out
}

export function rewriteScriptAssets(
  scripts: CompiledAsset[],
  npmImports: string[],
  resolveImport?: (specifier: string) => string,
): RewrittenScriptsResult {
  const npmSet = new Set(npmImports)
  const localDeps = new Map<string, string[]>()
  const rewrittenScripts: CompiledAsset[] = []

  for (const script of scripts) {
    const fileName = normalizePosixPath(script.fileName)
    const deps: string[] = []
    const replacements: SpanReplacement[] = []
    const meta = scanModuleMetadata(script.code, nodeRuntime)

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
        if (localTarget && !deps.includes(localTarget)) {
          deps.push(localTarget)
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
