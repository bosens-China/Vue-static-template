import fs from 'node:fs'
import path from 'node:path'
import {
  createCompilePageCache,
  createComponentIdentityRegistry,
  type CompilePageCache,
  type ComponentIdentityRegistry,
  type RequiredPropsInfo,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { isRunnableDevEnvironment, type ResolvedConfig, type ViteDevServer } from 'vite'
import { extractSfcBlockSnapshot, type SfcBlockSnapshot } from '../../dev/hmr.js'
import { normalizeFsPath } from '../../path-utils.js'
import { createSharedModuleRunner, type SharedModuleRunner } from '../../resolver.js'
import type {
  CachedPageCompilation,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../../types.js'
import type { PreparedBuildState } from '../build-bundle.js'
import { invalidateDevVendorModules, loadDevVendorModule } from '../vendor.js'
import { resolveDevComponentStyleVariants } from './component-styles.js'
import { resolveDevComponentScriptVariants } from './component-variants.js'
import { emitCompileWarnings } from './dev-css.js'
import { clearNearestPackageInfoCache, type EmittedStaticAsset } from './static-assets.js'

export { viteCompilerRuntime } from '../../dev/runtime.js'

export interface SiteCompileSessionOptions {
  virtualPrefix: string
  devPrefix: string
  vendorPrefix: string
}

export interface RecordCompiledPageParams {
  compiled: CachedPageCompilation
  resolvedConfig: ResolvedConfig
  devServer?: ViteDevServer
  targetPages?: Map<string, CachedPageCompilation>
  pluginOptions?: VueStaticPluginOptions
}

export interface DevModuleGraphLike {
  moduleGraph: Pick<ViteDevServer['moduleGraph'], 'idToModuleMap' | 'invalidateModule'>
  environments?: ViteDevServer['environments']
}

/** Shared compilation session state across build and dev server lifecycles. */
export class SiteCompileSession {
  readonly virtualPrefix: string
  readonly devPrefix: string
  readonly vendorPrefix: string

  readonly cachedPages = new Map<string, CachedPageCompilation>()
  readonly moduleCache = new Map<string, Record<string, unknown>>()
  readonly knownVendorByPath = new Map<string, string>()
  readonly localModuleNameByPath = new Map<string, string>()
  readonly emittedWarnings = new Set<string>()
  readonly requiredPropsCache = new Map<string, RequiredPropsInfo>()
  readonly emittedStaticAssets = new Map<string, EmittedStaticAsset>()
  readonly devCssDeps = new Set<string>()
  readonly devSfcSnapshots = new Map<string, SfcBlockSnapshot>()
  readonly compileCache: CompilePageCache = createCompilePageCache()

  buildState: PreparedBuildState | null = null
  identityRegistry: ComponentIdentityRegistry | null = null

  private cachedRoutes: PageRoute[] | null = null
  private routesPromise: Promise<PageRoute[]> | null = null
  private cachedStaticFiles: Map<string, StaticFileEntry> | null = null
  private staticFilesPromise: Promise<Map<string, StaticFileEntry>> | null = null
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

  private memoizeLoad<T>(
    getCached: () => T | null,
    setCached: (val: T) => void,
    getPending: () => Promise<T> | null,
    setPending: (p: Promise<T> | null) => void,
    loader: () => Promise<T>,
  ): Promise<T> {
    const existing = getCached()
    if (existing) return Promise.resolve(existing)
    let pending = getPending()
    if (!pending) {
      const next = loader().then(
        (res) => {
          if (getPending() === next) {
            setCached(res)
            setPending(null)
          }
          return res
        },
        (err) => {
          if (getPending() === next) setPending(null)
          throw err
        },
      )
      setPending(next)
      pending = next
    }
    return pending
  }

  getRoutes(loader: () => Promise<PageRoute[]>): Promise<PageRoute[]> {
    return this.memoizeLoad(
      () => this.cachedRoutes,
      (v) => (this.cachedRoutes = v),
      () => this.routesPromise,
      (p) => (this.routesPromise = p),
      loader,
    )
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
    if (runner) await runner.close()
  }

  getStaticFiles(
    loader: () => Promise<Map<string, StaticFileEntry>>,
  ): Promise<Map<string, StaticFileEntry>> {
    return this.memoizeLoad(
      () => this.cachedStaticFiles,
      (v) => (this.cachedStaticFiles = v),
      () => this.staticFilesPromise,
      (p) => (this.staticFilesPromise = p),
      loader,
    )
  }

  recordCompiledPage(params: RecordCompiledPageParams): CachedPageCompilation {
    const { compiled, resolvedConfig, devServer, targetPages } = params
    const pagesMap = targetPages ?? this.cachedPages
    if (resolvedConfig.command === 'serve') {
      resolveDevComponentStyleVariants(compiled, pagesMap.values())
      resolveDevComponentScriptVariants(compiled, pagesMap.values())
      if (!targetPages) {
        invalidateDevVendorModules(compiled, pagesMap.values(), devServer, this.virtualPrefix)
      }
      for (const file of [
        compiled.route.entryFile,
        ...compiled.route.layouts,
        ...compiled.result.usedFiles,
      ]) {
        if (!file.endsWith('.vue')) continue
        const norm = normalizeFsPath(path.resolve(file))
        if (this.devSfcSnapshots.has(norm)) continue
        try {
          this.devSfcSnapshots.set(norm, extractSfcBlockSnapshot(fs.readFileSync(file, 'utf-8')))
        } catch {
          // Ignore transient unreadable files during dev
        }
      }
    }
    emitCompileWarnings(
      compiled.result.warnings,
      this.emittedWarnings,
      resolvedConfig,
      params.pluginOptions,
    )
    pagesMap.set(compiled.route.htmlFileName, compiled)
    return compiled
  }

  applyBuildState(state: PreparedBuildState): void {
    this.buildState = state
    for (const [srcPath, chunkName] of state.localModuleNameByPath) {
      this.localModuleNameByPath.set(normalizeFsPath(srcPath), chunkName)
    }
  }

  resetSharedCaches(): void {
    this.cachedRoutes = null
    this.routesPromise = null
    this.cachedStaticFiles = null
    this.staticFilesPromise = null
    this.cachedResolver = null
    this.cachedPages.clear()
    this.moduleCache.clear()
    this.emittedWarnings.clear()
    this.requiredPropsCache.clear()
    this.emittedStaticAssets.clear()
    this.devCssDeps.clear()
    this.devSfcSnapshots.clear()
    this.compileCache.clear()
    this.identityRegistry?.clear()
  }

  resetForBuild(): void {
    this.resetSharedCaches()
    clearNearestPackageInfoCache()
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
    this.requiredPropsCache.clear()
    this.emittedStaticAssets.clear()
    this.devCssDeps.clear()
    this.devSfcSnapshots.clear()
    this.compileCache.clear()
    this.identityRegistry?.clear()
    this.invalidateVirtualModules(server)
  }

  evictDevFile(normalizedFile: string): void {
    this.resetResolver()
    this.devSfcSnapshots.delete(normalizedFile)
    this.emittedWarnings.clear()
    this.requiredPropsCache.delete(normalizedFile)
    for (const [key, info] of Array.from(this.requiredPropsCache.entries())) {
      if (
        normalizeFsPath(path.resolve(key)) === normalizedFile ||
        info.typeDependencies.some((dep) => normalizeFsPath(path.resolve(dep)) === normalizedFile)
      ) {
        this.requiredPropsCache.delete(key)
      }
    }
    this.compileCache.clear()
  }

  evictDevPages(
    routeHtmlFileNames: Iterable<string>,
    changedFile?: string,
    server?: DevModuleGraphLike,
  ): void {
    if (changedFile) {
      this.evictDevFile(changedFile)
    } else {
      this.resetResolver()
      this.compileCache.clear()
    }
    for (const htmlFileName of routeHtmlFileNames) {
      this.cachedPages.delete(htmlFileName)
    }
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
    if (relName === '__empty__.js') {
      return { code: '', moduleType: 'js' as const }
    }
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
