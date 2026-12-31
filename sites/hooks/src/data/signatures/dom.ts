import type { CodeBlock } from '../types.js'

export const SIG_ELEMENT_EFFECT_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useElementEffect<T = Element>(
  target: ElementEffectTarget<T>,
  setup: (el: T) => void | (() => void),
  options?: WatchEffectOptions,
): WatchStopHandle`,
}

export const SIG_ELEMENT_EFFECT_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type ElementEffectTarget<T = Element> = MaybeRefOrGetter<T | null | undefined>
export type ElementEffectSetup<T = Element> = (el: T) => void | (() => void)`,
}

export const SIG_EVENT_LISTENER_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useEventListener(
  event: MaybeRefOrGetter<string>,
  listener: (event: Event) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle

function useEventListener(
  target: MaybeRefOrGetter<EventTarget | null | undefined>,
  event: MaybeRefOrGetter<string>,
  listener: (event: Event) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle`,
}

export const SIG_EVENT_LISTENER_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type EventListenerOptionsParam = MaybeRefOrGetter<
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
): WatchStopHandle`,
}

export const SIG_RESIZE_OBSERVER_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useResizeObserver(
  target: ResizeObserverTarget,
  callback: ResizeObserverCallback,
  options?: UseResizeObserverOptions,
): WatchStopHandle`,
}

export const SIG_RESIZE_OBSERVER_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type ResizeObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseResizeObserverOptions {
  box?: ResizeObserverBoxOptions
}`,
}

export const SIG_INTERSECTION_OBSERVER_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useIntersectionObserver(
  target: IntersectionObserverTarget,
  callback: IntersectionObserverCallback,
  options?: UseIntersectionObserverOptions,
): WatchStopHandle`,
}

export const SIG_INTERSECTION_OBSERVER_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type IntersectionObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseIntersectionObserverOptions {
  root?: MaybeRefOrGetter<Element | Document | null | undefined>
  rootMargin?: string
  threshold?: number | number[]
}`,
}

export const SIG_CLICK_OUTSIDE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useClickOutside(
  target: ClickOutsideTarget,
  handler: (event: Event) => void,
  options?: UseClickOutsideOptions,
): WatchStopHandle`,
}

export const SIG_CLICK_OUTSIDE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type ClickOutsideTarget = MaybeRefOrGetter<Element | null | undefined>
export type ClickOutsideIgnore = MaybeRefOrGetter<Element | null | undefined> | string

export interface UseClickOutsideOptions {
  ignore?: ReadonlyArray<ClickOutsideIgnore>
  capture?: boolean
  event?: 'click' | 'pointerdown' | 'mousedown'
}`,
}

export const SIG_MEDIA_QUERY_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useMediaQuery(query: MaybeRefOrGetter<string>): UseMediaQueryReturn`,
}

export const SIG_MEDIA_QUERY_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface UseMediaQueryReturn extends ComputedRef<boolean> {
  readonly stop: WatchStopHandle
}`,
}

export const SIG_BASE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface ReadonlyRef<T = unknown> {
  readonly value: T
}

export type MaybeRefOrGetter<T = unknown> = T | ReadonlyRef<T> | (() => T)`,
}
