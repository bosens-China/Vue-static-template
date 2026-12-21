import path from 'node:path'
import type { ComponentIdentityRegistry } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import {
  isRunnableDevEnvironment,
  type HmrContext,
  type ResolvedConfig,
  type ViteDevServer,
} from 'vite'
import { UNO_CSS_FILE } from '../assets/build-bundle.js'
import { DEV_CSS_HMR_EVENT } from '../assets/helpers/dev-css.js'
import type { SiteCompileSession } from '../assets/helpers/site-session.js'
import { findUnoContext } from '../assets/unocss.js'
import { isPageStructureFile, isTrackedDevFile } from '../pages.js'
import { normalizeFsPath } from '../path-utils.js'
import type { CachedPageCompilation, ContentExtension, PageRoute } from '../types.js'

export interface SfcBlockSnapshot {
  nonStyleKey: string
  styleKey: string
}

export interface HmrStagingContext {
  pages: Map<string, CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
}

/**
 * Extract top-level SFC descriptor block signatures (`<script>`/`<template>`/custom vs `<style>`)
 * so Vite `handleHotUpdate` can classify `<template>`/`<script>` edits in O(1) without speculative
 * page recompilations, and recompile only affected visited routes on pure `<style>` edits.
 */
export function extractSfcBlockSnapshot(source: string): SfcBlockSnapshot {
  const nonStyleParts: string[] = []
  const styleParts: string[] = []
  let depth = 0
  let topBlock: { tag: string; openTagRaw: string; contentStart: number } | null = null

  const parser: Parser = new Parser(
    {
      onopentag(name) {
        if (depth === 0) {
          topBlock = {
            tag: name.toLowerCase(),
            openTagRaw: source.slice(parser.startIndex, parser.endIndex + 1),
            contentStart: parser.endIndex + 1,
          }
        }
        depth++
      },
      onclosetag(_name, isImplied) {
        depth = Math.max(0, depth - 1)
        if (depth === 0 && topBlock !== null) {
          const contentEnd = isImplied ? source.length : parser.startIndex
          const entry = `${topBlock.openTagRaw}\0${source.slice(topBlock.contentStart, contentEnd)}`
          if (topBlock.tag === 'style') {
            styleParts.push(entry)
          } else {
            nonStyleParts.push(entry)
          }
          topBlock = null
        }
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true },
  )
  parser.write(source)
  parser.end()

  return {
    nonStyleKey: nonStyleParts.join('\n\0\n'),
    styleKey: styleParts.join('\n\0\n'),
  }
}

function isPageAffectedByFile(page: CachedPageCompilation, normalizedFile: string): boolean {
  const target = normalizeFsPath(path.resolve(normalizedFile))
  return (
    normalizeFsPath(path.resolve(page.route.entryFile)) === target ||
    page.route.layouts.some((layout) => normalizeFsPath(path.resolve(layout)) === target) ||
    page.result.usedFiles.some((used) => normalizeFsPath(path.resolve(used)) === target)
  )
}

function isTrackedInSsrEnvironment(server: ViteDevServer, rawFile: string): boolean {
  const ssrEnv = server.environments?.ssr
  if (!ssrEnv) return false
  const resolved = path.resolve(rawFile)
  const posix = resolved.replace(/\\/g, '/')
  const upperPosix = /^[a-z]:\//.test(posix) ? `${posix[0]!.toUpperCase()}${posix.slice(1)}` : posix
  const lowerPosix = normalizeFsPath(resolved)
  for (const candidate of new Set([rawFile, posix, upperPosix, lowerPosix, resolved])) {
    const graphMods = ssrEnv.moduleGraph.getModulesByFile(candidate)
    if (graphMods && graphMods.size > 0) return true
    if (isRunnableDevEnvironment(ssrEnv)) {
      const evalMods = ssrEnv.runner.evaluatedModules.getModulesByFile(candidate)
      if (evalMods && evalMods.size > 0) return true
    }
  }
  return false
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
  compileRoute: (route: PageRoute, staging?: HmrStagingContext) => Promise<CachedPageCompilation>
}): Promise<[] | undefined> {
  const { ctx, resolvedConfig, pagesRoot, devPrefix, session, compileRoute } = params
  const normalizedFile = normalizeFsPath(path.resolve(ctx.file))
  const isSsrTracked = isTrackedInSsrEnvironment(ctx.server, ctx.file)
  if (
    !isSsrTracked &&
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

  const isVue = normalizedFile.endsWith('.vue')
  const isCss = normalizedFile.endsWith('.css')
  if (!isVue && !isCss) {
    session.invalidateDev(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  if (session.cachedPages.size === 0) {
    session.invalidatePagesOnly(ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const wasCssDep = Array.from(session.devCssDeps).some(
    (dep) => normalizeFsPath(path.resolve(dep)) === normalizedFile,
  )
  const previousPages = Array.from(session.cachedPages.values())
  const affectedPages = previousPages.filter(
    (page) => wasCssDep || isPageAffectedByFile(page, normalizedFile),
  )
  if (affectedPages.length === 0) {
    session.evictDevFile(normalizedFile)
    return []
  }

  const affectedRouteKeys = new Set(affectedPages.map((p) => p.route.htmlFileName))

  let nextVueSnapshot: SfcBlockSnapshot | null = null
  if (isVue) {
    try {
      nextVueSnapshot = extractSfcBlockSnapshot(await ctx.read())
    } catch {
      nextVueSnapshot = null
    }
    const prevSnapshot = session.devSfcSnapshots.get(normalizedFile)
    if (nextVueSnapshot && prevSnapshot) {
      if (
        prevSnapshot.nonStyleKey === nextVueSnapshot.nonStyleKey &&
        prevSnapshot.styleKey === nextVueSnapshot.styleKey
      ) {
        return []
      }
      if (prevSnapshot.nonStyleKey !== nextVueSnapshot.nonStyleKey) {
        session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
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
  } catch {
    session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  const pureCssOnly = affectedPages.every((prev, i) =>
    isPureCssChange(prev, recompiledAffected[i]!),
  )
  if (!pureCssOnly) {
    session.evictDevPages(affectedRouteKeys, normalizedFile, ctx.server)
    ctx.server.ws.send({ type: 'full-reload' })
    return []
  }

  for (const item of recompiledAffected) {
    session.cachedPages.set(item.route.htmlFileName, item)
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
  if (isStructure || isTrackedInSsrEnvironment(server, changedFile)) {
    if (isStructure) params.onPageStructureChange?.()
    session.invalidateDev(server)
    server.ws.send({ type: 'full-reload' })
    return
  }
  const isVueOrCss = normalizedFile.endsWith('.vue') || normalizedFile.endsWith('.css')
  if (
    !isVueOrCss &&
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
  const affectedRouteKeys = new Set<string>()
  for (const page of session.cachedPages.values()) {
    if (wasCssDep || isPageAffectedByFile(page, normalizedFile)) {
      affectedRouteKeys.add(page.route.htmlFileName)
    }
  }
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
