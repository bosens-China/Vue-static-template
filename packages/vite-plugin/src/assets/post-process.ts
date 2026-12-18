import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import path from 'node:path'
import { formatCode, nodeRuntime, type FormatOption } from '@vue-static-template/core'
import { minify, preprocessCSS } from 'vite'
import type { ResolvedConfig } from 'vite'
import type { AssetHashStrategy, CachedPageCompilation } from '../types.js'

const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|svg|webp|avif|ico)$/i
const FONT_EXT_RE = /\.(?:woff2?|ttf|otf)$/i
const CSS_EXT_RE = /\.css$/i
const ROLLDOWN_VIRTUAL_COMMENT_RE = /^[ \t]*\/\/[^\n]*(?:\\0|\0)vue-static:[^\n]*\n/gm
const ES_TARGET_RE = /^es(6|\d{4})$/
const VERSION_DIGIT_RE = /\d/
const textDecoder = new TextDecoder()

interface LightningCssTransformOptions {
  filename: string
  code: Uint8Array
  minify: boolean
  targets?: Record<string, number>
  [key: string]: unknown
}

interface LightningCssModule {
  transform(options: LightningCssTransformOptions): { code: Uint8Array }
}

const LIGHTNING_BROWSER_MAP: Record<string, string | false> = {
  and_chr: 'chrome',
  and_ff: 'firefox',
  android: 'android',
  chrome: 'chrome',
  edge: 'edge',
  firefox: 'firefox',
  ie: 'ie',
  ios: 'ios_saf',
  ios_saf: 'ios_saf',
  node: false,
  opera: 'opera',
  rhino: false,
  safari: 'safari',
}

const ES_TARGET_BROWSERS: Record<number, readonly string[]> = {
  2015: ['chrome49', 'edge13', 'safari10', 'ios10', 'firefox44', 'opera36'],
  2016: ['chrome50', 'edge13', 'safari10', 'ios10', 'firefox43', 'opera37'],
  2017: ['chrome58', 'edge15', 'safari11', 'ios11', 'firefox52', 'opera45'],
  2018: ['chrome63', 'edge79', 'safari12', 'ios12', 'firefox58', 'opera50'],
  2019: ['chrome73', 'edge79', 'safari12.1', 'ios12.1', 'firefox64', 'opera60'],
  2020: ['chrome80', 'edge80', 'safari14.1', 'ios14.5', 'firefox80', 'opera67'],
  2021: ['chrome85', 'edge85', 'safari14.1', 'ios14.5', 'firefox80', 'opera71'],
  2022: ['chrome94', 'edge94', 'safari16.4', 'ios16.4', 'firefox93', 'opera80'],
  2023: ['chrome110', 'edge110', 'safari16.4', 'ios16.4', 'firefox146', 'opera96'],
  2024: ['chrome119', 'edge119', 'safari17.4', 'ios17.4', 'firefox145', 'opera105'],
  2025: ['chrome136', 'edge136', 'safari26.0', 'ios26.0', 'firefox138', 'opera121'],
}

let cachedLightningCss: LightningCssModule | null = null

function loadViteLightningCss(): LightningCssModule {
  if (!cachedLightningCss) {
    const viteRequire = createRequire(import.meta.resolve('vite'))
    cachedLightningCss = viteRequire('lightningcss') as LightningCssModule
  }
  return cachedLightningCss
}

function convertCssTargets(
  cssTarget: ResolvedConfig['build']['cssTarget'],
): Record<string, number> | undefined {
  if (!cssTarget) return undefined
  const rawList = Array.isArray(cssTarget) ? cssTarget : [cssTarget]
  const expanded = rawList.flatMap((entry) => {
    const match = ES_TARGET_RE.exec(entry)
    if (!match) return [entry]
    const year = match[1] === '6' ? 2015 : Number(match[1])
    return ES_TARGET_BROWSERS[year] ?? []
  })

  const targets: Record<string, number> = {}
  for (const entry of expanded) {
    if (entry === 'esnext') continue
    const idx = entry.search(VERSION_DIGIT_RE)
    if (idx < 0) continue
    const browser = LIGHTNING_BROWSER_MAP[entry.slice(0, idx)]
    if (!browser) continue
    const [majorRaw, minorRaw = '0'] = entry.slice(idx).split('.')
    const major = Number.parseInt(majorRaw ?? '', 10)
    const minor = Number.parseInt(minorRaw, 10)
    if (Number.isNaN(major) || Number.isNaN(minor)) continue
    const version = (major << 16) | (minor << 8)
    const prev = targets[browser]
    if (prev === undefined || version < prev) {
      targets[browser] = version
    }
  }
  return Object.keys(targets).length > 0 ? targets : undefined
}

function minifyCssWithLightning(
  code: string,
  filename: string,
  resolvedConfig: ResolvedConfig,
): string {
  const lightningCss = loadViteLightningCss()
  const userLightningOpts: Record<string, unknown> =
    typeof resolvedConfig.css.lightningcss === 'object' && resolvedConfig.css.lightningcss !== null
      ? { ...(resolvedConfig.css.lightningcss as Record<string, unknown>) }
      : {}
  const targets = convertCssTargets(resolvedConfig.build.cssTarget)
  const result = lightningCss.transform({
    ...userLightningOpts,
    ...(targets ? { targets } : {}),
    filename,
    code: Buffer.from(code),
    minify: true,
    cssModules: undefined,
    visitor: undefined,
    customAtRules: undefined,
  })
  const minified = textDecoder.decode(result.code)
  return minified.length > 0 ? `${minified}\n` : ''
}

export async function processCssWithPostcss(
  code: string,
  fileName: string,
  resolvedConfig: ResolvedConfig,
  format: FormatOption,
  sourceFile?: string,
): Promise<string> {
  if (code.trim().length === 0) return ''
  const absFile = sourceFile
    ? `${path.resolve(sourceFile)}.css`
    : path.resolve(resolvedConfig.root, fileName)
  const processed = await preprocessCSS(code, absFile, resolvedConfig)
  if (resolvedConfig.command === 'build' && resolvedConfig.build.cssMinify !== false) {
    return minifyCssWithLightning(processed.code, absFile, resolvedConfig)
  }
  return formatCode(processed.code, 'css', format)
}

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
  const { program, error } = nodeRuntime.parseScriptAst(code)
  if (error) {
    return []
  }
  const sources: StaticModuleSource[] = []
  for (const stmt of program.body) {
    if (
      (stmt.type === 'ImportDeclaration' ||
        stmt.type === 'ExportNamedDeclaration' ||
        stmt.type === 'ExportAllDeclaration') &&
      stmt.source &&
      typeof stmt.source.value === 'string'
    ) {
      sources.push({
        specifier: stmt.source.value,
        start: stmt.source.start,
        end: stmt.source.end,
      })
    }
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
): string[] {
  const entrySet = new Set(entryFiles)
  const visited = new Set<string>(entryFiles)
  const preloads: string[] = []
  const queue = [...entryFiles]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue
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
