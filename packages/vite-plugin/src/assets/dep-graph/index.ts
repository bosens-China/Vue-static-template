import path from 'node:path'
import { normalizeFsPath } from '../../path-utils.js'

export interface PageDependencyInput {
  entryFile?: string
  layouts?: readonly string[]
  usedFiles?: readonly string[]
  typeDependencyFiles?: readonly string[]
}

function normalizeDepPath(filePath: string): string {
  return normalizeFsPath(path.resolve(filePath))
}

function collectNormalizedDeps(deps: PageDependencyInput | Iterable<string>): Set<string> {
  const normalized = new Set<string>()
  const add = (filePath: string | undefined): void => {
    if (!filePath) return
    normalized.add(normalizeDepPath(filePath))
  }
  if (Symbol.iterator in deps) {
    for (const file of deps) add(file)
    return normalized
  }
  add(deps.entryFile)
  if (deps.layouts) {
    for (const file of deps.layouts) add(file)
  }
  if (deps.usedFiles) {
    for (const file of deps.usedFiles) add(file)
  }
  if (deps.typeDependencyFiles) {
    for (const file of deps.typeDependencyFiles) add(file)
  }
  return normalized
}

/**
 * Bidirectional file-to-route dependency index (`filePath <-> routeKey`) enabling
 * O(1) surgical dev invalidation whenever a component, layout, content page,
 * static data module, or type dependency changes.
 */
export class BuildDependencyGraph {
  private readonly routesByFile = new Map<string, Set<string>>()
  private readonly filesByRoute = new Map<string, Set<string>>()

  /** Number of tracked routes currently recorded in the dependency graph. */
  get size(): number {
    return this.filesByRoute.size
  }

  /** Record or replace the complete normalized dependency set for a compiled route. */
  recordPage(routeKey: string, deps: PageDependencyInput | Iterable<string>): void {
    this.removePage(routeKey)
    const nextFiles = collectNormalizedDeps(deps)
    if (nextFiles.size === 0) return

    this.filesByRoute.set(routeKey, nextFiles)
    for (const file of nextFiles) {
      let routes = this.routesByFile.get(file)
      if (!routes) {
        routes = new Set()
        this.routesByFile.set(file, routes)
      }
      routes.add(routeKey)
    }
  }

  /** Append extra normalized dependency files (e.g. transitive store modules) to a tracked route. */
  addPageFiles(routeKey: string, files: Iterable<string>): void {
    let routeFiles = this.filesByRoute.get(routeKey)
    for (const rawFile of files) {
      if (!rawFile) continue
      const file = normalizeDepPath(rawFile)
      if (!routeFiles) {
        routeFiles = new Set()
        this.filesByRoute.set(routeKey, routeFiles)
      }
      routeFiles.add(file)
      let routes = this.routesByFile.get(file)
      if (!routes) {
        routes = new Set()
        this.routesByFile.set(file, routes)
      }
      routes.add(routeKey)
    }
  }

  /** Remove a route and prune any reverse file entries that no longer have dependents. */
  removePage(routeKey: string): void {
    const prevFiles = this.filesByRoute.get(routeKey)
    if (!prevFiles) return

    for (const file of prevFiles) {
      const routes = this.routesByFile.get(file)
      if (!routes) continue
      routes.delete(routeKey)
      if (routes.size === 0) {
        this.routesByFile.delete(file)
      }
    }
    this.filesByRoute.delete(routeKey)
  }

  /** Return a fresh Set of route keys that depend on `changedFile`. */
  getAffectedRoutes(changedFile: string): Set<string> {
    const routes = this.routesByFile.get(normalizeDepPath(changedFile))
    return routes ? new Set(routes) : new Set()
  }

  /** Check whether `filePath` is currently tracked as a dependency of any cached route. */
  hasFile(filePath: string): boolean {
    return this.routesByFile.has(normalizeDepPath(filePath))
  }

  /** Return a fresh Set of normalized file paths recorded for `routeKey`. */
  getPageDependencies(routeKey: string): Set<string> {
    const files = this.filesByRoute.get(routeKey)
    return files ? new Set(files) : new Set()
  }

  clear(): void {
    this.routesByFile.clear()
    this.filesByRoute.clear()
  }
}
