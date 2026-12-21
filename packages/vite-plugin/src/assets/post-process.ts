import crypto from 'node:crypto'
import path from 'node:path'
import { extractOxcModuleMetadata, findCompileOnlyMacroImports } from '@vue-static-template/core'
import { minify, parseSync, type Alias } from 'vite'
import { normalizeFsPath } from '../path-utils.js'
import type { AssetHashStrategy, CachedPageCompilation } from '../types.js'
import { viteCompilerRuntime } from './helpers/site-session.js'
import { registerExternalModuleVendorChunk } from './helpers/static-assets.js'

const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|svg|webp|avif|ico)$/i
const FONT_EXT_RE = /\.(?:woff2?|ttf|otf)$/i
const CSS_EXT_RE = /\.css$/i
const ROLLDOWN_VIRTUAL_COMMENT_RE = /^[ \t]*\/\/[^\n]*(?:\\0|\0)vue-static:[^\n]*\n/gm

export function applyContentHash(fileName: string, content: string | Uint8Array): string {
  const hash = crypto.createHash('sha256').update(content).digest('hex').slice(0, 8)
  const ext = path.posix.extname(fileName)
  const stem = ext ? fileName.slice(0, -ext.length) : fileName
  return `${stem}-${hash}${ext}`
}

export function stripRolldownVirtualComments(code: string): string {
  return code.replace(ROLLDOWN_VIRTUAL_COMMENT_RE, '')
}

export async function minifyVendorChunk(fileName: string, code: string): Promise<string> {
  const res = await minify(fileName, code)
  return res.code
}

function allocateBatchScriptName(batchSlug: string, allocatedNames: Set<string>): string {
  const base = `assets/js/pages/${batchSlug}.js`
  if (!allocatedNames.has(base)) {
    allocatedNames.add(base)
    return base
  }
  let suffix = 2
  let candidate = `assets/js/pages/${batchSlug}-${suffix}.js`
  while (allocatedNames.has(candidate)) {
    candidate = `assets/js/pages/${batchSlug}-${++suffix}.js`
  }
  allocatedNames.add(candidate)
  return candidate
}

export function deduplicateBatchEntryScripts(
  compiledList: CachedPageCompilation[],
): Map<string, string> {
  const sharedScriptByPage = new Map<string, string>()
  const batches = new Map<string, CachedPageCompilation[]>()

  for (const item of compiledList) {
    if (!item.route.batchSlug) continue
    const key = `${normalizeFsPath(item.route.entryFile)}::${item.route.batchSlug}`
    const list = batches.get(key)
    if (list) list.push(item)
    else batches.set(key, [item])
  }

  const allocatedNames = new Set<string>()
  const multiItemBatches: Array<{
    batchSlug: string
    sharedBuckets: Array<Array<{ item: CachedPageCompilation; origName: string; origCode: string }>>
  }> = []

  for (const item of compiledList) {
    const key = item.route.batchSlug
      ? `${normalizeFsPath(item.route.entryFile)}::${item.route.batchSlug}`
      : null
    const group = key ? batches.get(key) : undefined
    if (!group || group.length <= 1) {
      for (const script of item.result.scripts) {
        if (script.code.trim().length > 0) allocatedNames.add(script.fileName)
      }
    }
  }

  for (const group of batches.values()) {
    if (group.length <= 1) continue
    const batchSlug = group[0]?.route.batchSlug
    if (!batchSlug) continue

    const canonicalTarget = `assets/js/pages/${batchSlug}.js`
    const buckets = new Map<
      string,
      Array<{ item: CachedPageCompilation; origName: string; origCode: string }>
    >()

    for (const item of group) {
      const origName = `assets/js/pages/${item.route.pagePrefix}.js`
      let hasEntry = false
      for (const script of item.result.scripts) {
        if (script.code.trim().length === 0) continue
        if (script.fileName === origName) {
          hasEntry = true
          const keyCode = rebaseRelativeJsImports(script.code, origName, canonicalTarget)
          const list = buckets.get(keyCode)
          const member = { item, origName, origCode: script.code }
          if (list) list.push(member)
          else buckets.set(keyCode, [member])
        } else {
          allocatedNames.add(script.fileName)
        }
      }
      if (!hasEntry) {
        for (const script of item.result.scripts) {
          if (script.code.trim().length > 0) allocatedNames.add(script.fileName)
        }
      }
    }

    const sharedBuckets: Array<
      Array<{ item: CachedPageCompilation; origName: string; origCode: string }>
    > = []
    for (const members of buckets.values()) {
      if (members.length >= 2) {
        sharedBuckets.push(members)
      } else {
        for (const m of members) allocatedNames.add(m.origName)
      }
    }
    sharedBuckets.sort((a, b) => b.length - a.length)
    if (sharedBuckets.length > 0) {
      multiItemBatches.push({ batchSlug, sharedBuckets })
    }
  }

  for (const { batchSlug, sharedBuckets } of multiItemBatches) {
    for (const members of sharedBuckets) {
      const sharedFileName = allocateBatchScriptName(batchSlug, allocatedNames)
      for (const { item, origName, origCode } of members) {
        const rebasedCode = rebaseRelativeJsImports(origCode, origName, sharedFileName)
        item.result.scripts = item.result.scripts.map((script) =>
          script.fileName === origName
            ? {
                fileName: sharedFileName,
                code: rebasedCode,
                ...(script.sourceFile ? { sourceFile: script.sourceFile } : {}),
              }
            : script,
        )
        sharedScriptByPage.set(item.route.htmlFileName, sharedFileName)
      }
    }
  }

  return sharedScriptByPage
}

