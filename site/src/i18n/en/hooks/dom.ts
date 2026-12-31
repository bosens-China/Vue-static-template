import type { DocEntry } from '../../../data/doc-types.js'

export const enHooksDomDoc: DocEntry = {
  slug: 'dom',
  group: 'DOM & Browser',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'DOM Effects, Events & Observers',
  summary:
    'Covers useElementEffect, useEventListener, useResizeObserver, useIntersectionObserver, useClickOutside, and useMediaQuery with unified Ref, useTemplateRef, and getter support plus automatic cleanup.',
  sections: [
    {
      id: 'use-element-effect',
      heading: 'useElementEffect(target, setup, options?)',
      badge: 'DOM effect',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export type ElementEffectTarget<T = Element> = MaybeRefOrGetter<T | null | undefined>
export type ElementEffectSetup<T = Element> = (el: T) => void | (() => void)

export function useElementEffect<T = Element>(
  target: ElementEffectTarget<T>,
  setup: ElementEffectSetup<T>,
  options?: WatchEffectOptions,
): WatchStopHandle`,
      },
      paragraphs: [
        'Tracks target element mount, swap, and unmount via `watchEffect()`. When the target is non-null, calls `setup(el)`. Any returned cleanup callback runs automatically via `onWatcherCleanup` when the target changes, re-runs, or stops.',
        'Returns a no-op stop handle during SSR/SSG when `window` is missing. Unlike the other five DOM composables, cleanup registers via `onWatcherCleanup(stop, true)`.',
      ],
      table: {
        headers: ['Parameter', 'Type', 'Description'],
        rows: [
          [
            'target',
            'ElementEffectTarget<T>',
            'Element instance, useTemplateRef(), Ref, or getter',
          ],
          ['setup', '(el: T) => void | (() => void)', 'Runs when element exists; optional cleanup'],
          [
            'options?',
            'WatchEffectOptions',
            "Forwarded to watchEffect() (such as flush: 'post' | 'sync')",
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: 'Example: initialize and clean up a canvas instance',
        content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useElementEffect } from '@vue-static-template/use'

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

useElementEffect(canvas, (el) => {
  const ctx = el.getContext('2d')
  if (ctx) ctx.fillRect(0, 0, el.width, el.height)
  return () => ctx?.clearRect(0, 0, el.width, el.height)
})
</script>

<template>
  <canvas ref="canvas" width="240" height="80" />
</template>`,
      },
    },
    {
      id: 'use-event-listener',
      heading: 'useEventListener([target], event, listener, options?)',
      badge: 'DOM event',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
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
      },
      paragraphs: [
        'Reactive event listener wrapper. When `target` is omitted and the first argument resolves to a string, binds to `window`. `target`, `event`, and `options` can all be reactive refs or getters, automatically detaching and rebinding on change.',
        'Object `options` are shallow-cloned before calling `addEventListener` and `removeEventListener` so external mutation cannot break removal. Automatically cleans up on manual stop, watcher cleanup, or scope disposal.',
      ],
      table: {
        headers: ['Parameter', 'Type', 'Description'],
        rows: [
          ['target?', 'MaybeRefOrGetter<EventTarget | null | undefined>', 'Defaults to window'],
          ['event', 'MaybeRefOrGetter<K | string>', 'Event name; empty strings skip binding'],
          ['listener', '(event: E) => void', 'Event type inferred from target and event name'],
          ['options?', 'EventListenerOptionsParam', 'Boolean or AddEventListenerOptions'],
        ],
      },
      code: {
        lang: 'ts',
        title: 'Example: window keyboard shortcut and visibility tracking',
        content: `import { useEventListener } from '@vue-static-template/use'

const stopKeydown = useEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    stopKeydown()
  }
})

useEventListener(document, 'visibilitychange', () => {
  if (document.hidden) console.log('Tab hidden')
})`,
      },
    },
    {
      id: 'use-resize-observer',
      heading: 'useResizeObserver(target, callback, options?)',
      badge: 'Observer',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export type ResizeObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseResizeObserverOptions {
  box?: ResizeObserverBoxOptions
}

export function useResizeObserver(
  target: ResizeObserverTarget,
  callback: ResizeObserverCallback,
  options?: UseResizeObserverOptions,
): WatchStopHandle`,
      },
      paragraphs: [
        'Reactive `ResizeObserver` wrapper supporting a single element or an array (filtering out `null` and `undefined`). Automatically disconnects and re-observes when the target list changes.',
        'Returns a no-op stop handle when `window` or `ResizeObserver` is unavailable. Calls `observer.disconnect()` on manual stop, watcher cleanup, or scope disposal.',
      ],
      table: {
        headers: ['Parameter / Option', 'Type', 'Description'],
        rows: [
          ['target', 'ResizeObserverTarget', 'Element, element array, Ref, or getter'],
          ['callback', 'ResizeObserverCallback', 'Native ResizeObserver callback'],
          [
            'options.box?',
            'ResizeObserverBoxOptions',
            "Observed box model (such as 'content-box' or 'border-box')",
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: 'Example: track container width',
        content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useResizeObserver } from '@vue-static-template/use'

const box = useTemplateRef<HTMLElement>('box')
const width = ref(0)

useResizeObserver(box, (entries) => {
  const entry = entries[0]
  if (entry) width.value = Math.round(entry.contentRect.width)
})
</script>

<template>
  <div ref="box">Width: {{ width }} px</div>
</template>`,
      },
    },
    {
      id: 'use-intersection-observer',
      heading: 'useIntersectionObserver(target, callback, options?)',
      badge: 'Observer',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export type IntersectionObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseIntersectionObserverOptions {
  root?: MaybeRefOrGetter<Element | Document | null | undefined>
  rootMargin?: string
  threshold?: number | number[]
}

export function useIntersectionObserver(
  target: IntersectionObserverTarget,
  callback: IntersectionObserverCallback,
  options?: UseIntersectionObserverOptions,
): WatchStopHandle`,
      },
      paragraphs: [
        'Reactive `IntersectionObserver` wrapper supporting one or more elements and a reactive `options.root`. Skips creating an observer when no valid elements remain after filtering `null` and `undefined`.',
        'Returns a no-op stop handle when `window` or `IntersectionObserver` is missing. Automatically calls `observer.disconnect()` on target change, watcher cleanup, or scope disposal.',
      ],
      table: {
        headers: ['Option', 'Type', 'Description'],
        rows: [
          [
            'root?',
            'MaybeRefOrGetter<Element | Document | null | undefined>',
            'Reactive scroll container; defaults to viewport',
          ],
          ['rootMargin?', 'string', "Margin around root bounds (such as '120px 0px')"],
          ['threshold?', 'number | number[]', 'Visibility ratio threshold(s)'],
        ],
      },
      code: {
        lang: 'ts',
        title: 'Example: detect when an element enters the viewport',
        content: `import { ref } from '@vue-static-template/core/reactivity'
import { useIntersectionObserver } from '@vue-static-template/use'

export function useInView(el: { value: Element | null }) {
  const visible = ref(false)
  const stop = useIntersectionObserver(
    el,
    (entries) => {
      visible.value = entries.some((entry) => entry.isIntersecting)
    },
    { rootMargin: '80px 0px', threshold: 0.1 },
  )
  return { visible, stop }
}`,
      },
    },
    {
      id: 'use-click-outside',
      heading: 'useClickOutside(target, handler, options?)',
      badge: 'DOM event',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export type ClickOutsideTarget = MaybeRefOrGetter<Element | null | undefined>
export type ClickOutsideIgnore = MaybeRefOrGetter<Element | null | undefined> | string

export interface UseClickOutsideOptions {
  ignore?: ReadonlyArray<ClickOutsideIgnore>
  capture?: boolean
  event?: 'click' | 'pointerdown' | 'mousedown'
}

export function useClickOutside(
  target: ClickOutsideTarget,
  handler: (event: Event) => void,
  options?: UseClickOutsideOptions,
): WatchStopHandle`,
      },
      paragraphs: [
        'Listens on `document` for interactions outside `target`, checking both `event.composedPath()` (Shadow DOM safe) and `el.contains()`. Defaults to `click` in the capture phase (`capture: true`) so child `stopPropagation()` calls never swallow outside clicks.',
        'Returns a no-op stop handle when `window` or `document` is missing. Automatically removes the listener on manual stop, watcher cleanup, or scope disposal.',
      ],
      table: {
        headers: ['Option', 'Type & Default', 'Description'],
        rows: [
          [
            'ignore?',
            'ReadonlyArray<ClickOutsideIgnore>',
            'Selectors, elements, refs, or getters to ignore (such as the trigger button)',
          ],
          ['capture?', 'boolean (default true)', 'Listen during the capture phase on document'],
          [
            'event?',
            "'click' | 'pointerdown' | 'mousedown' (default 'click')",
            'Event used to detect outside interaction',
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: 'Example: close a dropdown menu on outside click',
        content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function toggle() {
  open.value = !open.value
}

useClickOutside(
  panel,
  () => {
    open.value = false
  },
  { ignore: [trigger] },
)
</script>

<template>
  <button ref="trigger" type="button" @click="toggle">Menu</button>
  <div v-if="open" ref="panel">Dropdown content</div>
</template>`,
      },
    },
    {
      id: 'use-media-query',
      heading: 'useMediaQuery(query)',
      badge: 'Reactive query',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export interface UseMediaQueryReturn extends ComputedRef<boolean> {
  readonly stop: WatchStopHandle
}

export function useMediaQuery(query: MaybeRefOrGetter<string>): UseMediaQueryReturn`,
      },
      paragraphs: [
        'Wraps `window.matchMedia(query)` and returns a `ComputedRef<boolean>` with a `.stop()` handle. Accepts a reactive string or getter; empty strings resolve to `false`.',
        'When `window` or `matchMedia` is unavailable, returns a computed ref fixed to `false` with a no-op `stop`. In browsers, updates via the `change` event and cleans up on `stop()`, watcher cleanup, or scope disposal.',
      ],
      code: {
        lang: 'ts',
        title: 'Example: track dark color scheme preference',
        content: `import { useMediaQuery } from '@vue-static-template/use'

const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')

console.log(prefersDark.value)

prefersDark.stop()`,
      },
    },
  ],
}
