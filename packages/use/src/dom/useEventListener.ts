import {
  _onScopeDispose,
  onWatcherCleanup,
  watchEffect,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
import { resolveTarget, resolveValue, type MaybeRefOrGetter } from '../types.js'

export type EventListenerOptionsParam = MaybeRefOrGetter<
  boolean | AddEventListenerOptions | undefined
>

export function useEventListener<K extends keyof WindowEventMap>(
  event: MaybeRefOrGetter<K>,
  listener: (event: WindowEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof WindowEventMap>(
  target: MaybeRefOrGetter<Window | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: WindowEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof DocumentEventMap>(
  target: MaybeRefOrGetter<Document | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: DocumentEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof HTMLElementEventMap>(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: HTMLElementEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof ElementEventMap>(
  target: MaybeRefOrGetter<Element | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: ElementEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<E extends Event = Event>(
  target: MaybeRefOrGetter<EventTarget | null | undefined>,
  event: MaybeRefOrGetter<string>,
  listener: (event: E) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<E extends Event = Event>(
  event: MaybeRefOrGetter<string>,
  listener: (event: E) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener(...args: unknown[]): WatchStopHandle {
  if (typeof window === 'undefined') return () => {}

  const stop = watchEffect(() => {
    const first = resolveTarget(
      args[0] as MaybeRefOrGetter<EventTarget | string | null | undefined>,
    )
    const useWindow = typeof first === 'string'
    const el = useWindow ? window : first
    if (!el) return
    const eventName = useWindow ? first : resolveValue(args[1] as MaybeRefOrGetter<string>)
    if (!eventName) return
    const listener = args[useWindow ? 1 : 2] as EventListener
    const options = args[useWindow ? 2 : 3] as EventListenerOptionsParam
    const rawOptions = resolveValue(options)
    const listenerOptions =
      typeof rawOptions === 'object' && rawOptions !== null ? { ...rawOptions } : rawOptions

    el.addEventListener(eventName, listener, listenerOptions)
    onWatcherCleanup(() => {
      el.removeEventListener(eventName, listener, listenerOptions)
    })
  })

  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)
  return stop
}
