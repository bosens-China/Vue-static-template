import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOM_RUNTIME_PACKAGE, REACTIVITY_RUNTIME_PACKAGE } from '@vue-static-template/core'
import { normalizePath, type UserConfig } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'

export const VITE_ASSET_QUERY_RE = /[?&](?:raw|url|inline)\b/
export const REACTIVITY_PKG = REACTIVITY_RUNTIME_PACKAGE
export const DOM_RUNTIME_PKG = DOM_RUNTIME_PACKAGE

export const DIRECT_REACTIVITY_IDS = new Set<string>([
  REACTIVITY_PKG,
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/node/reactivity',
])

export const BROWSER_FRAMEWORK_IDS = new Set<string>([
  'vite-plugin-vue-static',
  '@vue-static-template/core',
  '@vue-static-template/node',
])

export const FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE = [
  ...DIRECT_REACTIVITY_IDS,
  ...BROWSER_FRAMEWORK_IDS,
  DOM_RUNTIME_PKG,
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
let cachedDomRuntimePath: string | null = null

export function cleanModuleId(id: string): string {
  return normalizeFsPath(id.split('?')[0] ?? id)
}

export function getReactivityRuntimePath(): string {
  return (cachedReactivityPath ??= normalizePath(
    fileURLToPath(import.meta.resolve(REACTIVITY_PKG)),
  ))
}

export function getDomRuntimePath(): string {
  return (cachedDomRuntimePath ??= normalizePath(
    fileURLToPath(import.meta.resolve(DOM_RUNTIME_PKG)),
  ))
}

export function isReactivityModuleId(
  moduleId: string,
  knownVendorByPath: ReadonlyMap<string, string>,
): boolean {
  if (VITE_ASSET_QUERY_RE.test(moduleId)) return false
  const cleanId = cleanModuleId(moduleId)
  const runtimeEntry = cleanModuleId(getReactivityRuntimePath())
  if (cleanId === runtimeEntry) return true
  if (
    path.posix.dirname(cleanId) === path.posix.dirname(runtimeEntry) &&
    /^reactivity-[A-Za-z0-9_-]+\.js$/.test(path.posix.basename(cleanId))
  ) {
    return true
  }
  const known = knownVendorByPath.get(cleanId)
  return known === 'reactivity' || known === REACTIVITY_PKG
}

export function isDomRuntimeModuleId(
  moduleId: string,
  knownVendorByPath: ReadonlyMap<string, string>,
): boolean {
  if (VITE_ASSET_QUERY_RE.test(moduleId)) return false
  const cleanId = cleanModuleId(moduleId)
  const runtimeEntry = cleanModuleId(getDomRuntimePath())
  if (cleanId === runtimeEntry) return true
  if (
    path.posix.dirname(cleanId) === path.posix.dirname(runtimeEntry) &&
    /^dom-[A-Za-z0-9_-]+\.js$/.test(path.posix.basename(cleanId))
  ) {
    return true
  }
  const known = knownVendorByPath.get(cleanId)
  return known === 'dom' || known === DOM_RUNTIME_PKG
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

export function resolveFrameworkRuntimeRedirect(
  id: string,
  importer: string | undefined,
  isSsr?: boolean,
): { target: string; vendorKey: 'reactivity' | 'dom' } | null {
  if (id === DOM_RUNTIME_PKG) {
    return { target: getDomRuntimePath(), vendorKey: 'dom' }
  }
  const reactivityTarget = resolveReactivityRedirect(id, importer, isSsr)
  if (reactivityTarget) {
    return { target: reactivityTarget, vendorKey: 'reactivity' }
  }
  return null
}