export function resolveLayoutAssetFileName(
  assetInfo: { names?: string[]; name?: string },
  hashStrategy: AssetHashStrategy = 'external',
  cssCodeSplit = true,
): string {
  const firstName = assetInfo.names?.[0] ?? assetInfo.name ?? ''
  const suffix = hashStrategy === 'none' ? '[name][extname]' : '[name]-[hash][extname]'
  if (IMAGE_EXT_RE.test(firstName)) return `assets/images/${suffix}`
  if (FONT_EXT_RE.test(firstName)) return `assets/fonts/${suffix}`
  if (CSS_EXT_RE.test(firstName)) {
    const posixBase = path.posix.basename(normalizeFsPath(firstName)).toLowerCase()
    if (!cssCodeSplit && posixBase === 'style.css') {
      return hashStrategy === 'none' ? 'assets/css/global.css' : 'assets/css/global-[hash][extname]'
    }
    return `assets/css/${suffix}`
  }
  return `assets/${suffix}`
}

function formatModuleSpecifier(specifier: string, originalRaw: string): string {
  if (originalRaw.startsWith("'") && !specifier.includes("'") && !specifier.includes('\\')) {
    return `'${specifier}'`
  }
  return JSON.stringify(specifier)
}

export function rewriteStaticModuleSources(
  code: string,
  transform: (specifier: string) => string | null,
): string {
  const { sources } = viteCompilerRuntime.scanModuleMetadata!(code)
  if (sources.length === 0) return code

  let out = ''
  let cursor = 0
  let changed = false
  for (const item of sources) {
    const replacement = transform(item.value)
    if (replacement === null || replacement === item.value) continue
    const raw = code.slice(item.start, item.end)
    out += code.slice(cursor, item.start) + formatModuleSpecifier(replacement, raw)
    cursor = item.end
    changed = true
  }
  return changed ? out + code.slice(cursor) : code
}

export function rebaseRelativeJsImports(
  code: string,
  fromFileName: string,
  toFileName: string,
): string {
  const fromDir = path.posix.dirname(fromFileName)
  const toDir = path.posix.dirname(toFileName)
  if (fromDir === toDir) return code

  return rewriteStaticModuleSources(code, (specifier) => {
    if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null
    const targetPosix = path.posix.normalize(path.posix.join(fromDir, specifier))
    const rebased = path.posix.relative(toDir, targetPosix)
    return rebased.startsWith('.') ? rebased : `./${rebased}`
  })
}

export function collectTransitiveJsPreloads(
  entryFiles: string[],
  scriptCodeByFile: ReadonlyMap<string, string>,
  vendorFiles: ReadonlySet<string> = new Set(),
  chunkImportsByFile?: ReadonlyMap<string, readonly string[]>,
): string[] {
  const entrySet = new Set(entryFiles)
  const visited = new Set<string>(entryFiles)
  const preloads: string[] = []
  const queue = [...entryFiles]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue

    const directImports = chunkImportsByFile?.get(current)
    if (directImports) {
      for (const dep of directImports) {
        if ((scriptCodeByFile.has(dep) || vendorFiles.has(dep)) && !visited.has(dep)) {
          visited.add(dep)
          if (!entrySet.has(dep)) preloads.push(dep)
          queue.push(dep)
        }
      }
      continue
    }

    const code = scriptCodeByFile.get(current)
    if (!code) continue

    const currentDir = path.posix.dirname(current)
    for (const imp of viteCompilerRuntime.scanModuleMetadata!(code).imports) {
      if (imp.isTypeOnly) continue
      const specifier = imp.source
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue
      const resolved = path.posix.normalize(path.posix.join(currentDir, specifier))
      if ((scriptCodeByFile.has(resolved) || vendorFiles.has(resolved)) && !visited.has(resolved)) {
        visited.add(resolved)
        if (!entrySet.has(resolved)) preloads.push(resolved)
        queue.push(resolved)
      }
    }
  }

  return preloads
}

