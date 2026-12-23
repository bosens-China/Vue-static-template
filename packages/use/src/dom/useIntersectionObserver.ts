import {
  _onScopeDispose,
  onWatcherCleanup,
  watchEffect,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveTarget, type MaybeRefOrGetter } from '../types.js'

export type IntersectionObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseIntersectionObserverOptions {
  root?: MaybeRefOrGetter<Element | Document | null | undefined>
  rootMargin?: string
  threshold?: number | number[]
}

export function useIntersectionObserver(
  target: IntersectionObserverTarget,
  callback: IntersectionObserverCallback,
  options?: UseIntersectionObserverOptions,
): WatchStopHandle {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return () => {}
  }

  const stop = watchEffect(() => {
    const raw = resolveTarget(target)
    const elements = (Array.isArray(raw) ? raw : [raw]).filter((el): el is Element => el != null)
    const root = options?.root !== undefined ? resolveTarget(options.root) : undefined
    if (elements.length === 0) return

    const init: IntersectionObserverInit = {}
    if (root !== undefined) init.root = root
    if (options?.rootMargin !== undefined) init.rootMargin = options.rootMargin
    if (options?.threshold !== undefined) init.threshold = options.threshold

    const observer = new IntersectionObserver(callback, init)
    for (const el of elements) {
      observer.observe(el)
    }

    onWatcherCleanup(() => {
      observer.disconnect()
    })
  })

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)
  return stop
}
