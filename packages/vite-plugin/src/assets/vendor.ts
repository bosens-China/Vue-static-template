import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractOxcModuleMetadata, type CompiledAsset } from '@vue-static-template/core'
import { normalizePath, parseSync, type Alias, type UserConfig, type ViteDevServer } from 'vite'
import { resolveRelativeVirtualId } from '../pages.js'
import { decodeDevPathname, normalizeFsPath } from '../path-utils.js'
import type { AssetHashStrategy, CachedPageCompilation, VendorBindings } from '../types.js'
import { resolveLayoutAssetFileName, rewriteStaticModuleSources } from './post-process.js'
import { resolveTransitiveLocalUtilChunk, resolveVendorChunkName } from './helpers/static-assets.js'
import {
  cleanModuleId,
  createOptimizeDepsConfig,
  DIRECT_REACTIVITY_IDS,
  DOM_RUNTIME_PKG,
  FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE,
  getDomRuntimePath,
  getReactivityRuntimePath,
  isDomRuntimeModuleId,
  isReactivityModuleId,
  REACTIVITY_PKG,
  resolveFrameworkRuntimeRedirect,
  resolveReactivityRedirect,
  VITE_ASSET_QUERY_RE,
} from './vendor/runtime.js'

export {
  createOptimizeDepsConfig,
  FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE,
  getDomRuntimePath,
  getReactivityRuntimePath,
  isDomRuntimeModuleId,
  isReactivityModuleId,
  resolveReactivityRedirect,
}

const VENDOR_PATH_RE = /^(?:\.\.?\/)+(?:assets\/js\/)?vendor\/(.+?)\.js$/

export async function resolvePluginModuleId(params: {
  id: string
  importer: string | undefined
  isSsr?: boolean
  command: 'build' | 'serve'
  root: string
  devPrefix: string
  virtualPrefix: string
  buildLocalModules?: ReadonlyMap<string, string>
  cachedPages: Iterable<CachedPageCompilation>
  knownVendorByPath: Map<string, string>
  resolveExternal: (id: string, fakeImporter: string) => Promise<{ id: string } | null>
}): Promise<string | null> {
  const { id, importer, command, root, devPrefix, virtualPrefix, knownVendorByPath } = params
  if (id.startsWith(virtualPrefix)) return id
  const cleanDevId = id.startsWith(devPrefix) ? decodeDevPathname(id) : null
  if (cleanDevId && cleanDevId.startsWith(devPrefix) && cleanDevId.endsWith('.js')) {
    return `${virtualPrefix}${cleanDevId.slice(devPrefix.length)}`
  }
  const runtimeRedirect = resolveFrameworkRuntimeRedirect(id, importer, params.isSsr)
  if (runtimeRedirect) {
    knownVendorByPath.set(cleanModuleId(runtimeRedirect.target), runtimeRedirect.vendorKey)
    return runtimeRedirect.target
  }
  if (params.isSsr && id.startsWith('@/') && importer) {
    const resolved = await params.resolveExternal(id, importer)
    if (resolved) return resolved.id
    const fallback = await params.resolveExternal(path.resolve(root, 'src', id.slice(2)), importer)
    return fallback?.id ?? null
  }
  if (importer?.startsWith(virtualPrefix)) {
    if (id.startsWith('./') || id.startsWith('../')) {
      const virtualId = resolveRelativeVirtualId(id, importer, virtualPrefix)
      if (!virtualId) return null
      const localSource = findLocalModuleSourcePath(
        virtualId.slice(virtualPrefix.length),
        params.buildLocalModules,
        params.cachedPages,
        importer.slice(virtualPrefix.length),
      )
      return localSource ? normalizePath(localSource) : virtualId
    }
    if (command === 'build') {
      const fakeImporter = path.join(root, 'index.html')
      const resolved = await params.resolveExternal(id, fakeImporter)
      const targetId =
        resolved?.id ??
        (id === '@vue-static-template/core/browser'
          ? normalizePath(fileURLToPath(import.meta.resolve('@vue-static-template/core/browser')))
          : null)
      if (targetId) {
        knownVendorByPath.set(cleanModuleId(targetId), id)
        return normalizePath(targetId)
      }
    }
  }
  return null
}

export function findLocalModuleSourcePath(
  relName: string,
  buildLocalModules: ReadonlyMap<string, string> | undefined,
  cachedPages: Iterable<CachedPageCompilation>,
  importerRelName?: string,
): string | null {
  const fromBuild = buildLocalModules?.get(relName)
  if (fromBuild) return fromBuild
  let fallback: string | null = null
  for (const entry of cachedPages) {
    const matched = entry.result.localModules?.find((m) => m.fileName === relName)
    if (!matched) continue
    if (importerRelName && entry.result.scripts.some((s) => s.fileName === importerRelName)) {
      return matched.sourcePath
    }
    fallback = matched.sourcePath
  }
  return fallback
}

