import {
  SIG_CLICK_OUTSIDE_SHORT,
  SIG_CLICK_OUTSIDE_TYPES,
  SIG_ELEMENT_EFFECT_SHORT,
  SIG_ELEMENT_EFFECT_TYPES,
  SIG_EVENT_LISTENER_SHORT,
  SIG_EVENT_LISTENER_TYPES,
} from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const enDomEventsHooks: HooksPageEntry[] = [
  {
    slug: 'use-element-effect',
    kind: 'hook',
    category: 'dom',
    title: 'useElementEffect',
    navLabel: 'useElementEffect',
    shortDesc: 'Runs setup(el) when target mounts or changes via watchEffect, with auto cleanup.',
    summary:
      'Tracks target element mount, swap, and unmount via watchEffect and invokes any returned cleanup function automatically.',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'onWatcherCleanup(stop, true)',
      ssr: 'No-op stop handle',
    },
    demo: 'element-effect',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Parameters',
        signature: SIG_ELEMENT_EFFECT_SHORT,
        fullTypes: SIG_ELEMENT_EFFECT_TYPES,
        paragraphs: [
          'Calls `setup(el)` whenever the target resolves to a non-null element. Any returned cleanup runs via [`onWatcherCleanup`](../framework/api/reactivity-core.html) on change, re-run, or stop.',
          'Returns a no-op stop handle during SSR/SSG when `window` is missing. All six DOM composables call `onWatcherCleanup(stop, true)`; unlike the other five, `useElementEffect` does not additionally register `_onScopeDispose(stop)`, so cleanup runs only via watcher cleanup or calling `stop()`.',
        ],
        table: {
          headers: ['Parameter', 'Type', 'Description'],
          rows: [
            ['target', 'ElementEffectTarget<T>', 'Element, useTemplateRef(), Ref, or getter'],
            [
              'setup',
              '(el: T) => void | (() => void)',
              'Runs when element exists; optional cleanup',
            ],
            [
              'options?',
              'WatchEffectOptions',
              "Forwarded to watchEffect() (e.g. flush: 'post' | 'sync')",
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Initialize and clean up a canvas drawing',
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
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useTemplateRef API', href: '../framework/api/dom-and-async.html', external: true },
      { label: 'useResizeObserver', href: './use-resize-observer.html' },
    ],
  },
  {
    slug: 'use-event-listener',
    kind: 'hook',
    category: 'dom',
    title: 'useEventListener',
    navLabel: 'useEventListener',
    shortDesc: 'Reactive event listener defaulting to window with automatic removal.',
    summary:
      'Supports reactive target, event name, and options—automatically removing the old listener and rebinding on change.',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'Automatic removeEventListener',
      ssr: 'No-op stop handle',
    },
    demo: 'event-listener',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Parameters',
        signature: SIG_EVENT_LISTENER_SHORT,
        fullTypes: SIG_EVENT_LISTENER_TYPES,
        paragraphs: [
          'When `target` is omitted and the first argument resolves to a string, it binds to `window`. Object `options` are shallow-cloned before calling `addEventListener` and `removeEventListener` so external mutation never breaks cleanup.',
        ],
        table: {
          headers: ['Parameter', 'Type', 'Description'],
          rows: [
            ['target?', 'MaybeRefOrGetter<EventTarget | null | undefined>', 'Defaults to window'],
            ['event', 'MaybeRefOrGetter<K | string>', 'Event name; empty strings skip binding'],
            ['listener', '(event: E) => void', 'Typed from target and event map'],
            ['options?', 'EventListenerOptionsParam', 'Boolean or AddEventListenerOptions'],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Track window keyboard input',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useEventListener } from '@vue-static-template/use'

const lastKey = ref('None')

useEventListener('keydown', (event) => {
  lastKey.value = event.key
})
</script>

<template>
  <p>Last key: {{ lastKey }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useClickOutside', href: './use-click-outside.html' },
      { label: 'useThrottle', href: './use-throttle.html' },
    ],
  },
  {
    slug: 'use-click-outside',
    kind: 'hook',
    category: 'dom',
    title: 'useClickOutside',
    navLabel: 'useClickOutside',
    shortDesc: 'Detect clicks outside an element, with Shadow DOM support and ignore list.',
    summary:
      'Listens on document in the capture phase by default, checking both event.composedPath() and el.contains().',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'Removes document listener',
      ssr: 'No-op stop handle',
    },
    demo: 'click-outside',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_CLICK_OUTSIDE_SHORT,
        fullTypes: SIG_CLICK_OUTSIDE_TYPES,
        paragraphs: [
          'Defaults to `capture: true` so child `stopPropagation()` calls never swallow outside clicks. Pass `ignore` to exclude trigger buttons or CSS selectors.',
        ],
        table: {
          headers: ['Option', 'Type & Default', 'Description'],
          rows: [
            [
              'ignore?',
              'ReadonlyArray<ClickOutsideIgnore>',
              'CSS selectors, elements, refs, or getters to ignore',
            ],
            ['capture?', 'boolean (default true)', 'Listen during capture phase on document'],
            [
              'event?',
              "'click' | 'pointerdown' | 'mousedown' (default 'click')",
              'Interaction event to observe',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Dismiss a dropdown menu on outside click',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function toggle() {
  open.value = !open.value
}

useClickOutside(panel, () => {
  open.value = false
}, { ignore: [trigger] })
</script>

<template>
  <button ref="trigger" type="button" @click="toggle">Menu</button>
  <div v-if="open" ref="panel">Dropdown content</div>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useEventListener', href: './use-event-listener.html' },
      { label: 'DOM & Observers Guide', href: './dom.html' },
    ],
  },
]
