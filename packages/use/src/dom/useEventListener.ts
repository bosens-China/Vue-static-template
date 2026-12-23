import {
  _onScopeDispose,
  isRef,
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

  const isWindowDefault =
    typeof args[0] === 'string' ||
    (isRef(args[0]) &&
      typeof args[0].value === 'string' &&
      typeof args[1] === 'function' &&
      typeof args[2] !== 'function')

  const target: MaybeRefOrGetter<EventTarget | null | undefined> = isWindowDefault
    ? () => window
    : (args[0] as MaybeRefOrGetter<EventTarget | null | undefined>)
  const event = (isWindowDefault ? args[0] : args[1]) as MaybeRefOrGetter<string>
  const listener = (isWindowDefault ? args[1] : args[2]) as EventListener
  const options = (isWindowDefault ? args[2] : args[3]) as EventListenerOptionsParam

  const stop = watchEffect(() => {
    const el = resolveTarget(target)
    const eventName = resolveValue(event)
    if (!el || !eventName) return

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
