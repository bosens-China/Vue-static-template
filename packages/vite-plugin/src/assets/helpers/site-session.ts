import {
  createCompilePageCache,
  createComponentIdentityRegistry,
  nodeRuntime,
  type CompilePageCache,
  type CompilerRuntime,
  type ComponentIdentityRegistry,
  type JsExpressionParseResult,
  type ModuleMetadataResult,
  type ScannedStaticImport,
  type ScriptParseResult,
  type ScriptSyntaxError,
  type StaticDataResolver,
  type StaticModuleSource,
} from '@vue-static-template/core'
import { isRunnableDevEnvironment, parseSync, type ResolvedConfig, type ViteDevServer } from 'vite'
import { createSharedModuleRunner, type SharedModuleRunner } from '../../resolver.js'
import type { CachedPageCompilation, PageRoute, StaticFileEntry } from '../../types.js'
import type { PreparedBuildState } from '../build-bundle.js'
import { invalidateDevVendorModules, loadDevVendorModule } from '../vendor.js'
import { resolveDevComponentStyleVariants } from './component-styles.js'
import { resolveDevComponentScriptVariants } from './component-variants.js'
import { emitCompileWarnings } from './dev-css.js'
import type { EmittedStaticAsset } from './static-assets.js'

export interface SiteCompileSessionOptions {
  virtualPrefix: string
  devPrefix: string
  vendorPrefix: string
}

export interface RecordCompiledPageParams {
  compiled: CachedPageCompilation
  resolvedConfig: ResolvedConfig
  devServer?: ViteDevServer
}

export interface DevModuleGraphLike {
  moduleGraph: Pick<ViteDevServer['moduleGraph'], 'idToModuleMap' | 'invalidateModule'>
  environments?: ViteDevServer['environments']
}

/**
 * Shared compilation session state for `vite-plugin-vue-static`, unifying route/static
 * discovery caches, compiled page snapshots, cross-page component identity, vendor/local
 * module maps, and build/dev invalidation across both build and dev server lifecycles.
 */
export class SiteCompileSession {
  readonly virtualPrefix: string
  readonly devPrefix: string
  readonly vendorPrefix: string

  readonly cachedPages = new Map<string, CachedPageCompilation>()
  readonly moduleCache = new Map<string, Record<string, unknown>>()
  readonly knownVendorByPath = new Map<string, string>()
  readonly localModuleNameByPath = new Map<string, string>()
  readonly emittedWarnings = new Set<string>()
  readonly emittedStaticAssets = new Map<string, EmittedStaticAsset>()
  readonly devCssDeps = new Set<string>()
  readonly compileCache: CompilePageCache = createCompilePageCache()

  buildState: PreparedBuildState | null = null
  identityRegistry: ComponentIdentityRegistry | null = null

  private cachedRoutes: PageRoute[] | null = null
  private cachedStaticFiles: Map<string, StaticFileEntry> | null = null
  private cachedResolver: StaticDataResolver | null = null
  private cachedModuleRunner: SharedModuleRunner | null = null

  constructor(options: SiteCompileSessionOptions) {
    this.virtualPrefix = options.virtualPrefix
    this.devPrefix = options.devPrefix
    this.vendorPrefix = options.vendorPrefix
  }

  configure(rootDir: string): void {
    this.identityRegistry = createComponentIdentityRegistry({ rootDir })
  }

  async getRoutes(loader: () => Promise<PageRoute[]>): Promise<PageRoute[]> {
    this.cachedRoutes ??= await loader()
    return this.cachedRoutes
  }

  getResolver(factory: () => StaticDataResolver): StaticDataResolver {
    this.cachedResolver ??= factory()
    return this.cachedResolver
  }

  resetResolver(): void {
    this.cachedResolver = null
  }

