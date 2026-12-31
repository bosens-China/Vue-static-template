import path from 'node:path'
import { VueStaticCompileError, type ComponentIdentityRegistry } from '@vue-static-template/core'
import type { HmrContext, ResolvedConfig, ViteDevServer } from 'vite'
import { UNO_CSS_FILE } from '../assets/build-bundle.js'
import {
  collectCachedAffectedRoutes,
  collectSsrTransitiveFiles,
  invalidateNonSfcDevChange,
  isInsidePagesRoot,
  isStructuralRouteOrEndpointFile,
} from '../assets/dep-graph/ssr-graph.js'
import { DEV_CSS_HMR_EVENT } from '../assets/helpers/dev-css.js'
import type { SiteCompileSession } from '../assets/helpers/site-session.js'
import { findUnoContext } from '../assets/unocss.js'
import { isPageStructureFile, isTrackedDevFile } from '../pages.js'
import { normalizeFsPath } from '../path-utils.js'
import {
  checkVueEditForOverlay,
  clearDevOverlayError,
  emitDevCompileErrorOverlay,
  hasDevOverlayError,
} from './diagnostics/index.js'
import type {
  CachedPageCompilation,
  ContentExtension,
  PageRoute,
  VueStaticPluginOptions,
} from '../types.js'

import { extractSfcBlockSnapshot, type SfcBlockSnapshot } from './sfc-snapshot.js'

export { extractSfcBlockSnapshot, type SfcBlockSnapshot }

export interface HmrStagingContext {
  pages: Map<string, CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
}

function nonEmptyStyleFileNames(page: CachedPageCompilation): string[] {
  return page.result.styles.filter((s) => s.code.trim().length > 0).map((s) => s.fileName)
}

function isPureCssChange(prev: CachedPageCompilation, next: CachedPageCompilation): boolean {
  if (prev.result.html !== next.result.html) return false
  if (JSON.stringify(prev.result.meta ?? null) !== JSON.stringify(next.result.meta ?? null)) {
    return false
  }
  if (prev.result.scripts.length !== next.result.scripts.length) return false
  for (let i = 0; i < prev.result.scripts.length; i++) {
    const a = prev.result.scripts[i]!
    const b = next.result.scripts[i]!
    if (a.fileName !== b.fileName || a.code !== b.code) return false
  }
  const prevStyles = nonEmptyStyleFileNames(prev)
  const nextStyles = nonEmptyStyleFileNames(next)
  return prevStyles.length === nextStyles.length && prevStyles.every((n, i) => n === nextStyles[i])
}

