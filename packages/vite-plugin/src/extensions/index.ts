import path from 'node:path'
import { isStaticAssetPath } from '@vue-static-template/core'
import type { ViteDevServer } from 'vite'
import type { SiteCompileSession } from '../assets/helpers/site-session.js'
import { isPageStructureFile } from '../pages.js'
import { normalizeFsPath } from '../path-utils.js'
import { syncProjectRoutesDts } from '../routing/routes-dts.js'
import type {
  ContentExtension,
  ContentExtensionConfigContext,
  VueStaticPluginOptions,
} from '../types.js'

export function buildExtensionMap(
  extensions?: readonly ContentExtension[],
): Map<string, ContentExtension> {
  const entries: Array<[string, ContentExtension]> = []
  if (!extensions) return new Map()
  for (const extHandler of extensions) {
    for (const rawExt of extHandler.extensions) {
      const normalized = rawExt.startsWith('.') ? rawExt.toLowerCase() : `.${rawExt.toLowerCase()}`
      entries.push([normalized, extHandler])
    }
  }
  entries.sort((a, b) => b[0].length - a[0].length)
  return new Map(entries)
}

export function findContentExtension(
  filePath: string,
  extMap: ReadonlyMap<string, ContentExtension>,
): { ext: string; handler: ContentExtension } | null {
  if (extMap.size === 0) return null
  const lower = filePath.toLowerCase()
  let best: { ext: string; handler: ContentExtension } | null = null
  for (const [ext, handler] of extMap) {
    if (lower.endsWith(ext) && (!best || ext.length > best.ext.length)) {
      best = { ext, handler }
    }
  }
  return best
}

export function notifyExtensionsConfigured(
  extensions: readonly ContentExtension[] | undefined,
  ctx: ContentExtensionConfigContext,
): void {
  if (!extensions) return
  for (const ext of extensions) {
    ext.configure?.(ctx)
  }
}

export function wrapWithExtensionContexts<T>(
  extensions: readonly ContentExtension[] | undefined,
  ctx: ContentExtensionConfigContext,
  fn: () => T,
): T {
  if (!extensions?.length) return fn()
  let wrapped = fn
  for (let i = extensions.length - 1; i >= 0; i--) {
    const ext = extensions[i]!
    if (ext.runWithContext) {
      const next = wrapped
      wrapped = () => ext.runWithContext!(ctx, next)
    }
  }
  return wrapped()
}

export function syncRoutesAndExtensions(
  ctx: ContentExtensionConfigContext,
  options: VueStaticPluginOptions,
): Set<string> {
  const { indexRoutes } = syncProjectRoutesDts({
    root: ctx.root,
    pagesDirOption: ctx.pagesDir,
    extensions: options.extensions,
    locales: ctx.i18n?.locales,
    write: options.writeRoutesDts,
  })
  notifyExtensionsConfigured(options.extensions, ctx)
  return indexRoutes
}

export function createExtensionContext<T>(
  options: VueStaticPluginOptions,
  getCtx: () => ContentExtensionConfigContext,
  load: (filePath: string) => T,
): { syncRoutes: () => Set<string>; loadModule: (filePath: string) => T } {
  return {
    syncRoutes: () => syncRoutesAndExtensions(getCtx(), options),
    loadModule: (filePath) =>
      wrapWithExtensionContexts(options.extensions, getCtx(), () => load(filePath)),
  }
}

export function handleDevFileAdded(params: {
  changedFile: string
  pagesRoot: string
  session: SiteCompileSession
  server: ViteDevServer
  extensions?: readonly ContentExtension[]
  onPageStructureChange?: () => void
}): void {
  const normFile = normalizeFsPath(path.resolve(params.changedFile))
  if (isPageStructureFile(normFile, params.pagesRoot, params.extensions)) {
    params.onPageStructureChange?.()
    params.session.invalidateDev(params.server)
    params.server.ws.send({ type: 'full-reload' })
  } else if (params.session.cachedPages.size > 0 && isStaticAssetPath(normFile)) {
    params.session.invalidatePagesOnly(params.server)
    params.server.ws.send({ type: 'full-reload' })
  } else {
    params.session.resetResolver()
  }
}