  loadModule(
    filePath: string,
    resolvedConfig: ResolvedConfig,
    getServer: () => ViteDevServer | undefined,
  ): Promise<Record<string, unknown>> {
    this.cachedModuleRunner ??= createSharedModuleRunner({
      root: resolvedConfig.root,
      aliases: resolvedConfig.resolve.alias,
      getServer,
    })
    return this.cachedModuleRunner.loadModule(filePath)
  }

  async closeModuleRunner(): Promise<void> {
    const runner = this.cachedModuleRunner
    this.cachedModuleRunner = null
    if (runner) {
      await runner.close()
    }
  }

  async getStaticFiles(
    loader: () => Promise<Map<string, StaticFileEntry>>,
  ): Promise<Map<string, StaticFileEntry>> {
    this.cachedStaticFiles ??= await loader()
    return this.cachedStaticFiles
  }

  recordCompiledPage(params: RecordCompiledPageParams): CachedPageCompilation {
    const { compiled, resolvedConfig, devServer } = params
    if (resolvedConfig.command === 'serve') {
      resolveDevComponentStyleVariants(compiled, this.cachedPages.values())
      resolveDevComponentScriptVariants(compiled, this.cachedPages.values())
      invalidateDevVendorModules(compiled, this.cachedPages.values(), devServer, this.virtualPrefix)
    }
    emitCompileWarnings(compiled.result.warnings, this.emittedWarnings, resolvedConfig)
    this.cachedPages.set(compiled.route.htmlFileName, compiled)
    return compiled
  }

  applyBuildState(state: PreparedBuildState): void {
    this.buildState = state
    for (const [srcPath, chunkName] of state.localModuleNameByPath) {
      this.localModuleNameByPath.set(srcPath, chunkName)
    }
  }

  resetSharedCaches(): void {
    this.cachedRoutes = null
    this.cachedStaticFiles = null
    this.cachedResolver = null
    this.cachedPages.clear()
    this.moduleCache.clear()
    this.emittedWarnings.clear()
    this.emittedStaticAssets.clear()
    this.devCssDeps.clear()
    this.compileCache.clear()
    this.identityRegistry?.clear()
  }

  resetForBuild(): void {
    this.resetSharedCaches()
    this.knownVendorByPath.clear()
    this.localModuleNameByPath.clear()
    this.buildState = null
    void this.closeModuleRunner()
  }

  private invalidateVirtualModules(server?: DevModuleGraphLike): void {
    if (!server) return
    for (const [id, mod] of server.moduleGraph.idToModuleMap.entries()) {
      if (id.startsWith(this.virtualPrefix) || id.startsWith(this.devPrefix)) {
        server.moduleGraph.invalidateModule(mod)
      }
    }
  }

  invalidatePagesOnly(server?: DevModuleGraphLike): void {
    this.resetResolver()
    this.cachedPages.clear()
    this.emittedWarnings.clear()
    this.emittedStaticAssets.clear()
    this.devCssDeps.clear()
    this.compileCache.clear()
    this.identityRegistry?.clear()
    this.invalidateVirtualModules(server)
  }

  invalidateDev(server?: DevModuleGraphLike): void {
    this.resetSharedCaches()
    this.invalidateVirtualModules(server)
    const ssrEnv = server?.environments?.ssr
    if (ssrEnv && isRunnableDevEnvironment(ssrEnv)) {
      ssrEnv.runner.evaluatedModules.clear()
      ssrEnv.moduleGraph.invalidateAll()
    }
  }

  loadVirtualScript(
    relName: string,
    command: 'build' | 'serve',
  ): string | { code: string; moduleType: 'js' } | null {
    if (command === 'build' && this.buildState) {
      const code = this.buildState.virtualScripts.get(relName)
      return code !== undefined ? { code, moduleType: 'js' as const } : null
    }

    if (relName.startsWith(this.vendorPrefix)) {
      return loadDevVendorModule(relName.slice(this.vendorPrefix.length), this.cachedPages.values())
    }
    if (this.cachedPages.size === 0) return null

    for (const entry of this.cachedPages.values()) {
      const script = entry.result.scripts.find((s) => s.fileName === relName)
      if (script) return script.code
    }
    return null
  }
}

