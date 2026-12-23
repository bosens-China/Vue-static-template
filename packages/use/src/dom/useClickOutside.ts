import {
  _onScopeDispose,
  onWatcherCleanup,
  watchEffect,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveTarget, type MaybeRefOrGetter } from '../types.js'

export type ClickOutsideTarget = MaybeRefOrGetter<Element | null | undefined>
export type ClickOutsideIgnore = MaybeRefOrGetter<Element | null | undefined> | string

export interface UseClickOutsideOptions {
  ignore?: ReadonlyArray<ClickOutsideIgnore>
  capture?: boolean
  event?: 'click' | 'pointerdown' | 'mousedown'
}

function isInsideElement(el: Element | null | undefined, event: Event): boolean {
  if (!el) return false
  if (event.target === el) return true
  if (typeof event.composedPath === 'function') {
    const path = event.composedPath()
    if (path.length > 0) return path.includes(el)
  }
  const target = event.target
  return typeof el.contains === 'function' && target !== null && el.contains(target as Node)
}

function isIgnoredTarget(
  ignore: ReadonlyArray<ClickOutsideIgnore> | undefined,
  event: Event,
): boolean {
  if (!ignore || ignore.length === 0) return false
  for (const item of ignore) {
    if (typeof item === 'string') {
      const target = event.target
      if (
        target &&
        typeof (target as Element).closest === 'function' &&
        (target as Element).closest(item) !== null
      ) {
        return true
      }
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        const matched = document.querySelectorAll(item)
        for (const el of matched) {
          if (isInsideElement(el, event)) return true
        }
      }
    } else if (isInsideElement(resolveTarget(item), event)) {
      return true
    }
  }
  return false
}

export function useClickOutside(
  target: ClickOutsideTarget,
  handler: (event: Event) => void,
  options?: UseClickOutsideOptions,
): WatchStopHandle {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  const eventName = options?.event ?? 'click'
  const listenerOptions: AddEventListenerOptions = { capture: options?.capture ?? true }

  const stop = watchEffect(() => {
    const el = resolveTarget(target)
    if (!el) return

    const listener = (event: Event): void => {
      if (isInsideElement(el, event) || isIgnoredTarget(options?.ignore, event)) {
        return
      }
      handler(event)
    }

    document.addEventListener(eventName, listener, listenerOptions)
    onWatcherCleanup(() => {
      document.removeEventListener(eventName, listener, listenerOptions)
    })
  })

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)
  return stop
}
