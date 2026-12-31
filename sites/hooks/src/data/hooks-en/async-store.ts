import {
  SIG_ASYNC_ACTION_SHORT,
  SIG_ASYNC_ACTION_TYPES,
  SIG_DEFINE_STORE_SHORT,
  SIG_DEFINE_STORE_TYPES,
} from '../signatures/async-store.js'
import type { HooksPageEntry } from '../types.js'

export const enAsyncStoreHooks: HooksPageEntry[] = [
  {
    slug: 'use-async-action',
    kind: 'hook',
    category: 'timing',
    title: 'useAsyncAction',
    navLabel: 'useAsyncAction',
    shortDesc: 'Race-safe async action wrapper with automatic AbortSignal cancellation.',
    summary:
      'Returns { execute, data, error, pending, reset }, automatically aborting previous in-flight requests and discarding stale responses.',
    meta: {
      category: 'Timing & Async',
      pkg: '@vue-static-template/use',
      cleanup: 'Aborts active request',
      ssr: 'SSR-safe',
    },
    demo: 'async-action',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_ASYNC_ACTION_SHORT,
        fullTypes: SIG_ASYNC_ACTION_TYPES,
        paragraphs: [
          'Each `execute(...args)` call creates a fresh `AbortController` and passes `{ signal }` as the first callback argument; your own parameters follow from the second argument onward.',
          'Calling `execute()` again, calling `reset()`, watcher cleanup, or automatic scope disposal increments the sequence ID and aborts the previous request, discarding stale results and errors. If an `abort` handler synchronously triggers `reset()` or a newer call, the cancelled run returns `undefined`.',
          'Keep the first parameter placeholder even if you ignore `signal` (e.g. `async (_ctx, id: string) => loadItem(id)`). Use `type AsyncActionContext` when typing standalone callbacks.',
        ],
        table: {
          headers: ['Option / Return Field', 'Type', 'Description'],
          rows: [
            ['initialData?', 'TData', 'Initial data value restored by reset() and resetOnExecute'],
            [
              'resetOnExecute?',
              'boolean (default false)',
              'Reset data to initialData whenever execute() starts',
            ],
            [
              'throwOnError?',
              'boolean (default false)',
              'Re-throw errors in addition to updating error (stale runs never throw)',
            ],
            [
              'execute',
              '(...args: TArgs) => Promise<TData | undefined>',
              'Runs the action and aborts any prior in-flight request',
            ],
            [
              'data / error / pending',
              'ShallowRef',
              'Shallow reactive result, error, and loading state',
            ],
            [
              'reset()',
              '() => void',
              'Aborts the active request and resets data, error, and pending',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: 'Usage in SFC',
        code: {
          lang: 'vue',
          title: 'Abortable search request',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useAsyncAction, type AsyncActionContext } from '@vue-static-template/use'

interface SearchResult {
  items: string[]
}

async function fetchSearch(
  { signal }: AsyncActionContext,
  keyword: string,
): Promise<SearchResult> {
  const res = await fetch(\`/api/search?q=\${encodeURIComponent(keyword)}\`, { signal })
  if (!res.ok) throw new Error(res.statusText)
  return res.json() as Promise<SearchResult>
}

const query = ref('')
const search = useAsyncAction(fetchSearch, { resetOnExecute: true })

function runSearch() {
  void search.execute(query.value)
}
</script>

<template>
  <input v-model="query" type="search" placeholder="Search..." />
  <button type="button" :disabled="search.pending.value" @click="runSearch">
    {{ search.pending.value ? 'Loading…' : 'Search' }}
  </button>
  <p v-if="search.error.value">{{ String(search.error.value) }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useDebounce', href: './use-debounce.html' },
      { label: 'State & Async Guide', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'define-store',
    kind: 'hook',
    category: 'store',
    title: 'defineStore',
    navLabel: 'defineStore',
    shortDesc:
      'Same-page singleton store with opt-in local/session persistence and anti-flash hydration.',
    summary:
      'Lightweight shared state inside a detached scope: real-time same-page sync, pick/omit filtering, microtask batch writes, and flicker-free <head> attribute hydration via vite-plugin-vue-static.',
    meta: {
      category: 'Store',
      pkg: '@vue-static-template/use',
      cleanup: 'Detached scope via $dispose()',
      ssr: 'SSR-safe memory singleton',
    },
    demo: 'store',
    sections: [
      {
        id: 'signature',
        heading: 'Signature & Options',
        signature: SIG_DEFINE_STORE_SHORT,
        fullTypes: SIG_DEFINE_STORE_TYPES,
        paragraphs: [
          'Creates a lazily initialized per-window singleton keyed by `id`. Unused stores are completely tree-shaken (0 B) via `/* @__NO_SIDE_EFFECTS__ */`.',
          "Persistence defaults to `persist: false` (in-memory only so temporary `loading`, `error`, or modal flags never leak to disk). Set `persist: 'local'` or `'session'` to persist across pages (default key `'vst:store:' + id`). Writes default to `flush: 'post'` microtask batching with automatic flush on `pagehide` and `visibilitychange(hidden)`.",
          'Automatically persists writable `ref` and `shallowRef` fields returned by `setup()`, skipping `computed` getters and functions. Filter fields with `pick` or `omit`. In development, non-JSON values (`Map`, `Set`, `Date`, `RegExp`) trigger a console warning.',
          'Built-in members: readonly `$id`; `$reset()` restores every writable `ref` to its cloned initial snapshot and **schedules a storage write only when at least one persisted ref actually changed**; `$dispose()` stops the internal scope, flushes pending writes, removes listeners, and unregisters the store.',
        ],
        table: {
          headers: ['Option / Member', 'Type & Default', 'Description'],
          rows: [
            [
              'persist?',
              "'local' | 'session' | false (default false)",
              'Choose localStorage, sessionStorage, or in-memory only',
            ],
            ['key?', "string (default 'vst:store:' + id)", 'Custom Web Storage key'],
            [
              'pick? / omit?',
              'readonly StoreKey<T>[]',
              'Include or exclude specific writable ref fields',
            ],
            [
              'htmlAttrs?',
              'Partial<Record<StoreKey<T>, string>>',
              'Mirror fields to <html> attributes; enables anti-flash <head> injection with static persist',
            ],
            [
              'serializer?',
              'StorageSerializer<Record<string, unknown>>',
              'Custom serializer (disables automatic <head> injection)',
            ],
            [
              'listenToStorageChanges?',
              "boolean (default persist === 'local')",
              'Subscribe to cross-tab storage events',
            ],
            [
              'onError?',
              '(error: unknown) => void',
              'Captures storage access, parse, or write errors',
            ],
            [
              'flush?',
              "'post' | 'sync' (default 'post')",
              "Microtask batching with pagehide flush, or immediate 'sync' writes",
            ],
            [
              '$id / $reset() / $dispose()',
              'StoreBuiltins',
              'Identifier, reset snapshot, dispose scope',
            ],
          ],
        },
        tip: {
          variant: 'warning',
          title: 'Naming & Static Literals',
          body: 'Export store hooks using the `useXxx` convention (e.g. `useThemeStore`). For automatic `htmlAttrs` anti-flash injection, keep `id`, `persist`, `key`, and `htmlAttrs` as static literals so [`vite-plugin-vue-static`](../framework/api/vite-plugin.html) can detect them at build time.',
        },
      },
      {
        id: 'usage',
        heading: 'Examples: Theme Switch & Shopping Cart',
        codes: [
          {
            lang: 'ts',
            title: 'src/stores/theme.ts',
            content: `import { computed, ref } from '@vue-static-template/core/reactivity'
import { defineStore } from '@vue-static-template/use'

export type ThemeMode = 'light' | 'dark'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref<ThemeMode>('light')
    const isDark = computed(() => mode.value === 'dark')

    function toggle() {
      mode.value = mode.value === 'dark' ? 'light' : 'dark'
    }

    return { mode, isDark, toggle }
  },
  {
    persist: 'local',
    htmlAttrs: { mode: 'data-theme' },
  },
)`,
          },
          {
            lang: 'vue',
            title: 'src/components/ThemeSwitch.vue',
            content: `<script setup lang="ts">
import { useThemeStore } from '@/stores/theme'

const theme = useThemeStore()
</script>

<template>
  <button type="button" :aria-pressed="theme.isDark.value" @click="theme.toggle">
    {{ theme.isDark.value ? 'Light mode' : 'Dark mode' }}
  </button>
  <button type="button" @click="theme.$reset">Reset</button>
</template>`,
          },
          {
            lang: 'ts',
            title: 'src/stores/cart.ts',
            content: `import { computed, ref } from '@vue-static-template/core/reactivity'
import { defineStore } from '@vue-static-template/use'

export interface CartItem {
  id: string
  qty: number
}

export const useCartStore = defineStore(
  'cart',
  () => {
    const items = ref<CartItem[]>([])
    const drawerOpen = ref(false)
    const totalCount = computed(() => items.value.reduce((sum, item) => sum + item.qty, 0))

    function add(id: string) {
      const existing = items.value.find((item) => item.id === id)
      if (existing) existing.qty += 1
      else items.value.push({ id, qty: 1 })
    }

    return { items, drawerOpen, totalCount, add }
  },
  {
    persist: 'local',
    pick: ['items'],
  },
)`,
          },
        ],
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'Store & Anti-Flash Guide', href: './store.html' },
      { label: 'useLocalStorage', href: './use-local-storage.html' },
      {
        label: 'vite-plugin-vue-static Options',
        href: '../framework/api/vite-plugin.html',
        external: true,
      },
    ],
  },
]
