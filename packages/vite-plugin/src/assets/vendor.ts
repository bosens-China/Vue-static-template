import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { nodeRuntime, type CompiledAsset } from '@vue-static-template/core'
import type { UserConfig, ViteDevServer } from 'vite'
import { resolveRelativeVirtualId } from '../pages.js'
import type { AssetHashStrategy, CachedPageCompilation, VendorBindings } from '../types.js'
import { resolveLayoutAssetFileName, rewriteStaticModuleSources } from './post-process.js'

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
  'vue',
])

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
  root: string,
  virtualPrefix: string,
  isSsr?: boolean,
): string | null {
  if (DIRECT_REACTIVITY_IDS.has(id)) {
    return getReactivityRuntimePath()
  }
  if (!isSsr && BROWSER_FRAMEWORK_IDS.has(id) && importer) {
    const cleanImporter = importer.split('?')[0] ?? importer
    const resolvedImporter = path.resolve(cleanImporter)
    const resolvedRoot = path.resolve(root)
    if (
      importer.startsWith(virtualPrefix) ||
      resolvedImporter === resolvedRoot ||
      resolvedImporter.startsWith(`${resolvedRoot}${path.sep}`)
    ) {
      return getReactivityRuntimePath()
    }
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
  const reactivityTarget = resolveReactivityRedirect(
    id,
    importer,
    root,
    virtualPrefix,
    params.isSsr,
  )
  if (reactivityTarget) {
    knownVendorByPath.set(normalizeModulePath(reactivityTarget), 'reactivity')
    return reactivityTarget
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

const NODE_MODULES_PKG_RE =
  /node_modules[/\\](?:\.pnpm[/\\][^/\\]+[/\\]node_modules[/\\])?((?:@[^/\\]+[/\\])?[^/\\]+)/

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
    const { program, error } = nodeRuntime.parseScriptAst(script.code)
    if (error) continue
    for (const stmt of program.body) {
      if (stmt.type !== 'ImportDeclaration') continue
      const match = VENDOR_PATH_RE.exec(stmt.source.value)
      const vendorSlug = match?.[1]
      if (!vendorSlug) continue

      const target = getOrCreate(resolveVendorPkg(vendorSlug, npmImports), `${vendorSlug}.js`)
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportDefaultSpecifier') target.hasDefault = true
        else if (spec.type === 'ImportNamespaceSpecifier') target.hasNamespace = true
        else if (spec.type === 'ImportSpecifier') {
          const imp = spec.imported
          const name =
            imp.type === 'Identifier' ? imp.name : typeof imp.value === 'string' ? imp.value : ''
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

/** Resolve a clean vendor chunk name for any external / non-virtual module during Rolldown codeSplitting. */
export function resolveVendorChunkName(
  moduleId: string,
  virtualPrefix: string,
  knownVendorByPath: ReadonlyMap<string, string>,
): string | null {
  if (moduleId.startsWith(virtualPrefix) || moduleId.startsWith('\0')) return null
  const cleanId = normalizeModulePath(moduleId)
  if (cleanId.endsWith('.html') || cleanId.endsWith('.css')) return null
  if (isReactivityModuleId(cleanId, knownVendorByPath)) return 'reactivity'
  const known = knownVendorByPath.get(cleanId)
  if (known) return known
  const nmMatch = NODE_MODULES_PKG_RE.exec(cleanId)
  if (nmMatch?.[1]) return nmMatch[1].replace(/\\/g, '/')
  for (const [entryPath, groupName] of knownVendorByPath.entries()) {
    if (groupName === 'reactivity' || groupName === REACTIVITY_PKG) continue
    const dir = entryPath.slice(0, entryPath.lastIndexOf('/') + 1)
    if (dir && cleanId.startsWith(dir)) return groupName
  }
  return null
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
  localModuleNameByPath: ReadonlyMap<string, string>
}): UserConfig {
  const { userConfig, hashStrategy, vendorJsDir, virtualPrefix, knownVendorByPath } = params
  const { localModuleNameByPath } = params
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
    output.assetFileNames = (assetInfo) => resolveLayoutAssetFileName(assetInfo, hashStrategy)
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
          name: (moduleId) =>
            isReactivityModuleId(moduleId, knownVendorByPath) ? 'reactivity' : null,
        },
        {
          debugName: 'vue-static-component',
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (moduleId) =>
            moduleId.startsWith(componentVirtualPrefix)
              ? moduleId.slice(virtualPrefix.length).replace(/\.js$/, '')
              : null,
        },
        {
          debugName: 'vue-static-composable',
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (moduleId) => {
            const cleanId = moduleId.split('?')[0] ?? moduleId
            return (
              localModuleNameByPath.get(cleanId) ??
              localModuleNameByPath.get(path.resolve(cleanId)) ??
              null
            )
          },
        },
        {
          debugName: 'vue-static-vendor',
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (moduleId) => resolveVendorChunkName(moduleId, virtualPrefix, knownVendorByPath),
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
