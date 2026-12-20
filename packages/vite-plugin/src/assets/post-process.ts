import crypto from 'node:crypto'
import path from 'node:path'
import { minify, parseSync } from 'vite'
import type { AssetHashStrategy, CachedPageCompilation } from '../types.js'
export { processCssWithPostcss } from './helpers/css-urls.js'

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

export function deduplicateBatchEntryScripts(
  compiledList: CachedPageCompilation[],
): Map<string, string> {
  const sharedScriptByPage = new Map<string, string>()
  const batches = new Map<string, CachedPageCompilation[]>()

  for (const item of compiledList) {
    if (!item.route.batchSlug) continue
    const key = `${item.route.entryFile}::${item.route.batchSlug}`
    const list = batches.get(key)
    if (list) list.push(item)
    else batches.set(key, [item])
  }

  for (const group of batches.values()) {
    if (group.length <= 1) continue
    const batchSlug = group[0]?.route.batchSlug
    if (!batchSlug) continue

    const baseSharedName = `assets/js/pages/${batchSlug}.js`
    const buckets = new Map<string, Array<{ item: CachedPageCompilation; origName: string }>>()

    for (const item of group) {
      const origName = `assets/js/pages/${item.route.pagePrefix}.js`
      const entryScript = item.result.scripts.find(
        (s) => s.fileName === origName && s.code.trim().length > 0,
      )
      if (!entryScript) continue
      const normalized = rebaseRelativeJsImports(entryScript.code, origName, baseSharedName)
      const list = buckets.get(normalized)
      if (list) list.push({ item, origName })
      else buckets.set(normalized, [{ item, origName }])
    }

    const sharedBuckets = Array.from(buckets.entries())
      .filter(([, members]) => members.length >= 2)
      .sort((a, b) => b[1].length - a[1].length)

    sharedBuckets.forEach(([normalizedCode, members], idx) => {
      const sharedFileName =
        idx === 0 ? baseSharedName : `assets/js/pages/${batchSlug}-${idx + 1}.js`
      for (const { item, origName } of members) {
        item.result.scripts = item.result.scripts.map((script) =>
          script.fileName === origName
            ? { fileName: sharedFileName, code: normalizedCode }
            : script,
        )
        sharedScriptByPage.set(item.route.htmlFileName, sharedFileName)
      }
    })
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
  if (IMAGE_EXT_RE.test(firstName)) {
    return `assets/images/${suffix}`
  }
  if (FONT_EXT_RE.test(firstName)) {
    return `assets/fonts/${suffix}`
  }
  if (CSS_EXT_RE.test(firstName)) {
    const posixBase = path.posix.basename(firstName.replace(/\\/g, '/')).toLowerCase()
    if (!cssCodeSplit && posixBase === 'style.css') {
      return hashStrategy === 'none' ? 'assets/css/global.css' : 'assets/css/global-[hash][extname]'
    }
    return `assets/css/${suffix}`
  }
  return `assets/${suffix}`
}

export interface StaticModuleSource {
  specifier: string
  start: number
  end: number
}

function formatModuleSpecifier(specifier: string, originalRaw: string): string {
  if (originalRaw.startsWith("'") && !specifier.includes("'") && !specifier.includes('\\')) {
    return `'${specifier}'`
  }
  return JSON.stringify(specifier)
}

export function collectStaticModuleSources(code: string): StaticModuleSource[] {
  const res = parseSync('module.ts', code, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    return []
  }
  const sources: StaticModuleSource[] = []
  const seenStarts = new Set<number>()
  for (const imp of res.module.staticImports) {
    const req = imp.moduleRequest
    if (!seenStarts.has(req.start)) {
      seenStarts.add(req.start)
      sources.push({ specifier: req.value, start: req.start, end: req.end })
    }
  }
  for (const exp of res.module.staticExports) {
    for (const entry of exp.entries) {
      const req = entry.moduleRequest
      if (req && !seenStarts.has(req.start)) {
        seenStarts.add(req.start)
        sources.push({ specifier: req.value, start: req.start, end: req.end })
      }
    }
  }
  if (sources.length > 1) {
    sources.sort((a, b) => a.start - b.start)
  }
  return sources
}

export function rewriteStaticModuleSources(
  code: string,
  transform: (specifier: string) => string | null,
): string {
  const sources = collectStaticModuleSources(code)
  if (sources.length === 0) {
    return code
  }
  let out = ''
  let cursor = 0
  let changed = false
  for (const item of sources) {
    const replacement = transform(item.specifier)
    if (replacement === null || replacement === item.specifier) {
      continue
    }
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
  if (fromDir === toDir) {
    return code
  }

  return rewriteStaticModuleSources(code, (specifier) => {
    if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
      return null
    }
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
          if (!entrySet.has(dep)) {
            preloads.push(dep)
          }
          queue.push(dep)
        }
      }
      continue
    }

    const code = scriptCodeByFile.get(current)
    if (!code) continue

    const currentDir = path.posix.dirname(current)
    for (const { specifier } of collectStaticModuleSources(code)) {
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue
      const resolved = path.posix.normalize(path.posix.join(currentDir, specifier))
      const isKnownScript = scriptCodeByFile.has(resolved)
      const isKnownVendor = vendorFiles.has(resolved)
      if ((isKnownScript || isKnownVendor) && !visited.has(resolved)) {
        visited.add(resolved)
        if (!entrySet.has(resolved)) {
          preloads.push(resolved)
        }
        queue.push(resolved)
      }
    }
  }

  return preloads
}

