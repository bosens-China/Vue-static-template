import path from 'node:path'
import { isRunnableDevEnvironment, type ViteDevServer } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
import type { SiteCompileSession } from '../helpers/site-session.js'

const CONTENT_LISTING_HELPER_RE =
  /(?:@vue-static-template\/markdown(?:\/|$)|\/packages\/markdown\/(?:src|dist)\/)/i

interface SsrGraphNodeLike {
  id?: string | null
  file?: string | null
  importers?: ReadonlySet<SsrGraphNodeLike>
}

export function getSsrCandidatePaths(rawFile: string): string[] {
  const resolved = path.resolve(rawFile)
  const posix = resolved.replace(/\\/g, '/')
  const upperPosix = /^[a-z]:\//.test(posix) ? `${posix[0]!.toUpperCase()}${posix.slice(1)}` : posix
  const lowerPosix = normalizeFsPath(resolved)
  return Array.from(new Set([rawFile, posix, upperPosix, lowerPosix, resolved]))
}

function walkImporterClosure(seeds: readonly SsrGraphNodeLike[], out: Set<string>): void {
  const visited = new Set<SsrGraphNodeLike>()
  const queue: SsrGraphNodeLike[] = []
  for (const seed of seeds) {
    if (!visited.has(seed)) {
      visited.add(seed)
      queue.push(seed)
    }
  }
  while (queue.length > 0) {
    const node = queue.pop()!
    if (node.file) {
      out.add(normalizeFsPath(path.resolve(node.file)))
    }
    if (!node.importers) continue
    for (const importer of node.importers) {
      if (!visited.has(importer)) {
        visited.add(importer)
        queue.push(importer)
      }
    }
  }
}

/**
 * Collect normalized file paths for `rawFile` and all transitive importers tracked in
 * Vite's SSR environment module graph / evaluated modules.
 */
export function collectSsrTransitiveFiles(server: ViteDevServer, rawFile: string): Set<string> {
  const ssrEnv = server.environments?.ssr
  const files = new Set<string>()
  if (!ssrEnv) return files

  const seeds: SsrGraphNodeLike[] = []
  for (const candidate of getSsrCandidatePaths(rawFile)) {
    const graphMods = ssrEnv.moduleGraph.getModulesByFile(candidate)
    if (graphMods) {
      for (const mod of graphMods) seeds.push(mod as SsrGraphNodeLike)
    }
    if (isRunnableDevEnvironment(ssrEnv)) {
      const evalMods = ssrEnv.runner.evaluatedModules.getModulesByFile(candidate)
      if (evalMods && evalMods.size > 0) {
        files.add(normalizeFsPath(path.resolve(rawFile)))
      }
    }
  }

  walkImporterClosure(seeds, files)
  return files
}

/**
 * Find SSR modules (and their transitive importers) that depend on content-directory
 * listing helpers such as `@vue-static-template/markdown/content` (`getPages()`),
 * so editing a content file invalidates only listing data modules and their dependent routes.
 */
export function collectContentListingSsrImporters(server: ViteDevServer): Set<string> {
  const ssrEnv = server.environments?.ssr
  const files = new Set<string>()
  if (!ssrEnv) return files

  const seeds: SsrGraphNodeLike[] = []
  for (const mod of ssrEnv.moduleGraph.idToModuleMap.values()) {
    const id = mod.id ? normalizeFsPath(mod.id) : ''
    const file = mod.file ? normalizeFsPath(mod.file) : ''
    if (CONTENT_LISTING_HELPER_RE.test(id) || CONTENT_LISTING_HELPER_RE.test(file)) {
      seeds.push(mod as SsrGraphNodeLike)
    }
  }
  walkImporterClosure(seeds, files)

  // An installed helper package is externalized: it only shows up among the runner's modules.
  if (isRunnableDevEnvironment(ssrEnv)) {
    const { idToModuleMap } = ssrEnv.runner.evaluatedModules
    const queue = Array.from(idToModuleMap.values()).filter(
      (mod) =>
        CONTENT_LISTING_HELPER_RE.test(normalizeFsPath(mod.id)) ||
        CONTENT_LISTING_HELPER_RE.test(normalizeFsPath(mod.file)),
    )
    const visited = new Set(queue)
    for (const mod of queue) {
      if (mod.file) files.add(normalizeFsPath(path.resolve(mod.file)))
      for (const importerId of mod.importers) {
        const importer = idToModuleMap.get(importerId)
        if (importer && !visited.has(importer)) {
          visited.add(importer)
          queue.push(importer)
        }
      }
    }
  }
  return files
}

