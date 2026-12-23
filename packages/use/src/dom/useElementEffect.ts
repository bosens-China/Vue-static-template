import {
  onWatcherCleanup,
  watchEffect,
  type WatchEffectOptions,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveTarget, type MaybeRefOrGetter } from '../types.js'

export type ElementEffectTarget<T = Element> = MaybeRefOrGetter<T | null | undefined>
export type ElementEffectSetup<T = Element> = (el: T) => void | (() => void)

export function useElementEffect<T = Element>(
  target: ElementEffectTarget<T>,
  setup: ElementEffectSetup<T>,
  options?: WatchEffectOptions,
): WatchStopHandle {
  if (typeof window === 'undefined') return () => {}

  const stop = watchEffect((onCleanup) => {
    const el = resolveTarget(target)
    if (el == null) return
    const cleanup = setup(el)
    if (typeof cleanup === 'function') {
      onCleanup(cleanup)
    }
  }, options)

  onWatcherCleanup(stop, true)
  return stop
}
