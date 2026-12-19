import {
  createCompilePageCache,
  createComponentIdentityRegistry,
  type CompilePageCache,
  type ComponentIdentityRegistry,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig, ViteDevServer } from 'vite'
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
  }

  invalidateDev(server?: DevModuleGraphLike): void {
    this.resetSharedCaches()
    if (!server) return
    for (const [id, mod] of server.moduleGraph.idToModuleMap.entries()) {
      if (id.startsWith(this.virtualPrefix) || id.startsWith(this.devPrefix)) {
        server.moduleGraph.invalidateModule(mod)
      }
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
