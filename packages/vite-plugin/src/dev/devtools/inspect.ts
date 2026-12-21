import fs from 'node:fs'
import path from 'node:path'
import {
  compilePage,
  type CompiledAsset,
  type CompilePageResult,
  type ReactivityMode,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { viteCompilerRuntime } from '../runtime.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import { analyzeReactivityReasons } from './reasons.js'
import type {
  ComponentInspection,
  PageInspection,
  ReactivityTier,
  SiteInspection,
} from './types.js'

const REACTIVITY_IMPORT_RE =
  /@vue-static-template\/core\/reactivity|\/vendor\/[^'"]*reactivity(?:-[^/'"]+)?\.js/
const PREVIEW_LIMIT = 200 * 1024

const bytesOf = (text: string): number => Buffer.byteLength(text, 'utf-8')

function rel(root: string, abs: string): string {
  const r = path.relative(root, abs)
  return r && !r.startsWith('..') && !path.isAbsolute(r) ? normalizeFsPath(r) : normalizeFsPath(abs)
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

export function inspectPage(root: string, compiled: CachedPageCompilation): PageInspection {
  const { route, result } = compiled
  const scripts = result.scripts.filter((s) => s.code.trim().length > 0)
  const jsBytes = scripts.reduce((sum, s) => sum + bytesOf(s.code), 0)
  const usesReactivityRuntime =
    result.npmImports.some((p) => p.includes('core/reactivity')) ||
    scripts.some((s) => REACTIVITY_IMPORT_RE.test(s.code))
  const usedFiles = [route.entryFile, ...route.layouts, ...result.usedFiles].filter((f) =>
    f.endsWith('.vue'),
  )
  return {
    routePath: route.routePath,
    htmlFileName: route.htmlFileName,
    entryFile: rel(root, route.entryFile),
    htmlBytes: bytesOf(result.html),
    cssBytes: result.styles.reduce((sum, s) => sum + bytesOf(s.code), 0),
    jsBytes,
    isStatic: jsBytes === 0,
    usesReactivityRuntime,
    usedFiles: [...new Set(usedFiles.map((f) => rel(root, f)))],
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

function ownScript(result: CompilePageResult, file: string, pagePrefix: string): string {
  const entry = `assets/js/pages/${pagePrefix}.js`
  const own =
    result.scripts.find((s) => s.fileName === entry) ??
    result.scripts.find(
      (s) => s.sourceFile && normalizeFsPath(s.sourceFile) === normalizeFsPath(file),
    )
  return own?.code ?? ''
}

export async function inspectComponent(params: {
  root: string
  pagesRoot: string
  file: string
  compile: StandaloneCompiler
  pageScripts: readonly CompiledAsset[]
}): Promise<ComponentInspection> {
  const { root, pagesRoot, file, compile, pageScripts } = params
  const source = fs.readFileSync(file, 'utf-8')
  const inPages = normalizeFsPath(file).startsWith(`${normalizeFsPath(pagesRoot)}/`)
  const kind = inPages ? (path.basename(file) === 'layout.vue' ? 'layout' : 'page') : 'component'
  const relFile = rel(root, file)
  const base = { file: relFile, kind, source: clip(source) } as const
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
    const fromPages = pageScripts.find(
      (s) => s.sourceFile && normalizeFsPath(s.sourceFile) === normalizeFsPath(file),
    )
    if (fromPages) js = fromPages.code
  }
  const analysis = analyzeReactivityReasons(source, file)
  const tier = js === null ? 'unknown' : classifyTier(js, analysis.mode)
  return {
    ...base,
    tier,
    reasons: tier === 'runtime' ? analysis.reasons : [],
    erasedBindings: tier === 'erased' ? analysis.erasedBindings : [],
    html: clip(html),
    js: clip(js ?? ''),
    css: clip(css),
    htmlBytes: bytesOf(html),
    jsBytes: bytesOf(js ?? ''),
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
}): Promise<SiteInspection> {
  const { root, base, pagesRoot, compiledPages, vueFiles, resolver } = params
  const compile = createStandaloneCompiler(resolver)
  const pageScripts = compiledPages.flatMap((c) => c.result.scripts)
  const pages = compiledPages
    .map((c) => inspectPage(root, c))
    .sort((a, b) => a.routePath.localeCompare(b.routePath))
  const components: ComponentInspection[] = []
  for (const file of vueFiles) {
    components.push(await inspectComponent({ root, pagesRoot, file, compile, pageScripts }))
  }
  components.sort((a, b) => a.file.localeCompare(b.file))
  const count = (tier: ComponentInspection['tier']): number =>
    components.filter((c) => c.tier === tier).length
  return {
    version: 1,
    base,
    summary: {
      pages: pages.length,
      staticPages: pages.filter((p) => p.isStatic).length,
      runtimePages: pages.filter((p) => p.usesReactivityRuntime).length,
      components: components.length,
      staticComponents: count('static'),
      erasedComponents: count('erased'),
      runtimeComponents: count('runtime'),
    },
    pages,
    components,
  }
}
