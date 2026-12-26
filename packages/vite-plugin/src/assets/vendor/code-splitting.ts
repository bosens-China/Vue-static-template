import path from 'node:path'
import type { Alias, UserConfig } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
import type { AssetHashStrategy, BundleStrategy } from '../../types.js'
import {
  resolveTransitiveLocalUtilChunk,
  resolveVendorChunkName,
} from '../helpers/static-assets.js'
import {
  cleanModuleId,
  isDomRuntimeModuleId,
  isReactivityModuleId,
  REACTIVITY_PKG,
  VITE_ASSET_QUERY_RE,
} from './runtime.js'

type RolldownOutput = Exclude<
  NonNullable<NonNullable<NonNullable<UserConfig['build']>['rolldownOptions']>['output']>,
  readonly unknown[]
>

export type ResolvedBundleStrategy = 'readable' | 'compact'

export function resolveBundleStrategy(
  strategy: BundleStrategy | undefined,
  userMinify: NonNullable<UserConfig['build']>['minify'],
): ResolvedBundleStrategy {
  if (strategy === 'readable' || strategy === 'compact') return strategy
  return userMinify ? 'compact' : 'readable'
}

export interface CodeSplittingParams {
  bundleStrategy: ResolvedBundleStrategy
  vendorJsDir: string
  virtualPrefix: string
  knownVendorByPath: ReadonlyMap<string, string>
  localModuleNameByPath: Map<string, string>
  getRootDir?: () => string | undefined
  getAliases?: () => readonly Alias[] | undefined
}

export function createChunkFileNames(params: {
  bundleStrategy: ResolvedBundleStrategy
  hashStrategy: AssetHashStrategy
  vendorJsDir: string
}): NonNullable<RolldownOutput['chunkFileNames']> {
  const { bundleStrategy, hashStrategy, vendorJsDir } = params
  const entryPattern = hashStrategy === 'all' ? '[name]-[hash].js' : '[name].js'
  const hashSuffix = hashStrategy === 'none' ? '' : '-[hash]'
  const vendorPattern = `${vendorJsDir}/[name]${hashSuffix}.js`
  if (bundleStrategy === 'compact') {
    const vendorPrefix = `${vendorJsDir}/`
    const sharedPattern = `assets/js/chunks/[name]${hashSuffix}.js`
    return (chunkInfo) => {
      if (chunkInfo.name.startsWith(vendorPrefix)) return `[name]${hashSuffix}.js`
      if (chunkInfo.name.startsWith('assets/js/')) return entryPattern
      return sharedPattern
    }
  }
  return (chunkInfo) => (chunkInfo.name.startsWith('assets/js/') ? entryPattern : vendorPattern)
}

export function createCodeSplittingConfig(
  params: CodeSplittingParams,
): NonNullable<RolldownOutput['codeSplitting']> {
  const {
    bundleStrategy,
    vendorJsDir,
    virtualPrefix,
    knownVendorByPath,
    localModuleNameByPath,
    getRootDir,
    getAliases,
  } = params

  if (bundleStrategy === 'compact') {
    const resolveCompactVendor = (id: string): string | null =>
      resolveVendorChunkName(
        id,
        virtualPrefix,
        knownVendorByPath,
        isReactivityModuleId,
        REACTIVITY_PKG,
        getRootDir?.(),
        getAliases?.(),
        isDomRuntimeModuleId,
      )
    return {
      groups: [
        {
          debugName: 'vue-static-reactivity',
          priority: 20,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) =>
            isReactivityModuleId(id, knownVendorByPath) ? `${vendorJsDir}/reactivity` : null,
        },
        {
          debugName: 'vue-static-dom',
          priority: 20,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => (isDomRuntimeModuleId(id, knownVendorByPath) ? `${vendorJsDir}/dom` : null),
        },
        {
          debugName: 'vue-static-vendor',
          priority: 10,
          minSize: 1024,
          includeDependenciesRecursively: false,
          name: (id) => {
            const vendorName = resolveCompactVendor(id)
            return vendorName ? `${vendorJsDir}/${vendorName}` : null
          },
        },
        {
          debugName: 'vue-static-vendor-small',
          priority: 5,
          minSize: 0,
          includeDependenciesRecursively: false,
          name: (id) => (resolveCompactVendor(id) ? `${vendorJsDir}/vendor-shared` : null),
        },
      ],
    }
  }

  return {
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