export function collectDeduplicatedLocalModules(compiledList: readonly CachedPageCompilation[]): {
  rawScripts: Map<string, string>
  localModuleByFile: Map<string, string>
  localModuleNameByPath: Map<string, string>
} {
  const rawScripts = new Map<string, string>()
  const localModuleByFile = new Map<string, string>()
  const localModuleNameByPath = new Map<string, string>()
  const sourceToLogicalFile = new Map<string, string>()

  const allocate = (preferred: string, sourcePath: string): string => {
    const existing = sourceToLogicalFile.get(sourcePath)
    if (existing) return existing
    let candidate = preferred
    let suffix = 2
    while (localModuleByFile.has(candidate) && localModuleByFile.get(candidate) !== sourcePath) {
      candidate = preferred.replace(/\.js$/, `-${suffix++}.js`)
    }
    sourceToLogicalFile.set(sourcePath, candidate)
    localModuleByFile.set(candidate, sourcePath)
    localModuleNameByPath.set(sourcePath, candidate.replace(/\.js$/, ''))
    return candidate
  }

  for (const compiled of compiledList) {
    const pageRemaps = new Map<string, string>()
    for (const mod of compiled.result.localModules ?? []) {
      const assigned = allocate(mod.fileName, mod.sourcePath)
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

const COMPILE_ONLY_MACROS = new Set(['useId', 'useTemplateRef', 'definePageMeta'])
const FRAMEWORK_MACRO_SOURCES = new Set([
  'vite-plugin-vue-static',
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/core',
  '@vue-static-template/core/reactivity',
  '@vue-static-template/node',
  '@vue-static-template/node/reactivity',
])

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

  const forbidden = new Set<string>()
  for (const imp of res.module.staticImports) {
    if (!FRAMEWORK_MACRO_SOURCES.has(imp.moduleRequest.value)) continue
    for (const entry of imp.entries) {
      if (entry.isType || entry.importName.kind !== 'Name') continue
      const importedName = entry.importName.name ?? entry.localName.value
      if (COMPILE_ONLY_MACROS.has(importedName)) {
        forbidden.add(importedName)
      }
    }
  }
  if (forbidden.size === 0) return

  const displayPath = root
    ? path.relative(root, cleanId).split(path.sep).join('/')
    : cleanId.replace(/\\/g, '/')
  const names = Array.from(forbidden)
    .map((n) => `\`${n}\``)
    .join(', ')
  throw new Error(
    `[vite-plugin-vue-static] Compile-time macro ${names} cannot be imported in non-.vue module "${displayPath}". ` +
      `\`useId\`, \`useTemplateRef\`, and \`definePageMeta\` only work inside .vue <script setup> blocks; pass resolved IDs or element refs into external composables instead.`,
  )
}