function resolveVendorPkg(vendorSlug: string, npmImports: readonly string[]): string {
  return (
    npmImports.find((pkg) => pkg === vendorSlug || pkg.replace(/\//g, '-') === vendorSlug) ??
    vendorSlug
  )
}

export function collectVendorBindings(
  scripts: CompiledAsset[],
  npmImports: string[],
): VendorBindings[] {
  const map = new Map<string, VendorBindings>()

  const getOrCreate = (pkgName: string, fileName = `${pkgName}.js`): VendorBindings => {
    const existing = map.get(fileName)
    if (existing) return existing
    const created: VendorBindings = { pkgName, fileName, hasDefault: false }
    map.set(fileName, created)
    return created
  }

  for (const pkg of npmImports) getOrCreate(pkg, `${pkg}.js`)

  for (const script of scripts) {
    const res = parseSync(script.fileName || 'script.js', script.code, {
      lang: 'ts',
      sourceType: 'module',
      preserveParens: false,
    })
    if (res.errors.length > 0) continue
    for (const imp of extractOxcModuleMetadata(script.code, res.module).imports) {
      if (imp.isTypeOnly) continue
      const match = VENDOR_PATH_RE.exec(imp.source)
      const vendorSlug = match?.[1]
      if (!vendorSlug) continue

      const target = getOrCreate(resolveVendorPkg(vendorSlug, npmImports), `${vendorSlug}.js`)
      if (imp.hasDefault) target.hasDefault = true
    }
  }

  return Array.from(map.values())
}

/** Rewrite compiled `../vendor/<pkg>.js` imports back to bare specifiers so Vite/Rolldown bundles them natively. */
export function rewriteVendorImportsToBare(code: string, npmImports: readonly string[]): string {
  return rewriteStaticModuleSources(code, (specifier) => {
    const match = VENDOR_PATH_RE.exec(specifier)
    const vendorSlug = match?.[1]
    if (!vendorSlug) return null
    return resolveVendorPkg(vendorSlug, npmImports)
  })
}

function collectPagesVendorBindings(pages: Iterable<CachedPageCompilation>): VendorBindings[] {
  const scripts: CompiledAsset[] = []
  const npm = new Set<string>()
  for (const entry of pages) {
    scripts.push(...entry.result.scripts)
    for (const pkg of entry.result.npmImports) npm.add(pkg)
  }
  return collectVendorBindings(scripts, Array.from(npm))
}

export function loadDevVendorModule(
  vendorFile: string,
  cachedPages: Iterable<CachedPageCompilation>,
): string {
  const pkgFromFile = vendorFile.replace(/\.js$/, '')
  if (DIRECT_REACTIVITY_IDS.has(pkgFromFile)) {
    return `export * from ${JSON.stringify(REACTIVITY_PKG)}\n`
  }
  if (pkgFromFile === DOM_RUNTIME_PKG) {
    return `export * from ${JSON.stringify(DOM_RUNTIME_PKG)}\n`
  }
  const matched = collectPagesVendorBindings(cachedPages).find((b) => b.fileName === vendorFile)
  if (matched) {
    const specifier = JSON.stringify(matched.pkgName)
    return matched.hasDefault
      ? `export { default } from ${specifier}\nexport * from ${specifier}\n`
      : `export * from ${specifier}\n`
  }
  return `export * from ${JSON.stringify(pkgFromFile)}\n`
}

export function invalidateDevVendorModules(
  compiled: CachedPageCompilation,
  previousPages: Iterable<CachedPageCompilation>,
  server: ViteDevServer | undefined,
  virtualPrefix: string,
): void {
  if (!server) return
  const defaultFiles = collectVendorBindings(compiled.result.scripts, compiled.result.npmImports)
    .filter(
      (b) => b.hasDefault && !DIRECT_REACTIVITY_IDS.has(b.pkgName) && b.pkgName !== DOM_RUNTIME_PKG,
    )
    .map((b) => b.fileName)
  if (defaultFiles.length === 0) return

  const prevDefaults = new Set(
    collectPagesVendorBindings(previousPages)
      .filter((b) => b.hasDefault)
      .map((b) => b.fileName),
  )
  for (const fileName of defaultFiles) {
    if (prevDefaults.has(fileName)) continue
    const mod = server.moduleGraph.getModuleById(`${virtualPrefix}assets/js/vendor/${fileName}`)
    if (mod) server.moduleGraph.invalidateModule(mod)
  }
}

export function createBuildRolldownConfig(params: {
  userConfig: UserConfig
  hashStrategy: AssetHashStrategy
  vendorJsDir: string
  virtualPrefix: string
  knownVendorByPath: ReadonlyMap<string, string>
  localModuleNameByPath: Map<string, string>
  isCssCodeSplit?: () => boolean
  getRootDir?: () => string | undefined
  getAliases?: () => readonly Alias[] | undefined
}): UserConfig {
  const { userConfig, hashStrategy, vendorJsDir, virtualPrefix, knownVendorByPath } = params
  const { localModuleNameByPath, isCssCodeSplit, getRootDir, getAliases } = params
  const existingOutput = userConfig.build?.rolldownOptions?.output
  const userOut = existingOutput && !Array.isArray(existingOutput) ? existingOutput : undefined
  const entryPattern = hashStrategy === 'all' ? '[name]-[hash].js' : '[name].js'
  const vendorPattern = `${vendorJsDir}/[name]${hashStrategy === 'none' ? '' : '-[hash]'}.js`
  const output: NonNullable<
    Exclude<NonNullable<UserConfig['build']>['rolldownOptions'], undefined>['output']
  > = {}
  if (userOut?.minifyInternalExports === undefined) output.minifyInternalExports = false
  if (userOut?.assetFileNames === undefined) {
    const checkCssCodeSplit = isCssCodeSplit ?? (() => userConfig.build?.cssCodeSplit !== false)
    output.assetFileNames = (assetInfo) =>
      resolveLayoutAssetFileName(assetInfo, hashStrategy, checkCssCodeSplit())
  }
  if (userOut?.entryFileNames === undefined) output.entryFileNames = entryPattern
  if (userOut?.chunkFileNames === undefined) {
    output.chunkFileNames = (chunkInfo) =>
      chunkInfo.name.startsWith('assets/js/') ? entryPattern : vendorPattern
  }
  if (userOut?.codeSplitting === undefined) {
    output.codeSplitting = {
      groups: [
        {
          debugName: 'vue-static-reactivity',
          priority: 20,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => (isReactivityModuleId(id, knownVendorByPath) ? 'reactivity' : null),
        },
        {
          debugName: 'vue-static-dom',
          priority: 20,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => (isDomRuntimeModuleId(id, knownVendorByPath) ? 'dom' : null),
        },
        {
          debugName: 'vue-static-component',
          priority: 15,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) =>
            id.startsWith(`${virtualPrefix}assets/js/components/`)
              ? id.slice(virtualPrefix.length).replace(/\.js$/, '')
              : null,
        },
        {
          debugName: 'vue-static-composable',
          priority: 12,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => {
            if (VITE_ASSET_QUERY_RE.test(id)) return null
            const cleanId = cleanModuleId(id)
            return (
              localModuleNameByPath.get(cleanId) ??
              localModuleNameByPath.get(normalizeFsPath(path.resolve(cleanId))) ??
              null
            )
          },
        },
        {
          debugName: 'vue-static-vendor',
          priority: 10,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) =>
            resolveVendorChunkName(
              id,
              virtualPrefix,
              knownVendorByPath,
              isReactivityModuleId,
              REACTIVITY_PKG,
              getRootDir?.(),
              getAliases?.(),
              isDomRuntimeModuleId,
            ),
        },
        {
          debugName: 'vue-static-local-dep',
          priority: 5,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) =>
            resolveTransitiveLocalUtilChunk(
              id,
              virtualPrefix,
              localModuleNameByPath,
              getRootDir?.(),
              getAliases?.(),
            ),
        },
      ],
    }
  }

  const rootDir = path.resolve(userConfig.root ?? process.cwd())
  const input =
    userConfig.build?.rolldownOptions?.input ??
    userConfig.build?.rollupOptions?.input ??
    (!fs.existsSync(path.join(rootDir, 'index.html'))
      ? { '__vue-static-empty': `${virtualPrefix}__empty__.js` }
      : undefined)

  return {
    build: {
      minify: userConfig.build?.minify ?? false,
      cssMinify: userConfig.build?.cssMinify ?? true,
      rolldownOptions: {
        ...(input !== undefined ? { input } : {}),
        preserveEntrySignatures:
          userConfig.build?.rolldownOptions?.preserveEntrySignatures ?? 'allow-extension',
        output,
      },
    },
  }
}
