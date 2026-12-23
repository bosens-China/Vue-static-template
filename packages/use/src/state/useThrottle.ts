import {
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
        throttled.value = pendingValue
        startCooldown(Math.max(0, resolveValue(interval)))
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
        if (leading) {
          throttled.value = next
          hasPending = false
        } else {
          pendingValue = next
          hasPending = true
        }
        startCooldown(ms)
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

  return Object.assign(
    computed(() => throttled.value),
    { stop },
  )
}