export function collectDeduplicatedLocalModules(
  compiledList: readonly CachedPageCompilation[],
  options?: {
    rootDir?: string
    aliases?: readonly Alias[]
    knownVendorByPath?: Map<string, string>
  },
): {
  rawScripts: Map<string, string>
  localModuleByFile: Map<string, string>
  localModuleNameByPath: Map<string, string>
} {
  const rawScripts = new Map<string, string>()
  const localModuleByFile = new Map<string, string>()
  const localModuleNameByPath = new Map<string, string>()
  const sourceToLogicalFile = new Map<string, string>()
  const usedVendorNames = new Map<string, string>()

  const allocate = (preferred: string, rawSourcePath: string, isExternalHint?: boolean): string => {
    const sourceKey = normalizeFsPath(rawSourcePath)
    const existing = sourceToLogicalFile.get(sourceKey)
    if (existing) return existing
    let candidate = preferred
    let suffix = 2
    while (
      localModuleByFile.has(candidate) &&
      normalizeFsPath(localModuleByFile.get(candidate)!) !== sourceKey
    ) {
      candidate = preferred.replace(/\.js$/, `-${suffix++}.js`)
    }
    sourceToLogicalFile.set(sourceKey, candidate)
    localModuleByFile.set(candidate, rawSourcePath)
    const routedToVendor = registerExternalModuleVendorChunk({
      rawSourcePath,
      preferredLogicalFile: preferred,
      sourceKey,
      rootDir: options?.rootDir,
      aliases: options?.aliases,
      isExternalHint,
      knownVendorByPath: options?.knownVendorByPath,
      usedVendorNames,
    })
    if (!routedToVendor) {
      localModuleNameByPath.set(sourceKey, candidate.replace(/\.js$/, ''))
    }
    return candidate
  }

  for (const compiled of compiledList) {
    const pageRemaps = new Map<string, string>()
    for (const mod of compiled.result.localModules ?? []) {
      const assigned = allocate(mod.fileName, mod.sourcePath, mod.isExternalPackage)
      if (assigned !== mod.fileName) pageRemaps.set(mod.fileName, assigned)
    }
    for (const script of compiled.result.scripts) {
      if (script.code.trim().length === 0) continue
      const code =
        pageRemaps.size > 0
          ? rewriteStaticModuleSources(script.code, (spec) => {
              if (!spec.startsWith('./') && !spec.startsWith('../')) return null
              const dir = path.posix.dirname(script.fileName)
              const remapped = pageRemaps.get(path.posix.normalize(path.posix.join(dir, spec)))
              if (!remapped) return null
              const rel = path.posix.relative(dir, remapped)
              return rel.startsWith('.') ? rel : `./${rel}`
            })
          : script.code
      rawScripts.set(script.fileName, code)
    }
  }

  return { rawScripts, localModuleByFile, localModuleNameByPath }
}

export function registerChunkLogicalMappings(params: {
  chunkFileName: string
  facadeModuleId?: string | null
  moduleIds?: readonly string[]
  virtualPrefix: string
  localModuleByFile: ReadonlyMap<string, string>
  actualScriptByLogical: Map<string, string>
}): void {
  const { chunkFileName, facadeModuleId, moduleIds, virtualPrefix, localModuleByFile } = params
  const { actualScriptByLogical } = params
  if (facadeModuleId?.startsWith(virtualPrefix)) {
    actualScriptByLogical.set(facadeModuleId.slice(virtualPrefix.length), chunkFileName)
  }
  if (!moduleIds || moduleIds.length === 0) return

  let localBySource: Map<string, string> | null = null
  for (const modId of moduleIds) {
    if (modId.startsWith(virtualPrefix)) {
      const logical = modId.slice(virtualPrefix.length)
      if (!actualScriptByLogical.has(logical)) actualScriptByLogical.set(logical, chunkFileName)
      continue
    }
    if (!localBySource) {
      localBySource = new Map()
      for (const [logical, absSrc] of localModuleByFile) {
        localBySource.set(normalizeFsPath(path.resolve(absSrc)), logical)
      }
    }
    const cleanMod = normalizeFsPath(path.resolve(modId.split('?')[0] ?? modId))
    const logicalLocal = localBySource.get(cleanMod)
    if (logicalLocal && !actualScriptByLogical.has(logicalLocal)) {
      actualScriptByLogical.set(logicalLocal, chunkFileName)
    }
  }
}

/** Reject runtime imports of `.vue`-only compile-time macros in external `.ts`/`.js` browser modules. */
export function assertNoExternalCompileOnlyMacroImports(
  code: string,
  id: string,
  root?: string,
): void {
  const cleanId = id.split('?')[0] ?? id
  const ext = path.extname(cleanId).toLowerCase()
  const lang = ext === '.tsx' ? 'tsx' : ext === '.jsx' ? 'jsx' : ext.includes('ts') ? 'ts' : 'js'
  const res = parseSync(cleanId || 'module.ts', code, {
    lang,
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) return

  const forbidden = findCompileOnlyMacroImports(extractOxcModuleMetadata(code, res.module).imports)
  if (forbidden.length === 0) return

  const displayPath = root
    ? normalizeFsPath(path.relative(root, cleanId))
    : normalizeFsPath(cleanId)
  const names = forbidden.map((n) => `\`${n}\``).join(', ')
  throw new Error(
    `[vite-plugin-vue-static] Compile-time macro ${names} cannot be imported in non-.vue module "${displayPath}". ` +
      `\`useId\`, \`useTemplateRef\`, and \`definePageMeta\` only work inside .vue <script setup> blocks; pass resolved IDs or element refs into external composables instead.`,
  )
}
