import {
  _onScopeDispose,
  computed,
  onWatcherCleanup,
  shallowRef,
  watch,
  type ComputedRef,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveValue, type MaybeRefOrGetter } from '../types.js'

export interface UseDebounceOptions {
  maxWait?: MaybeRefOrGetter<number>
}

export interface UseDebounceReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}

export function useDebounce<T>(
  source: MaybeRefOrGetter<T>,
  delay: MaybeRefOrGetter<number> = 200,
  options?: UseDebounceOptions,
): UseDebounceReturn<T> {
  const debounced = shallowRef<T>(resolveValue(source))
  let latest: T = debounced.value
  let delayTimer: ReturnType<typeof setTimeout> | undefined
  let maxTimer: ReturnType<typeof setTimeout> | undefined

  const clearTimers = (): void => {
    if (delayTimer !== undefined) {
      clearTimeout(delayTimer)
      delayTimer = undefined
    }
    if (maxTimer !== undefined) {
      clearTimeout(maxTimer)
      maxTimer = undefined
    }
  }

  const flush = (): void => {
    clearTimers()
    debounced.value = latest
  }

  const stopWatch = watch(
    () => resolveValue(source),
    (next) => {
      latest = next
      const ms = Math.max(0, resolveValue(delay))
      if (ms <= 0) {
        flush()
        return
      }

      if (delayTimer !== undefined) {
        clearTimeout(delayTimer)
      }
      delayTimer = setTimeout(flush, ms)

      if (options?.maxWait !== undefined && maxTimer === undefined) {
        const maxMs = Math.max(0, resolveValue(options.maxWait))
        if (maxMs <= 0) {
          flush()
          return
        }
        maxTimer = setTimeout(flush, maxMs)
      }
    },
    { flush: 'sync' },
  )

  const stop: WatchStopHandle = () => {
    clearTimers()
    stopWatch()
  }

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)

  return Object.assign(
    computed(() => debounced.value),
    { stop },
  )
}