export function createSiteCompileSession(options: SiteCompileSessionOptions): SiteCompileSession {
  return new SiteCompileSession(options)
}

const IMPORT_TYPE_PREFIX_RE = /^import\s+type\b/

function parseScriptAstVite(code: string, enableJsx = false): ScriptParseResult {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  const program = res.program as unknown as ScriptParseResult['program']
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return { program, error: { message: first.message, offset: first.labels[0]?.start ?? 0 } }
  }
  return { program, error: null }
}

function checkScriptSyntaxVite(code: string, enableJsx = false): ScriptSyntaxError | null {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return { message: first.message, offset: first.labels[0]?.start ?? 0 }
  }
  return null
}

function scanModuleMetadataVite(code: string): ModuleMetadataResult {
  const res = parseSync('module.ts', code, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return {
      hasError: true,
      error: { message: first.message, offset: first.labels[0]?.start ?? 0 },
      hasImportMeta: false,
      sources: [],
      imports: [],
    }
  }

  const mod = res.module
  const sourceByStart = new Map<number, StaticModuleSource>()
  const imports: ScannedStaticImport[] = []

  for (const imp of mod.staticImports) {
    const req = imp.moduleRequest
    if (!sourceByStart.has(req.start)) {
      sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
    }

    if (imp.entries.length === 0) {
      const hasTypePrefix = IMPORT_TYPE_PREFIX_RE.test(code.slice(imp.start, imp.end).trimStart())
      imports.push({
        source: req.value,
        start: imp.start,
        end: imp.end,
        sourceStart: req.start,
        sourceEnd: req.end,
        isTypeOnly: hasTypePrefix,
        isSideEffectOnly: !hasTypePrefix,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      continue
    }

    let hasDefault = false
    let hasNamespace = false
    let hasRuntimeEntry = false
    const named: string[] = []
    for (const entry of imp.entries) {
      if (entry.isType) continue
      hasRuntimeEntry = true
      if (entry.importName.kind === 'Default') {
        hasDefault = true
      } else if (entry.importName.kind === 'NamespaceObject') {
        hasNamespace = true
      } else if (entry.importName.kind === 'Name') {
        named.push(entry.importName.name ?? entry.localName.value)
      }
    }

    imports.push({
      source: req.value,
      start: imp.start,
      end: imp.end,
      sourceStart: req.start,
      sourceEnd: req.end,
      isTypeOnly: !hasRuntimeEntry,
      isSideEffectOnly: false,
      hasDefault,
      hasNamespace,
      named,
    })
  }

  for (const exp of mod.staticExports) {
    for (const entry of exp.entries) {
      if (entry.isType) continue
      const req = entry.moduleRequest
      if (req && !sourceByStart.has(req.start)) {
        sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
      }
    }
  }

  const sources = [...sourceByStart.values()].sort((a, b) => a.start - b.start)
  return {
    hasError: false,
    error: null,
    hasImportMeta: mod.importMetas.length > 0,
    sources,
    imports,
  }
}

function parseJsExpressionVite(code: string): JsExpressionParseResult {
  const res = parseSync('expr.ts', `(${code})`, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    throw new Error(res.errors[0]!.message)
  }
  const first = res.program.body[0]
  if (!first || first.type !== 'ExpressionStatement') {
    throw new Error(`Invalid expression: ${code}`)
  }
  return {
    expr: first.expression as unknown as JsExpressionParseResult['expr'],
    offsetShift: 1,
  }
}

/** Singleton Vite 8 native Oxc parser runtime shared across pages for core's runtime-keyed caches. */
export const viteCompilerRuntime: CompilerRuntime = {
  ...nodeRuntime,
  parseScriptAst: parseScriptAstVite,
  parseJsExpression: parseJsExpressionVite,
  checkScriptSyntax: checkScriptSyntaxVite,
  scanModuleMetadata: scanModuleMetadataVite,
}
