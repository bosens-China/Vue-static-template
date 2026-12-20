import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CompiledAsset } from '@vue-static-template/core'
import { parseSync, type UserConfig, type ViteDevServer } from 'vite'
import { resolveRelativeVirtualId } from '../pages.js'
import type { AssetHashStrategy, CachedPageCompilation, VendorBindings } from '../types.js'
import { resolveLayoutAssetFileName, rewriteStaticModuleSources } from './post-process.js'
import { resolveTransitiveLocalUtilChunk, resolveVendorChunkName } from './helpers/static-assets.js'

const VENDOR_PATH_RE = /^(?:\.\.?\/)+(?:assets\/js\/)?vendor\/(.+?)\.js$/
const REACTIVITY_PKG = '@vue-static-template/core/reactivity'
const DIRECT_REACTIVITY_IDS = new Set([
  REACTIVITY_PKG,
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/node/reactivity',
])
const BROWSER_FRAMEWORK_IDS = new Set([
  'vite-plugin-vue-static',
  '@vue-static-template/core',
  '@vue-static-template/node',
])

export const FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE = [
  REACTIVITY_PKG,
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/node/reactivity',
  'vite-plugin-vue-static',
  '@vue-static-template/core',
  '@vue-static-template/node',
] as const

export function createOptimizeDepsConfig(
  userConfig: UserConfig,
): NonNullable<UserConfig['optimizeDeps']> {
  const existing = userConfig.optimizeDeps?.exclude ?? []
  return {
    exclude: Array.from(new Set([...existing, ...FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE])),
  }
}

let cachedReactivityPath: string | null = null

function normalizeModulePath(id: string): string {
  return (id.split('?')[0] ?? id).replace(/\\/g, '/')
}

export function getReactivityRuntimePath(): string {
  return (cachedReactivityPath ??= fileURLToPath(import.meta.resolve(REACTIVITY_PKG)))
}

export function isReactivityModuleId(
  moduleId: string,
  knownVendorByPath: ReadonlyMap<string, string>,
): boolean {
  const cleanId = normalizeModulePath(moduleId)
  if (cleanId === normalizeModulePath(getReactivityRuntimePath())) return true
  const known = knownVendorByPath.get(cleanId)
  return known === 'reactivity' || known === REACTIVITY_PKG
}

export function resolveReactivityRedirect(
  id: string,
  importer: string | undefined,
  isSsr?: boolean,
): string | null {
  if (DIRECT_REACTIVITY_IDS.has(id)) {
    return getReactivityRuntimePath()
  }
  if (!isSsr && BROWSER_FRAMEWORK_IDS.has(id) && importer) {
    return getReactivityRuntimePath()
  }
  return null
}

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
  if (id.startsWith(devPrefix) && id.endsWith('.js')) {
    return `${virtualPrefix}${id.slice(devPrefix.length)}`
  }
  const reactivityTarget = resolveReactivityRedirect(id, importer, params.isSsr)
  if (reactivityTarget) {
    knownVendorByPath.set(normalizeModulePath(reactivityTarget), 'reactivity')
    return reactivityTarget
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
      return localSource ?? virtualId
    }
    if (command === 'build') {
      const fakeImporter = path.join(root, 'index.html')
      const resolved = await params.resolveExternal(id, fakeImporter)
      const targetId =
        resolved?.id ??
        (id === '@vue-static-template/core/browser'
          ? fileURLToPath(import.meta.resolve('@vue-static-template/core/browser'))
          : null)
      if (targetId) {
        knownVendorByPath.set(normalizeModulePath(targetId), id)
        return targetId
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
    const created: VendorBindings = {
      pkgName,
      fileName,
      named: new Set<string>(),
      hasDefault: false,
      hasNamespace: false,
    }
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
    for (const imp of res.module.staticImports) {
      const isTypeOnly =
        (imp.entries.length > 0 && imp.entries.every((e) => e.isType)) ||
        /^import\s+type\b/.test(script.code.slice(imp.start, imp.end).trimStart())
      if (isTypeOnly) continue
      const match = VENDOR_PATH_RE.exec(imp.moduleRequest.value)
      const vendorSlug = match?.[1]
      if (!vendorSlug) continue

      const target = getOrCreate(resolveVendorPkg(vendorSlug, npmImports), `${vendorSlug}.js`)
      for (const entry of imp.entries) {
        if (entry.isType) continue
        if (entry.importName.kind === 'Default') target.hasDefault = true
        else if (entry.importName.kind === 'NamespaceObject') target.hasNamespace = true
        else if (entry.importName.kind === 'Name') {
          const name = entry.importName.name ?? entry.localName.value
          if (name.length > 0) target.named.add(name)
        }
      }
    }
  }

  return Array.from(map.values())
}

export function createVendorEntrySource(binding: VendorBindings): string {
  const lines: string[] = []
  const specifier = JSON.stringify(binding.pkgName)

  if (binding.hasDefault) lines.push(`export { default } from ${specifier}`)
  if (binding.hasNamespace || (binding.named.size === 0 && !binding.hasDefault)) {
    lines.push(`export * from ${specifier}`)
  } else if (binding.named.size > 0) {
    const names = Array.from(binding.named).sort().join(', ')
    lines.push(`export { ${names} } from ${specifier}`)
  }

  return `${lines.join('\n')}\n`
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
    .filter((b) => b.hasDefault && !DIRECT_REACTIVITY_IDS.has(b.pkgName))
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
}): UserConfig {
  const { userConfig, hashStrategy, vendorJsDir, virtualPrefix, knownVendorByPath } = params
  const { localModuleNameByPath, isCssCodeSplit } = params
  const existingOutput = userConfig.build?.rolldownOptions?.output
  const userOut = existingOutput && !Array.isArray(existingOutput) ? existingOutput : undefined
  const componentVirtualPrefix = `${virtualPrefix}assets/js/components/`
  const entryPattern = hashStrategy === 'all' ? '[name]-[hash].js' : '[name].js'
  const vendorPattern =
    hashStrategy === 'none' ? `${vendorJsDir}/[name].js` : `${vendorJsDir}/[name]-[hash].js`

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
          debugName: 'vue-static-component',
          priority: 15,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) =>
            id.startsWith(componentVirtualPrefix)
              ? id.slice(virtualPrefix.length).replace(/\.js$/, '')
              : null,
        },
        {
          debugName: 'vue-static-composable',
          priority: 12,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => {
            const cleanId = id.split('?')[0] ?? id
            return (
              localModuleNameByPath.get(cleanId) ??
              localModuleNameByPath.get(path.resolve(cleanId)) ??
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
            ),
        },
        {
          debugName: 'vue-static-local-dep',
          priority: 5,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => resolveTransitiveLocalUtilChunk(id, virtualPrefix, localModuleNameByPath),
        },
      ],
    }
  }

  return {
    build: {
      minify: userConfig.build?.minify ?? false,
      cssMinify: userConfig.build?.cssMinify ?? true,
      rolldownOptions: {
        preserveEntrySignatures:
          userConfig.build?.rolldownOptions?.preserveEntrySignatures ?? 'allow-extension',
        output,
      },
    },
  }
}