export function hasEvaluatedSsrModules(server: ViteDevServer): boolean {
  const ssrEnv = server.environments?.ssr
  if (!ssrEnv) return false
  if (isRunnableDevEnvironment(ssrEnv) && ssrEnv.runner.evaluatedModules.idToModuleMap.size > 0) {
    return true
  }
  return ssrEnv.moduleGraph.idToModuleMap.size > 0
}

/**
 * Surgically invalidate specific files in Vite's SSR module graph and ModuleRunner
 * evaluatedModules cache without wiping unrelated SSR modules.
 */
export function invalidateSsrFiles(server: ViteDevServer, files: Iterable<string>): void {
  const ssrEnv = server.environments?.ssr
  if (!ssrEnv) return
  for (const rawFile of files) {
    for (const candidate of getSsrCandidatePaths(rawFile)) {
      const graphMods = ssrEnv.moduleGraph.getModulesByFile(candidate)
      if (graphMods) {
        for (const mod of graphMods) {
          ssrEnv.moduleGraph.invalidateModule(mod)
        }
      }
      if (isRunnableDevEnvironment(ssrEnv)) {
        const evalMods = ssrEnv.runner.evaluatedModules.getModulesByFile(candidate)
        if (evalMods) {
          for (const mod of evalMods) {
            ssrEnv.runner.evaluatedModules.invalidateModule(mod)
          }
        }
      }
    }
  }
}

export function isInsidePagesRoot(normalizedFile: string, pagesRoot: string): boolean {
  const normRoot = normalizeFsPath(path.resolve(pagesRoot)).replace(/\/+$/, '')
  return normalizedFile.startsWith(`${normRoot}/`)
}

export function isStructuralRouteOrEndpointFile(
  normalizedFile: string,
  pagesRoot: string,
): boolean {
  if (!isInsidePagesRoot(normalizedFile, pagesRoot)) return false
  return /\.paths\.(?:ts|js|json)$/i.test(normalizedFile) || /\.(?:ts|mts)$/i.test(normalizedFile)
}

export function collectCachedAffectedRoutes(
  session: SiteCompileSession,
  files: Iterable<string>,
  includeAllCached = false,
): Set<string> {
  const affected = new Set<string>()
  if (includeAllCached) {
    for (const key of session.cachedPages.keys()) affected.add(key)
    return affected
  }
  for (const file of files) {
    for (const routeKey of session.depGraph.getAffectedRoutes(file)) {
      if (session.cachedPages.has(routeKey)) {
        affected.add(routeKey)
      }
    }
  }
  return affected
}

/**
 * Surgically invalidate affected cached routes for non-`.vue`, non-`.css` edits
 * (e.g. `.md` content files, `.ts` static data modules, `.json`, `.d.ts`).
 * Falls back to `invalidateDev()` / `invalidatePagesOnly()` for untracked files or
 * structural SSR importers.
 */
export function invalidateNonSfcDevChange(params: {
  normalizedFile: string
  pagesRoot: string
  ssrTransitiveFiles: ReadonlySet<string>
  session: SiteCompileSession
  server: ViteDevServer
}): void {
  const { normalizedFile, pagesRoot, ssrTransitiveFiles, session, server } = params
  session.resetStaticFiles()
  const ssrFilesToInvalidate = new Set<string>(ssrTransitiveFiles)
  const isContentFile = isInsidePagesRoot(normalizedFile, pagesRoot)

  if (isContentFile) {
    const listingImporters = collectContentListingSsrImporters(server)
    for (const imp of listingImporters) {
      if (isStructuralRouteOrEndpointFile(imp, pagesRoot)) {
        session.invalidateDev(server)
        return
      }
      ssrFilesToInvalidate.add(imp)
    }
  }

  const affectedRouteKeys = collectCachedAffectedRoutes(session, [
    normalizedFile,
    ...ssrFilesToInvalidate,
  ])
  if (affectedRouteKeys.size > 0) {
    if (ssrFilesToInvalidate.size > 0) {
      invalidateSsrFiles(server, ssrFilesToInvalidate)
    }
    session.evictDevPages(affectedRouteKeys, normalizedFile, server, ssrFilesToInvalidate)
    return
  }

  if (
    ssrTransitiveFiles.size > 0 ||
    ssrFilesToInvalidate.size > 0 ||
    (isContentFile && hasEvaluatedSsrModules(server))
  ) {
    session.invalidateDev(server)
  } else {
    session.invalidatePagesOnly(server)
  }
}
