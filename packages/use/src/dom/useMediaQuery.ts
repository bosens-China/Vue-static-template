import {
  _onScopeDispose,
  computed,
  onWatcherCleanup,
  shallowRef,
  watchEffect,
  type ComputedRef,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveValue, type MaybeRefOrGetter } from '../types.js'

export interface UseMediaQueryReturn extends ComputedRef<boolean> {
  readonly stop: WatchStopHandle
}

export function useMediaQuery(query: MaybeRefOrGetter<string>): UseMediaQueryReturn {
  const matches = shallowRef(false)

  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return Object.assign(
      computed(() => matches.value),
      { stop: () => {} },
    )
  }

  const stop = watchEffect(() => {
    const mediaQuery = resolveValue(query)
    if (!mediaQuery) {
      matches.value = false
      return
    }

    const mediaQueryList = window.matchMedia(mediaQuery)
    matches.value = mediaQueryList.matches

    const onChange = (event: MediaQueryListEvent): void => {
      matches.value = typeof event.matches === 'boolean' ? event.matches : mediaQueryList.matches
    }

    mediaQueryList.addEventListener('change', onChange)
    onWatcherCleanup(() => {
      mediaQueryList.removeEventListener('change', onChange)
    })
  })

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)

  return Object.assign(
    computed(() => matches.value),
    { stop },
  )
}