export async function handleDevHotUpdate(params: {
  ctx: HmrContext
  resolvedConfig: ResolvedConfig
  pagesRoot: string
  devPrefix: string
  session: SiteCompileSession
  pluginOptions?: VueStaticPluginOptions
  compileRoute: (route: PageRoute, staging?: HmrStagingContext) => Promise<CachedPageCompilation>
}): Promise<[] | undefined> {
  const { ctx, resolvedConfig, pagesRoot, devPrefix, session, pluginOptions, compileRoute } = params
  const normalizedFile = normalizeFsPath(path.resolve(ctx.file))
  const ssrTransitiveFiles = collectSsrTransitiveFiles(ctx.server, ctx.file)
  const isSsrTracked = ssrTransitiveFiles.size > 0
  const isInDepGraph = session.depGraph.hasFile(normalizedFile)
  const wasCssDep = Array.from(session.devCssDeps).some(
    (dep) => normalizeFsPath(path.resolve(dep)) === normalizedFile,
  )
  if (
    !hasDevOverlayError(ctx.server, normalizedFile) &&
    !isSsrTracked &&
    !isInDepGraph &&
    !wasCssDep &&
    !isTrackedDevFile(
      normalizedFile,
      resolvedConfig.root,
      pagesRoot,
      session.cachedPages.values(),
      session.devCssDeps,
    )
  ) {
    return undefined
  }

  const hitsStructuralSsr =
    isStructuralRouteOrEndpointFile(normalizedFile, pagesRoot) ||
    Array.from(ssrTransitiveFiles).some((f) => isStructuralRouteOrEndpointFile(f, pagesRoot))
  if (hitsStructuralSsr) {
    session.invalidateDev(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const indexHtmlPath = normalizeFsPath(path.resolve(resolvedConfig.root, 'index.html'))
  if (normalizedFile === indexHtmlPath) {
    session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const isVue = normalizedFile.endsWith('.vue')
  const isCss = normalizedFile.endsWith('.css')
  if (!isVue && !isCss) {
    clearDevOverlayError(ctx.server, normalizedFile)
    invalidateNonSfcDevChange({
      normalizedFile,
      pagesRoot,
      ssrTransitiveFiles,
      session,
      server: ctx.server,
    })
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  let nextVueSource: string | null = null
  let overlayRecovered = false
  if (isVue) {
    try {
      nextVueSource = await ctx.read()
    } catch {
      nextVueSource = null
    }
    if (nextVueSource !== null && nextVueSource.trim().length > 0) {
      const check = checkVueEditForOverlay({
        server: ctx.server,
        resolvedConfig,
        pluginOptions,
        file: normalizedFile,
        source: nextVueSource,
      })
      if (check.hasErrors) {
        const affected = collectCachedAffectedRoutes(session, [normalizedFile], wasCssDep)
        if (affected.size > 0) session.evictDevPages(affected, normalizedFile, ctx.server)
        else session.invalidatePagesOnly(ctx.server)
        return []
      }
      overlayRecovered = check.recovered
    }
  }

  const shouldInvalidateI18nRoutes = Boolean(
    pluginOptions?.i18n && isVue && isInsidePagesRoot(normalizedFile, pagesRoot),
  )

  if (session.cachedPages.size === 0) {
    if (shouldInvalidateI18nRoutes) session.invalidateDev(ctx.server)
    else session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const previousPages = Array.from(session.cachedPages.values())
  const affectedRouteKeys = collectCachedAffectedRoutes(session, [normalizedFile], wasCssDep)
  if (affectedRouteKeys.size === 0) {
    if (shouldInvalidateI18nRoutes) session.invalidateDev(ctx.server)
    else session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }
  const affectedPages = previousPages.filter((page) =>
    affectedRouteKeys.has(page.route.htmlFileName),
  )

  let nextVueSnapshot: SfcBlockSnapshot | null = null
  if (isVue) {
    nextVueSnapshot = nextVueSource !== null ? extractSfcBlockSnapshot(nextVueSource) : null
    const prevSnapshot = session.devSfcSnapshots.get(normalizedFile)
    if (nextVueSnapshot && prevSnapshot) {
      if (
        prevSnapshot.nonStyleKey === nextVueSnapshot.nonStyleKey &&
        prevSnapshot.styleKey === nextVueSnapshot.styleKey
      ) {
        if (overlayRecovered) ctx.server.ws.send({ type: 'full-reload' })
        return []
      }
      if (prevSnapshot.nonStyleKey !== nextVueSnapshot.nonStyleKey || overlayRecovered) {
        if (pluginOptions?.i18n && isInsidePagesRoot(normalizedFile, pagesRoot)) {
          session.invalidateDev(ctx.server)
        } else {
          session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
        }
        ctx.server.ws.send({ type: 'full-reload' })
        return []
      }
    }
  }

  session.evictDevFile(normalizedFile)
  const stagedPages = new Map<string, CachedPageCompilation>()
  for (const prev of previousPages) {
    if (!affectedRouteKeys.has(prev.route.htmlFileName)) {
      stagedPages.set(prev.route.htmlFileName, prev)
    }
  }

  const recompiledAffected: CachedPageCompilation[] = []
  try {
    for (const prev of affectedPages) {
      recompiledAffected.push(
        await compileRoute(prev.route, {
          pages: stagedPages,
          identityRegistry: session.identityRegistry ?? undefined,
        }),
      )
    }
  } catch (err) {
    session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
    if (err instanceof VueStaticCompileError) {
      emitDevCompileErrorOverlay({
        server: ctx.server,
        resolvedConfig,
        pluginOptions,
        diagnostic: err.diagnostic,
        file: normalizedFile,
        source: nextVueSource ?? undefined,
      })
      return []
    }
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }
  if (overlayRecovered) clearDevOverlayError(ctx.server, normalizedFile)

  const pureCssOnly = affectedPages.every((prev, i) =>
    isPureCssChange(prev, recompiledAffected[i]!),
  )
  if (!pureCssOnly) {
    if (shouldInvalidateI18nRoutes) session.invalidateDev(ctx.server)
    else session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  for (const item of recompiledAffected) {
    session.cachedPages.set(item.route.htmlFileName, item)
    session.recordPageDependencies(item)
  }
  if (isVue && nextVueSnapshot) {
    session.devSfcSnapshots.set(normalizedFile, nextVueSnapshot)
  }

  const devBase = resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'
  const devPrefixHref = `${devBase}${devPrefix.slice(1)}`
  const changedPaths = new Set<string>()
  for (let i = 0; i < affectedPages.length; i++) {
    const prev = affectedPages[i]!
    const next = recompiledAffected[i]!
    const prevCodeByName = new Map(prev.result.styles.map((s) => [s.fileName, s.code]))
    for (const style of next.result.styles) {
      if (style.code.trim().length === 0) continue
      if (wasCssDep || prevCodeByName.get(style.fileName) !== style.code) {
        changedPaths.add(`${devPrefixHref}${style.fileName}`)
      }
    }
  }
  if (changedPaths.size === 0) {
    for (const next of recompiledAffected) {
      for (const fileName of nonEmptyStyleFileNames(next)) {
        changedPaths.add(`${devPrefixHref}${fileName}`)
      }
    }
  }
  if (findUnoContext(resolvedConfig)) {
    changedPaths.add(`${devPrefixHref}${UNO_CSS_FILE}`)
  }

  ctx.server.ws.send({
    type: 'custom',
    event: DEV_CSS_HMR_EVENT,
    data: { paths: Array.from(changedPaths), t: Date.now() },
  })
  return []
}

export function handleDevFileUnlink(params: {
  changedFile: string
  resolvedConfig: ResolvedConfig
  pagesRoot: string
  session: SiteCompileSession
  server: ViteDevServer
  extensions?: readonly ContentExtension[]
  onPageStructureChange?: () => void
}): void {
  const { changedFile, resolvedConfig, pagesRoot, session, server, extensions } = params
  const normalizedFile = normalizeFsPath(path.resolve(changedFile))
  const isStructure = isPageStructureFile(normalizedFile, pagesRoot, extensions)
  const ssrTransitive = collectSsrTransitiveFiles(server, changedFile)
  if (isStructure || ssrTransitive.size > 0) {
    if (isStructure) params.onPageStructureChange?.()
    session.invalidateDev(server)
    server.ws.send({ type: 'full-reload' })
    return
  }
  const isVueOrCss = normalizedFile.endsWith('.vue') || normalizedFile.endsWith('.css')
  if (
    !isVueOrCss &&
    !session.depGraph.hasFile(normalizedFile) &&
    isTrackedDevFile(
      normalizedFile,
      resolvedConfig.root,
      pagesRoot,
      session.cachedPages.values(),
      session.devCssDeps,
    )
  ) {
    session.invalidateDev(server)
    server.ws.send({ type: 'full-reload' })
    return
  }
  const wasCssDep = Array.from(session.devCssDeps).some(
    (dep) => normalizeFsPath(path.resolve(dep)) === normalizedFile,
  )
  const affectedRouteKeys = collectCachedAffectedRoutes(session, [normalizedFile], wasCssDep)
  if (affectedRouteKeys.size > 0) {
    session.evictDevPages(affectedRouteKeys, normalizedFile, server)
    server.ws.send({ type: 'full-reload' })
  } else {
    session.evictDevFile(normalizedFile)
  }
}

export function attachDevFileWatchers(params: {
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  getPagesRoot: () => string
  session: SiteCompileSession
  extensions?: readonly ContentExtension[]
  onPageStructureChange: () => void
  onFileAdded: (p: {
    changedFile: string
    pagesRoot: string
    session: SiteCompileSession
    server: ViteDevServer
    extensions?: readonly ContentExtension[]
    onPageStructureChange?: () => void
  }) => void
}): void {
  const { server, resolvedConfig, getPagesRoot, session, extensions, onPageStructureChange } =
    params
  server.watcher.on('add', (changedFile: string) =>
    params.onFileAdded({
      changedFile,
      pagesRoot: getPagesRoot(),
      session,
      server,
      extensions,
      onPageStructureChange,
    }),
  )
  server.watcher.on('unlink', (changedFile: string) =>
    handleDevFileUnlink({
      changedFile,
      resolvedConfig,
      pagesRoot: getPagesRoot(),
      session,
      server,
      extensions,
      onPageStructureChange,
    }),
  )
}
