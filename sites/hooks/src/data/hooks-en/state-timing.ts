import {
  SIG_DEBOUNCE_SHORT,
  SIG_DEBOUNCE_TYPES,
  SIG_LOCAL_STORAGE_SHORT,
  SIG_SESSION_STORAGE_SHORT,
  SIG_STORAGE_TYPES,
  SIG_THROTTLE_SHORT,
  SIG_THROTTLE_TYPES,
} from '../signatures/state-timing.js'
import type { HooksPageEntry } from '../types.js'

export const enStateTimingHooks: HooksPageEntry[] = [
  {
    slug: 'use-local-storage',
    kind: 'hook',
    category: 'state',
    title: 'useLocalStorage',
    navLabel: 'useLocalStorage',
    shortDesc: 'SSR/SSG-safe localStorage ref with same-page and cross-tab synchronization.',
    summary:
      'Returns a deep reactive Ref<T> kept in two-way sync with localStorage, supporting same-page sync, cross-tab storage events, microtask batch writes, and custom serializers.',
    meta: {
      category: 'State & Storage',
      pkg: '@vue-static-template/use',
      cleanup: 'Stops watcher & flushes writes',
      ssr: 'SSR-safe memory ref fallback',
    },
    demo: 'local-storage',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_LOCAL_STORAGE_SHORT,
        fullTypes: SIG_STORAGE_TYPES,
        paragraphs: [
          'Strings pass through directly while other types use `JSON.parse` and `JSON.stringify`. Writing `undefined` (or `null` without a custom `serializer`) calls `removeItem(key)`.',
          'Plain object and array `defaultValue` inputs are cloned via `structuredClone` so deep mutations never corrupt the fallback default. Multiple components on the same page sharing a `key` stay synced in real time, and cross-tab `storage` events are enabled by default.',
          'When `window` is missing or `localStorage` throws (such as restricted private mode), it falls back to an in-memory `ref(defaultValue)` and reports errors through `onError`.',
        ],
        table: {
          headers: ['Option', 'Type & Default', 'Description'],
          rows: [
            [
              'serializer?',
              'StorageSerializer<T>',
              'Custom read / write serializer (e.g. Set, Map, Date)',
            ],
            [
              'listenToStorageChanges?',
              'boolean (default true)',
              'Sync storage updates; passing false disables both cross-tab and same-page sync',
            ],
            [
              'onError?',
              '(error: unknown) => void',
              'Captures access, read, parse, or write errors',
            ],
            [
              'flush?',
              "'post' | 'sync' (sync by default)",
              "Pass 'post' to coalesce rapid writes within a microtask",
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Persist sidebar preferences',
          content: `<script setup lang="ts">
import { useLocalStorage } from '@vue-static-template/use'

interface Prefs {
  sidebarOpen: boolean
  fontSize: number
}

const prefs = useLocalStorage<Prefs>(
  'app:prefs',
  { sidebarOpen: true, fontSize: 15 },
  {
    flush: 'post',
    onError: (err) => console.warn('Storage unavailable', err),
  },
)

function increaseFont() {
  prefs.value.fontSize += 1
}
</script>

<template>
  <button type="button" @click="increaseFont">
    Font size: {{ prefs.fontSize }}px
  </button>
</template>`,
        },
        paragraphs: [],
      },
      {
        id: 'custom-serializer',
        heading: 'Custom StorageSerializer Example',
        paragraphs: [
          'For non-JSON values like `Set`, `Map`, or `Date`, supply a serializer implementing `read` and `write`:',
        ],
        code: {
          lang: 'ts',
          title: 'Persist a Set<string>',
          content: `import { useLocalStorage, type StorageSerializer } from '@vue-static-template/use'

const stringSetSerializer: StorageSerializer<Set<string>> = {
  read: (raw) => new Set(JSON.parse(raw) as string[]),
  write: (value) => JSON.stringify([...value]),
}

export const pinnedTags = useLocalStorage<Set<string>>(
  'docs:pinned-tags',
  new Set(['hooks']),
  { serializer: stringSetSerializer },
)`,
        },
      },
    ],
    seeAlso: [
      { label: 'useSessionStorage', href: './use-session-storage.html' },
      { label: 'defineStore', href: './define-store.html' },
      { label: 'State & Async Guide', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'use-session-storage',
    kind: 'hook',
    category: 'state',
    title: 'useSessionStorage',
    navLabel: 'useSessionStorage',
    shortDesc: 'Tab-scoped reactive sessionStorage ref with real-time same-page sync.',
    summary:
      'Shares the same serialization, error fallback, and deep watching implementation as useLocalStorage, backed by window.sessionStorage.',
    meta: {
      category: 'State & Storage',
      pkg: '@vue-static-template/use',
      cleanup: 'Stops watcher & flushes writes',
      ssr: 'SSR-safe memory ref fallback',
    },
    demo: 'session-storage',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Notes',
        signature: SIG_SESSION_STORAGE_SHORT,
        fullTypes: SIG_STORAGE_TYPES,
        paragraphs: [
          'When `listenToStorageChanges` is omitted, same-page multi-component sync stays enabled while cross-tab `storage` listeners are skipped (`sessionStorage` is tab-scoped). Passing `false` disables same-page sync too.',
          'All other options, `StorageSerializer<T>`, and SSR/SSG behavior match [`useLocalStorage`](./use-local-storage.html).',
        ],
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Keep a search filter draft for the current tab',
          content: `<script setup lang="ts">
import { useSessionStorage } from '@vue-static-template/use'

const filterKeyword = useSessionStorage('search:draft', '')

function clearFilter() {
  filterKeyword.value = ''
}
</script>

<template>
  <input v-model="filterKeyword" type="search" placeholder="Filter keyword..." />
  <button type="button" @click="clearFilter">Clear</button>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useLocalStorage', href: './use-local-storage.html' },
      { label: 'State & Async Guide', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'use-debounce',
    kind: 'hook',
    category: 'timing',
    title: 'useDebounce',
    navLabel: 'useDebounce',
    shortDesc:
      'Debounced readonly ComputedRef accepting MaybeRefOrGetter with maxWait and .stop().',
    summary:
      'Creates a debounced readonly ComputedRef with a manual .stop() handle for search inputs, autocomplete, and validation.',
    meta: {
      category: 'Timing & Async',
      pkg: '@vue-static-template/use',
      cleanup: 'Clears timers & stops watcher',
      ssr: 'SSR-safe',
    },
    demo: 'debounce',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Parameters',
        signature: SIG_DEBOUNCE_SHORT,
        fullTypes: SIG_DEBOUNCE_TYPES,
        paragraphs: [
          'Every synchronous source change resets the delay timer. Setting `delay <= 0` or `maxWait <= 0` updates immediately. Calling `.stop()`, watcher cleanup, or automatic scope disposal clears pending timers and stops watching.',
        ],
        table: {
          headers: ['Parameter / Option', 'Type & Default', 'Description'],
          rows: [
            ['source', 'MaybeRefOrGetter<T>', 'Ref, ComputedRef, or getter to debounce'],
            [
              'delay?',
              'MaybeRefOrGetter<number> (default 200)',
              'Delay in ms; supports reactive updates',
            ],
            [
              'options.maxWait?',
              'MaybeRefOrGetter<number>',
              'Maximum wait in ms before forcing an update during continuous input',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Debounce a search input by 300ms',
          content: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import { useDebounce } from '@vue-static-template/use'

const keyword = ref('')
const debouncedKeyword = useDebounce(keyword, 300, { maxWait: 1000 })

watch(debouncedKeyword, (value) => {
  if (value.trim()) console.log('Search:', value)
})
</script>

<template>
  <input v-model="keyword" type="search" placeholder="Search..." />
  <p>Debounced: {{ debouncedKeyword }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useThrottle', href: './use-throttle.html' },
      { label: 'useAsyncAction', href: './use-async-action.html' },
    ],
  },
  {
    slug: 'use-throttle',
    kind: 'hook',
    category: 'timing',
    title: 'useThrottle',
    navLabel: 'useThrottle',
    shortDesc: 'Throttled readonly ComputedRef with leading/trailing control and .stop().',
    summary:
      'Creates a throttled readonly ComputedRef with a manual .stop() handle for scroll positions, drag feedback, and live telemetry.',
    meta: {
      category: 'Timing & Async',
      pkg: '@vue-static-template/use',
      cleanup: 'Clears timers & stops watcher',
      ssr: 'SSR-safe',
    },
    demo: 'throttle',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Parameters',
        signature: SIG_THROTTLE_SHORT,
        fullTypes: SIG_THROTTLE_TYPES,
        paragraphs: [
          'Both leading (`leading: true`) and trailing (`trailing: true`) emissions are enabled by default. When both are `false`, no updates are emitted. Setting `interval <= 0` updates immediately.',
        ],
        table: {
          headers: ['Parameter / Option', 'Type & Default', 'Description'],
          rows: [
            ['source', 'MaybeRefOrGetter<T>', 'Ref, ComputedRef, or getter to throttle'],
            [
              'interval?',
              'MaybeRefOrGetter<number> (default 200)',
              'Interval in ms; supports reactive updates',
            ],
            [
              'options.leading?',
              'boolean (default true)',
              'Emit immediately on the leading edge of each window',
            ],
            [
              'options.trailing?',
              'boolean (default true)',
              'Emit the latest value on the trailing edge of each window',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Throttle scroll position updates',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useEventListener, useThrottle } from '@vue-static-template/use'

const scrollY = ref(0)
const throttledY = useThrottle(scrollY, 150)

useEventListener('scroll', () => {
  scrollY.value = Math.round(window.scrollY)
})
</script>

<template>
  <span>Scroll Y: {{ throttledY }} px</span>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useDebounce', href: './use-debounce.html' },
      { label: 'useEventListener', href: './use-event-listener.html' },
    ],
  },
]
