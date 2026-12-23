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

export interface UseThrottleOptions {
  leading?: boolean
  trailing?: boolean
}

export interface UseThrottleReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}

export function useThrottle<T>(
  source: MaybeRefOrGetter<T>,
  interval: MaybeRefOrGetter<number> = 200,
  options?: UseThrottleOptions,
): UseThrottleReturn<T> {
  const leading = options?.leading ?? true
  const trailing = options?.trailing ?? true

  const throttled = shallowRef<T>(resolveValue(source))
  let timer: ReturnType<typeof setTimeout> | undefined
  let hasPending = false
  let pendingValue: T = throttled.value

  const clearTimer = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    hasPending = false
  }

  const startCooldown = (ms: number): void => {
    timer = setTimeout(() => {
      timer = undefined
      if (trailing && hasPending) {
        hasPending = false
        // Start the timer first: a sync subscriber may call `stop()`, which has to find it.
        startCooldown(Math.max(0, resolveValue(interval)))
        throttled.value = pendingValue
      } else {
        hasPending = false
      }
    }, ms)
  }

  const stopWatch = watch(
    () => resolveValue(source),
    (next) => {
      if (!leading && !trailing) return

      const ms = Math.max(0, resolveValue(interval))
      if (ms <= 0) {
        clearTimer()
        throttled.value = next
        return
      }

      if (timer === undefined) {
        hasPending = !leading
        pendingValue = next
        startCooldown(ms)
        if (leading) throttled.value = next
      } else if (trailing) {
        pendingValue = next
        hasPending = true
      }
    },
    { flush: 'sync' },
  )

  const stop: WatchStopHandle = () => {
    clearTimer()
    stopWatch()
  }

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)

  return Object.assign(
    computed(() => throttled.value),
    { stop },
  )
}
