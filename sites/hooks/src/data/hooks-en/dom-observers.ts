import {
  SIG_INTERSECTION_OBSERVER_SHORT,
  SIG_INTERSECTION_OBSERVER_TYPES,
  SIG_MEDIA_QUERY_SHORT,
  SIG_MEDIA_QUERY_TYPES,
  SIG_RESIZE_OBSERVER_SHORT,
  SIG_RESIZE_OBSERVER_TYPES,
} from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const enDomObserversHooks: HooksPageEntry[] = [
  {
    slug: 'use-resize-observer',
    kind: 'hook',
    category: 'dom',
    title: 'useResizeObserver',
    navLabel: 'useResizeObserver',
    shortDesc: 'Reactive ResizeObserver wrapper for single or multiple elements.',
    summary:
      'Filters null/undefined targets, re-observes on target changes, and calls observer.disconnect() on cleanup.',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'Automatic observer.disconnect()',
      ssr: 'No-op stop handle',
    },
    demo: 'resize-observer',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_RESIZE_OBSERVER_SHORT,
        fullTypes: SIG_RESIZE_OBSERVER_TYPES,
        paragraphs: [
          'Accepts a single element or an array of elements. Returns a no-op stop handle when `window` or `ResizeObserver` is missing.',
        ],
        table: {
          headers: ['Parameter / Option', 'Type', 'Description'],
          rows: [
            ['target', 'ResizeObserverTarget', 'Element, element array, Ref, or getter'],
            ['callback', 'ResizeObserverCallback', 'Native ResizeObserver callback'],
            [
              'options.box?',
              'ResizeObserverBoxOptions',
              "Observed box model ('content-box', 'border-box', or 'device-pixel-content-box')",
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Track container width',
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
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useIntersectionObserver', href: './use-intersection-observer.html' },
      { label: 'useElementEffect', href: './use-element-effect.html' },
    ],
  },
  {
    slug: 'use-intersection-observer',
    kind: 'hook',
    category: 'dom',
    title: 'useIntersectionObserver',
    navLabel: 'useIntersectionObserver',
    shortDesc: 'Reactive IntersectionObserver wrapper supporting reactive target and root.',
    summary:
      'Observes one or more elements against the viewport or a reactive scroll container, disconnecting automatically on cleanup.',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'Automatic observer.disconnect()',
      ssr: 'No-op stop handle',
    },
    demo: 'intersection-observer',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_INTERSECTION_OBSERVER_SHORT,
        fullTypes: SIG_INTERSECTION_OBSERVER_TYPES,
        paragraphs: [
          'Skips creating an observer if no valid elements remain after filtering `null` and `undefined`. Returns a no-op stop handle when `window` or `IntersectionObserver` is unavailable.',
        ],
        table: {
          headers: ['Option', 'Type', 'Description'],
          rows: [
            [
              'root?',
              'MaybeRefOrGetter<Element | Document | null | undefined>',
              'Scroll container; defaults to viewport',
            ],
            ['rootMargin?', 'string', "Margin around root bounds (e.g. '120px 0px')"],
            ['threshold?', 'number | number[]', 'Visibility ratio threshold(s)'],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Detect when an element enters the viewport',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useIntersectionObserver } from '@vue-static-template/use'

const sentinel = useTemplateRef<HTMLElement>('sentinel')
const inView = ref(false)

useIntersectionObserver(
  sentinel,
  (entries) => {
    inView.value = entries.some((entry) => entry.isIntersecting)
  },
  { rootMargin: '80px 0px', threshold: 0.1 },
)
</script>

<template>
  <div ref="sentinel">Status: {{ inView ? 'In view' : 'Outside viewport' }}</div>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useResizeObserver', href: './use-resize-observer.html' },
      { label: 'useTemplateRef API', href: '../framework/api/dom-and-async.html', external: true },
    ],
  },
  {
    slug: 'use-media-query',
    kind: 'hook',
    category: 'dom',
    title: 'useMediaQuery',
    navLabel: 'useMediaQuery',
    shortDesc: 'Reactive window.matchMedia(query) returning ComputedRef<boolean> with .stop().',
    summary:
      'Accepts a reactive CSS media query string or getter, returns false on SSR or empty strings, and cleans up change listeners automatically.',
    meta: {
      category: 'DOM & Observers',
      pkg: '@vue-static-template/use',
      cleanup: 'Removes change listener',
      ssr: 'SSR returns false',
    },
    demo: 'media-query',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Return Value',
        signature: SIG_MEDIA_QUERY_SHORT,
        fullTypes: SIG_MEDIA_QUERY_TYPES,
        paragraphs: [
          'When `window` or `window.matchMedia` is unavailable, returns a readonly computed ref fixed to `false` with a no-op `stop()`. Updates in browsers via the `change` event.',
        ],
        table: {
          headers: ['Parameter / Return', 'Type', 'Description'],
          rows: [
            [
              'query',
              'MaybeRefOrGetter<string>',
              "CSS media query (e.g. '(prefers-color-scheme: dark)'); empty string resets to false",
            ],
            [
              'Return',
              'ComputedRef<boolean> & { readonly stop: WatchStopHandle }',
              'Reactive match flag with manual stop handle',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'React to color scheme and viewport breakpoints',
          content: `<script setup lang="ts">
import { useMediaQuery } from '@vue-static-template/use'

const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
const isWide = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <p>Dark mode preference: {{ prefersDark ? 'On' : 'Off' }}</p>
  <p>Desktop viewport: {{ isWide ? 'Yes' : 'No' }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'DOM & Observers Guide', href: './dom.html' },
      { label: 'useEventListener', href: './use-event-listener.html' },
    ],
  },
]
