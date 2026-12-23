import {
  _onScopeDispose,
  onWatcherCleanup,
  watchEffect,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveTarget, type MaybeRefOrGetter } from '../types.js'

export type ResizeObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseResizeObserverOptions {
  box?: ResizeObserverBoxOptions
}

export function useResizeObserver(
  target: ResizeObserverTarget,
  callback: ResizeObserverCallback,
  options?: UseResizeObserverOptions,
): WatchStopHandle {
  if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') {
    return () => {}
  }

  const stop = watchEffect(() => {
    const raw = resolveTarget(target)
    const elements = (Array.isArray(raw) ? raw : [raw]).filter((el): el is Element => el != null)
    if (elements.length === 0) return

    const observer = new ResizeObserver(callback)
    for (const el of elements) {
      if (options) {
        observer.observe(el, options)
      } else {
        observer.observe(el)
      }
    }

    onWatcherCleanup(() => {
      observer.disconnect()
    })
  })

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)
  return stop
}
