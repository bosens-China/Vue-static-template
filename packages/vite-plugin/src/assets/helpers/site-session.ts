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
import type { ScannedStoreModule } from '../../hydrator/scan.js'
import { normalizeFsPath } from '../../path-utils.js'
import { createSharedModuleRunner, type SharedModuleRunner } from '../../resolver.js'
import type {
  CachedPageCompilation,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../../types.js'
import type { PreparedBuildState } from '../build-bundle.js'
import { BuildDependencyGraph } from '../dep-graph/index.js'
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
  readonly storeScanCache = new Map<string, ScannedStoreModule>()
  readonly storeTrackedFilesByRoute = new Map<string, readonly string[]>()
  readonly compileCache: CompilePageCache = createCompilePageCache()
  readonly depGraph = new BuildDependencyGraph()

  buildState: PreparedBuildState | null = null
  identityRegistry: ComponentIdentityRegistry | null = null

  private cachedRoutes: PageRoute[] | null = null
  private routesPromise: Promise<PageRoute[]> | null = null
  private cachedStaticFiles: Map<string, StaticFileEntry> | null = null
  private staticFilesPromise: Promise<Map<string, StaticFileEntry>> | null = null
  private cachedResolver: StaticDataResolver | null = null
  private cachedModuleRunner: SharedModuleRunner | null = null
  private readonly pendingModules = new Map<string, Promise<Record<string, unknown>>>()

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
    const cacheKey = normalizeFsPath(path.resolve(filePath))
    const inFlight = this.pendingModules.get(cacheKey)
    if (inFlight) return inFlight

    const runner = this.cachedModuleRunner
    const pending = runner.loadModule(filePath).finally(() => {
      if (this.pendingModules.get(cacheKey) === pending) {
        this.pendingModules.delete(cacheKey)
      }
    })
    this.pendingModules.set(cacheKey, pending)
    return pending
  }

  async closeModuleRunner(): Promise<void> {
    const runner = this.cachedModuleRunner
    this.cachedModuleRunner = null
    this.pendingModules.clear()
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

  /** `files` generators may read any content or data file, so their output cannot outlive an edit. */
  resetStaticFiles(): void {
    this.cachedStaticFiles = null
    this.staticFilesPromise = null
  }

  recordPageDependencies(compiled: CachedPageCompilation): void {
    const normEntry = normalizeFsPath(path.resolve(compiled.route.entryFile))
    const requiredPropsTypes = this.requiredPropsCache.get(normEntry)?.typeDependencies
    const extraTypeDeps = (compiled.result as Partial<{ typeDependencyFiles: readonly string[] }>)
      .typeDependencyFiles
    this.depGraph.recordPage(compiled.route.htmlFileName, {
      entryFile: compiled.route.entryFile,
      layouts: compiled.route.layouts,
      usedFiles: compiled.result.usedFiles,
      typeDependencyFiles:
        requiredPropsTypes?.length || extraTypeDeps?.length
          ? [...(requiredPropsTypes ?? []), ...(extraTypeDeps ?? [])]
          : undefined,
    })
    const trackedStores = this.storeTrackedFilesByRoute.get(compiled.route.htmlFileName)
    if (trackedStores?.length)
      this.depGraph.addPageFiles(compiled.route.htmlFileName, trackedStores)
  }

  recordRouteStoreFiles(routeHtmlFileName: string, files: readonly string[]): void {
    if (files.length === 0) this.storeTrackedFilesByRoute.delete(routeHtmlFileName)
    else {
      this.storeTrackedFilesByRoute.set(routeHtmlFileName, files)
      this.depGraph.addPageFiles(routeHtmlFileName, files)
    }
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
    if (!targetPages) {
      this.recordPageDependencies(compiled)
    }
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
    this.resetStaticFiles()
    this.cachedResolver = null
    this.cachedPages.clear()
    this.moduleCache.clear()
    this.pendingModules.clear()
    this.emittedWarnings.clear()
    this.requiredPropsCache.clear()
    this.emittedStaticAssets.clear()
    this.devCssDeps.clear()
    this.devSfcSnapshots.clear()
    this.storeScanCache.clear()
    this.storeTrackedFilesByRoute.clear()
    this.compileCache.clear()
    this.depGraph.clear()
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
    this.storeScanCache.clear()
    this.storeTrackedFilesByRoute.clear()
    this.compileCache.clear()
    this.depGraph.clear()
    this.identityRegistry?.clear()
    this.invalidateVirtualModules(server)
  }

  evictDevFile(normalizedFile: string, extraModuleFiles?: Iterable<string>): void {
    this.resetResolver()
    this.devSfcSnapshots.delete(normalizedFile)
    this.storeScanCache.delete(normalizedFile)
    this.emittedWarnings.clear()
    this.moduleCache.delete(normalizedFile)
    this.pendingModules.delete(normalizedFile)
    if (extraModuleFiles) {
      for (const file of extraModuleFiles) {
        const norm = normalizeFsPath(path.resolve(file))
        this.moduleCache.delete(norm)
        this.pendingModules.delete(norm)
      }
    }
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
    extraModuleFiles?: Iterable<string>,
  ): void {
    if (changedFile) {
      this.evictDevFile(changedFile, extraModuleFiles)
    } else {
      this.resetResolver()
      this.compileCache.clear()
    }
    for (const htmlFileName of routeHtmlFileNames) {
      this.cachedPages.delete(htmlFileName)
      this.storeTrackedFilesByRoute.delete(htmlFileName)
      this.depGraph.removePage(htmlFileName)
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
