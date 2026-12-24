import fs from 'node:fs'
import path from 'node:path'
import {
  compilePage,
  extractOxcModuleMetadata,
  type CompiledAsset,
  type CompilePageResult,
  type ReactivityMode,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { parseSync } from 'vite'
import { viteCompilerRuntime } from '../runtime.js'
import { hasCompiledPageClientJs } from '../../assets/report/strict-static.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import { analyzeReactivityReasons } from './reasons.js'
import type {
  ComponentInspection,
  PageInspection,
  PageRuntimeAttribution,
  ReactivityTier,
  RuntimeAttributionStep,
  SiteInspection,
} from './types.js'

const REACTIVITY_IMPORT_RE =
  /@vue-static-template\/core\/reactivity|\/vendor\/[^'"]*reactivity(?:-[^/'"]+)?\.js/
const PREVIEW_LIMIT = 200 * 1024

const bytesOf = (text: string): number => Buffer.byteLength(text, 'utf-8')
const pageUsesRuntime = (result: CompilePageResult, scripts: readonly CompiledAsset[]): boolean =>
  result.npmImports.some((p) => p.includes('core/reactivity')) ||
  scripts.some((s) => REACTIVITY_IMPORT_RE.test(s.code))

function rel(root: string, abs: string, includeCode = false): string {
  const r = path.relative(root, abs)
  if (r && !r.startsWith('..') && !path.isAbsolute(r)) return normalizeFsPath(r)
  const norm = normalizeFsPath(abs)
  if (!includeCode) {
    const nm = norm.lastIndexOf('/node_modules/')
    if (nm >= 0) return norm.slice(nm + 1)
  }
  return norm
}

function clip(text: string): string {
  return text.length > PREVIEW_LIMIT
    ? `${text.slice(0, PREVIEW_LIMIT)}\n/* … truncated (${text.length - PREVIEW_LIMIT} more chars) */`
    : text
}

/**
 * The emitted JS is authoritative for whether the shared runtime ships; the compiler's own report
 * decides `static` vs `erased` for runtime-free output (e.g. a page that only boots child inits).
 */
export function classifyTier(js: string, mode?: ReactivityMode | null): ReactivityTier {
  if (js.trim().length === 0) return 'static'
  if (REACTIVITY_IMPORT_RE.test(js)) return 'runtime'
  return mode === 'static' ? 'static' : 'erased'
}

function resolveRelativeScript(importer: string, specifier: string): string | null {
  const clean = specifier.split(/[?#]/)[0] ?? specifier
  if (!clean.startsWith('./') && !clean.startsWith('../')) return null
  return path.posix.normalize(path.posix.join(path.posix.dirname(importer), clean))
}

function readScriptImports(script: CompiledAsset): {
  specifiers: string[]
  dynamicSpecifiers: string[]
  pullsRuntime: boolean
} {
  if (!script.code.trim()) return { specifiers: [], dynamicSpecifiers: [], pullsRuntime: false }
  const parsed = parseSync(script.fileName, script.code, {
    sourceType: 'module',
    lang: 'js',
    preserveParens: false,
  })
  if (parsed.errors.length > 0) {
    return {
      specifiers: [],
      dynamicSpecifiers: [],
      pullsRuntime: REACTIVITY_IMPORT_RE.test(script.code),
    }
  }
  // Only read `parsed.module`; never touch `parsed.program`.
  const specifiers = parsed.module.staticImports.map((imp) => imp.moduleRequest.value)
  const staticSet = new Set(specifiers)
  const dynamicSpecifiers =
    parsed.module.dynamicImports.length > 0
      ? [
          ...new Set(
            extractOxcModuleMetadata(script.code, parsed.module)
              .sources.map((s) => s.value)
              .filter((v) => !staticSet.has(v)),
          ),
        ]
      : []
  return {
    specifiers,
    dynamicSpecifiers,
    pullsRuntime: specifiers.some((s) => REACTIVITY_IMPORT_RE.test(s)),
  }
}

function partitionPageJsScripts(
  root: string,
  pagePrefix: string,
  scripts: readonly CompiledAsset[],
  includeCode: boolean,
): { initialJsBytes: number; lazyJsBytes: number; lazyComponents: string[] } {
  if (scripts.length === 0) return { initialJsBytes: 0, lazyJsBytes: 0, lazyComponents: [] }
  const scriptByName = new Map(scripts.map((s) => [s.fileName, s]))
  const staticDeps = new Map<string, string[]>()
  const dynamicTargets = new Set<string>()
  for (const script of scripts) {
    const info = readScriptImports(script)
    const resolveKnown = (spec: string) => {
      const target = resolveRelativeScript(script.fileName, spec)
      return target && scriptByName.has(target) ? target : null
    }
    staticDeps.set(script.fileName, [
      ...new Set(info.specifiers.map(resolveKnown).filter(Boolean) as string[]),
    ])
    for (const spec of info.dynamicSpecifiers) {
      const target = resolveKnown(spec)
      if (target) dynamicTargets.add(target)
    }
  }
  const pageEntryName = `assets/js/pages/${pagePrefix}.js`
  const roots = scriptByName.has(pageEntryName)
    ? [pageEntryName]
    : scripts.filter((s) => !dynamicTargets.has(s.fileName)).map((s) => s.fileName)
  const eager = new Set<string>(roots)
  for (const cur of eager) {
    for (const dep of staticDeps.get(cur) ?? []) eager.add(dep)
  }
  let initialJsBytes = 0
  let lazyJsBytes = 0
  const lazySet = new Set<string>()
  for (const script of scripts) {
    const size = bytesOf(script.code)
    if (eager.has(script.fileName)) {
      initialJsBytes += size
      continue
    }
    lazyJsBytes += size
    lazySet.add(script.sourceFile ? rel(root, script.sourceFile, includeCode) : script.fileName)
  }
  return { initialJsBytes, lazyJsBytes, lazyComponents: [...lazySet].sort() }
}

function buildPageRuntimeAttributions(
  root: string,
  compiled: CachedPageCompilation,
  compByFile: ReadonlyMap<string, ComponentInspection>,
  includeCode: boolean,
): PageRuntimeAttribution[] {
  const { route, result } = compiled
  const scripts = result.scripts.filter((s) => s.code.trim().length > 0)
  if (!pageUsesRuntime(result, scripts)) return []

  const entryRel = rel(root, route.entryFile, includeCode)
  const layoutRelSet = new Set(route.layouts.map((f) => rel(root, f, includeCode)))
  const scriptByName = new Map(scripts.map((s) => [s.fileName, s]))
  const importsByName = new Map<string, { children: string[]; pullsRuntime: boolean }>()
  const importedByAny = new Set<string>()
  for (const script of scripts) {
    const info = readScriptImports(script)
    const children: string[] = []
    for (const spec of [...info.specifiers, ...info.dynamicSpecifiers]) {
      const target = resolveRelativeScript(script.fileName, spec)
      if (!target || !scriptByName.has(target) || children.includes(target)) continue
      children.push(target)
      importedByAny.add(target)
    }
    importsByName.set(script.fileName, { children, pullsRuntime: info.pullsRuntime })
  }

  const stepForScript = (script: CompiledAsset): RuntimeAttributionStep => {
    const file = script.sourceFile ? rel(root, script.sourceFile, includeCode) : script.fileName
    const comp = compByFile.get(file)
    const kind =
      comp?.kind ?? (file === entryRel ? 'page' : layoutRelSet.has(file) ? 'layout' : 'component')
    const tier = comp && comp.tier !== 'unknown' ? comp.tier : classifyTier(script.code)
    return { file, kind, tier }
  }

  const attributions: PageRuntimeAttribution[] = []
  const seen = new Set<string>()
  const pushAttr = (chain: RuntimeAttributionStep[], file: string): void => {
    const key = chain.map((s) => s.file).join('->')
    if (seen.has(key)) return
    seen.add(key)
    const reasons = includeCode ? (compByFile.get(file)?.reasons ?? []) : undefined
    attributions.push(reasons ? { chain, file, reasons } : { chain, file })
  }

  const walk = (
    scriptName: string,
    prefix: RuntimeAttributionStep[],
    visited: Set<string>,
  ): void => {
    if (visited.has(scriptName)) return
    const script = scriptByName.get(scriptName)
    if (!script) return
    const step = stepForScript(script)
    const chain = prefix[prefix.length - 1]?.file === step.file ? prefix : [...prefix, step]
    const info = importsByName.get(scriptName)
    if (info?.pullsRuntime || step.tier === 'runtime') pushAttr(chain, step.file)
    const nextVisited = new Set(visited).add(scriptName)
    for (const child of info?.children ?? []) walk(child, chain, nextVisited)
  }

  const pageEntryName = `assets/js/pages/${route.pagePrefix}.js`
  const pageStep: RuntimeAttributionStep = {
    file: entryRel,
    kind: 'page',
    tier: compByFile.get(entryRel)?.tier ?? 'static',
  }

  if (scriptByName.has(pageEntryName)) walk(pageEntryName, [pageStep], new Set())
  const rootScripts = scripts
    .filter((s) => s.fileName !== pageEntryName && !importedByAny.has(s.fileName))
    .sort((a, b) => a.fileName.localeCompare(b.fileName))
  for (const rootScript of rootScripts) walk(rootScript.fileName, [pageStep], new Set())

  if (attributions.length === 0) {
    const candidates = [route.entryFile, ...route.layouts, ...result.usedFiles]
      .filter((f) => f.endsWith('.vue'))
      .map((f) => rel(root, f, includeCode))
    for (const file of new Set(candidates)) {
      const comp = compByFile.get(file)
      if (comp?.tier !== 'runtime') continue
      const chain: RuntimeAttributionStep[] =
        file === entryRel ? [pageStep] : [pageStep, { file, kind: comp.kind, tier: comp.tier }]
      pushAttr(chain, file)
    }
  }

  return attributions
}

export function inspectPage(
  root: string,
  compiled: CachedPageCompilation,
  compByFile: ReadonlyMap<string, ComponentInspection> = new Map(),
  includeCode = false,
): PageInspection {
  const { route, result } = compiled
  const scripts = result.scripts.filter((s) => s.code.trim().length > 0)
  const { initialJsBytes, lazyJsBytes, lazyComponents } = partitionPageJsScripts(
    root,
    route.pagePrefix,
    scripts,
    includeCode,
  )
  const usedVue = includeCode
    ? [route.entryFile, ...route.layouts, ...result.usedFiles]
        .filter((f) => f.endsWith('.vue'))
        .map((f) => rel(root, f, true))
    : undefined
  return {
    routePath: route.routePath,
    htmlFileName: route.htmlFileName,
    entryFile: rel(root, route.entryFile, includeCode),
    htmlBytes: bytesOf(result.html),
    cssBytes: result.styles.reduce((sum, s) => sum + bytesOf(s.code), 0),
    jsBytes: initialJsBytes + lazyJsBytes,
    initialJsBytes,
    lazyJsBytes,
    lazyComponents,
    isStatic: !hasCompiledPageClientJs(result),
    usesReactivityRuntime: pageUsesRuntime(result, scripts),
    ...(usedVue ? { usedFiles: [...new Set(usedVue)] } : {}),
    runtimeAttributions: buildPageRuntimeAttributions(root, compiled, compByFile, includeCode),
  }
}

export type StandaloneCompiler = (file: string, pagePrefix: string) => Promise<CompilePageResult>

export function createStandaloneCompiler(resolver: StaticDataResolver): StandaloneCompiler {
  return (file, pagePrefix) =>
    compilePage({
      entryFile: file,
      resolver,
      format: false,
      layouts: [],
      pagePrefix,
      routePath: '/',
      rootPrefix: './',
      runtime: viteCompilerRuntime,
    })
}

const findScriptBySource = (scripts: readonly CompiledAsset[], file: string) => {
  const norm = normalizeFsPath(file)
  return scripts.find((s) => s.sourceFile && normalizeFsPath(s.sourceFile) === norm)
}

function ownScript(result: CompilePageResult, file: string, pagePrefix: string): string {
  const entry = `assets/js/pages/${pagePrefix}.js`
  return (
    result.scripts.find((s) => s.fileName === entry)?.code ??
    findScriptBySource(result.scripts, file)?.code ??
    ''
  )
}

export async function inspectComponent(params: {
  root: string
  pagesRoot: string
  file: string
  compile: StandaloneCompiler
  pageScripts: readonly CompiledAsset[]
  includeCode?: boolean
}): Promise<ComponentInspection> {
  const { root, pagesRoot, file, compile, pageScripts, includeCode = false } = params
  const source = fs.readFileSync(file, 'utf-8')
  const inPages = normalizeFsPath(file).startsWith(`${normalizeFsPath(pagesRoot)}/`)
  const kind = inPages ? (path.basename(file) === 'layout.vue' ? 'layout' : 'page') : 'component'
  const relFile = rel(root, file, includeCode)
  const pagePrefix = `__inspect__/${relFile.replace(/\.vue$/, '').replace(/[^A-Za-z0-9_/-]/g, '-')}`
  let html = ''
  let css = ''
  let js: string | null = null
  let compileError: string | undefined
  try {
    const result = await compile(file, pagePrefix)
    html = result.html
    css = result.styles.map((s) => s.code).join('\n')
    js = ownScript(result, file, pagePrefix)
  } catch (err) {
    compileError = err instanceof Error ? err.message : String(err)
    js = findScriptBySource(pageScripts, file)?.code ?? null
  }
  const analysis = analyzeReactivityReasons(source, file)
  const tier = js !== null ? classifyTier(js, analysis.mode) : (analysis.mode ?? 'unknown')
  const jsText = js ?? ''
  return {
    file: relFile,
    kind,
    tier,
    reasons: tier === 'runtime' ? analysis.reasons : [],
    erasedBindings: tier === 'erased' ? analysis.erasedBindings : [],
    ...(includeCode
      ? { source: clip(source), html: clip(html), js: clip(jsText), css: clip(css) }
      : {}),
    htmlBytes: bytesOf(html),
    jsBytes: bytesOf(jsText),
    cssBytes: bytesOf(css),
    ...(compileError !== undefined ? { compileError } : {}),
  }
}

export async function buildSiteInspection(params: {
  root: string
  base: string
  pagesRoot: string
  compiledPages: readonly CachedPageCompilation[]
  vueFiles: readonly string[]
  resolver: StaticDataResolver
  includeCode?: boolean
}): Promise<SiteInspection> {
  const { root, base, pagesRoot, compiledPages, vueFiles, resolver, includeCode = false } = params
  const compile = createStandaloneCompiler(resolver)
  const pageScripts = compiledPages.flatMap((c) => c.result.scripts)
  const components: ComponentInspection[] = []
  for (const file of vueFiles) {
    components.push(
      await inspectComponent({ root, pagesRoot, file, compile, pageScripts, includeCode }),
    )
  }
  components.sort((a, b) => a.file.localeCompare(b.file))
  const compByFile = new Map(components.map((c) => [c.file, c]))
  const pages = compiledPages
    .map((c) => inspectPage(root, c, compByFile, includeCode))
    .sort((a, b) => a.routePath.localeCompare(b.routePath))
  const count = (tier: ComponentInspection['tier']): number =>
    components.filter((c) => c.tier === tier).length
  return {
    version: 1,
    metricsKind: 'dev-estimate',
    base,
    summary: {
      pages: pages.length,
      staticPages: pages.filter((p) => p.isStatic).length,
      runtimePages: pages.filter((p) => p.usesReactivityRuntime).length,
      components: components.length,
      staticComponents: count('static'),
      erasedComponents: count('erased'),
      runtimeComponents: count('runtime'),
      unknownComponents: count('unknown'),
    },
    pages,
    components,
  }
}
