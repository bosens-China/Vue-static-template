import type { ComponentIdentityRegistry } from '@vue-static-template/core'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
import { recompileCollidingRoutes } from '../helpers/component-styles.js'

export const DEFAULT_BUILD_CONCURRENCY = 8

/**
 * Execute an async mapper over `items` with a bounded worker pool while preserving
 * exact output ordering (`results[i]` corresponds to `items[i]`).
 * Stops dispatching new items immediately on the first error and rethrows the
 * lowest-index failure with its original error instance intact.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return []
  const concurrency = Math.max(1, Math.min(Math.floor(limit) || 1, items.length))
  const results = new Array<R>(items.length)
  let nextIndex = 0
  let hasError = false
  let firstError: unknown
  let firstErrorIndex = Number.POSITIVE_INFINITY

  const runWorker = async (): Promise<void> => {
    while (!hasError) {
      const currentIndex = nextIndex++
      if (currentIndex >= items.length) return
      try {
        results[currentIndex] = await worker(items[currentIndex]!, currentIndex)
      } catch (err) {
        hasError = true
        if (currentIndex < firstErrorIndex) {
          firstErrorIndex = currentIndex
          firstError = err
        }
        return
      }
    }
  }

  const workers: Array<Promise<void>> = []
  for (let i = 0; i < concurrency; i++) {
    workers.push(runWorker())
  }
  await Promise.all(workers)
  if (hasError) throw firstError
  return results
}

/**
 * Compile all scanned routes using a bounded worker pool while preserving exact
 * `compiledList[i]` order, then run deterministic cross-page identity canonicalization
 * and recompile any colliding routes before post-processing.
 */
export async function compileRoutesBounded(params: {
  routes: readonly PageRoute[]
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
  concurrency?: number
}): Promise<CachedPageCompilation[]> {
  const limit = params.concurrency ?? DEFAULT_BUILD_CONCURRENCY
  const compiledList = await mapWithConcurrency(params.routes, limit, (route) =>
    params.compileRoute(route),
  )
  if (params.identityRegistry) {
    const changedFiles = params.identityRegistry.canonicalizeCollisions()
    if (changedFiles.size > 0) {
      await recompileCollidingRoutes(compiledList, changedFiles, params.compileRoute, limit)
    }
  }
  return compiledList
}
