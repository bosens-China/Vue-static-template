import type { DocEntry } from '../../../data/doc-types.js'

export const enHooksStoreDoc: DocEntry = {
  slug: 'store',
  group: 'State & Async',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'defineStore & Anti-Flash Hydration',
  summary:
    'Lightweight shared state inside a detached scope: real-time same-page sync, opt-in local/session persistence across pages, pick/omit filtering, and flicker-free <head> attribute hydration via vite-plugin-vue-static.',
  sections: [
    {
      id: 'define-store',
      heading: 'defineStore(id, setup, options?)',
      badge: 'Cross-page store',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export type StorePersist = 'local' | 'session' | false
export type StoreKey<T extends object> = Extract<keyof T, string>

export interface DefineStoreOptions<T extends object> {
  persist?: StorePersist
  key?: string
  pick?: readonly StoreKey<T>[]
  omit?: readonly StoreKey<T>[]
  htmlAttrs?: Partial<Record<StoreKey<T>, string>>
  serializer?: StorageSerializer<Record<string, unknown>>
  listenToStorageChanges?: boolean
  onError?: (error: unknown) => void
  flush?: WatchFlush
}

export interface StoreBuiltins {
  readonly $id: string
  $reset: () => void
  $dispose: () => void
}

export type Store<T extends object> = T & StoreBuiltins
export type StoreDefinition<T extends object> = () => Store<T>

export function defineStore<T extends object>(
  id: string,
  setup: () => T,
  options?: DefineStoreOptions<NoInfer<T>>,
): StoreDefinition<T>`,
      },
      paragraphs: [
        'Defines a lazily initialized lightweight store keyed by `id`, maintaining one singleton per window inside a detached scope. Multiple components calling the same `useXxxStore()` on a page share reactive state in real time. Pages that never call the store keep 0 B overhead via tree-shaking.',
        "Persistence defaults to `persist: false` (in-memory only, preventing temporary `loading`, `error`, or modal flags from leaking to disk). Set `persist: 'local'` or `'session'` to enable cross-page persistence (default storage key `'vst:store:' + id`, cross-tab `storage` sync enabled by default for `'local'`). Writes default to `flush: 'post'` to batch rapid changes in a microtask and flush automatically on `pagehide` and `visibilitychange(hidden)`.",
        '`defineStore()` automatically persists writable `ref` and `shallowRef` fields returned by `setup()`, skipping `computed` getters and action functions. Use `pick` or `omit` to narrow persisted fields. The default serializer supports JSON-safe values only; in development, non-JSON values such as `Map`, `Set`, `Date`, or `RegExp` emit a console warning (stripped in production builds).',
        "When `htmlAttrs` is provided, matching fields (both `ref` and `computed`) stay synced with `document.documentElement` attributes: `false`, `null`, and `undefined` remove the attribute, and all other values write `String(value)`. With static `persist` (`'local'` or `'session'`) and the default JSON serializer, `vite-plugin-vue-static` injects a tiny inline script into `<head>` on pages that use the store to restore persisted `ref` attributes before first paint.",
        'Each store instance exposes readonly `$id`, `$reset()` (restores every writable `ref` to its cloned initial snapshot and writes back to storage), and `$dispose()` (stops the internal scope, flushes pending writes, removes listeners, and unregisters the store). When `window` is missing or storage throws, it falls back to in-memory state and reports errors through `onError`.',
      ],
      table: {
        headers: ['Option / Member', 'Type & Default', 'Description'],
        rows: [
          [
            'persist?',
            "'local' | 'session' | false (default false)",
            "Storage backend: false keeps same-page memory only; 'local' uses localStorage; 'session' uses sessionStorage",
          ],
          ['key?', "string (default 'vst:store:' + id)", 'Custom Web Storage key'],
          ['pick?', 'readonly StoreKey<T>[]', 'Persist only the listed writable ref fields'],
          [
            'omit?',
            'readonly StoreKey<T>[]',
            'Exclude the listed writable ref fields (e.g. temporary drawer state)',
          ],
          [
            'htmlAttrs?',
            'Partial<Record<StoreKey<T>, string>>',
            "Mirror fields to document.documentElement attributes; enables anti-flash <head> injection when paired with persist: 'local' | 'session'",
          ],
          [
            'serializer?',
            'StorageSerializer<Record<string, unknown>>',
            'Custom serializer for the persisted object (disables automatic <head> injection)',
          ],
          [
            'listenToStorageChanges?',
            "boolean (default persist === 'local')",
            'Subscribe to window storage events for cross-tab synchronization',
          ],
          [
            'onError?',
            '(error: unknown) => void',
            'Callback invoked when storage access, parsing, or writing fails',
          ],
          [
            'flush?',
            "'post' | 'sync' (default 'post')",
            "Defaults to 'post' microtask batching with pagehide/visibilitychange flush; 'sync' writes immediately",
          ],
          ['$id', 'readonly string', 'Unique identifier for the store'],
          [
            '$reset()',
            '() => void',
            'Restores writable refs to cloned initial values and syncs storage',
          ],
          [
            '$dispose()',
            '() => void',
            'Stops the internal scope, flushes queued writes, and unregisters the store',
          ],
        ],
      },
      codes: [
        {
          lang: 'ts',
          title: 'src/stores/theme.ts (cross-page theme store with htmlAttrs anti-flash)',
          content: `import { computed, ref } from 'vite-plugin-vue-static'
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
    persist: 'local', // Defaults to key 'vst:store:theme'
    // vite-plugin-vue-static injects an anti-flash <head> script on pages using this store
    htmlAttrs: { mode: 'data-theme' },
  },
)`,
        },
        {
          lang: 'vue',
          title: 'src/components/ThemeSwitch.vue (real-time same-page sync)',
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
          title: 'src/stores/cart.ts (opt-in persist + pick business fields only)',
          content: `import { computed, ref } from 'vite-plugin-vue-static'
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
    // Persist items only; keep temporary drawer state in memory
    pick: ['items'],
  },
)`,
        },
      ],
      tip: {
        variant: 'warning',
        title: 'Naming & Static Analysis',
        body: 'Export store hooks using the useXxx convention (for example useThemeStore) so the compiler treats them as browser composables. For automatic htmlAttrs anti-flash injection, keep id, persist, key, and htmlAttrs as static literals.',
      },
    },
    {
      id: 'store-head-hydration',
      heading: 'Zero-Flash <head> Attribute Hydration',
      badge: 'Build-time injection',
      paragraphs: [
        'In a static multi-page site (MPA), user preferences such as theme mode, sidebar collapse state, or font scale usually live in `localStorage`. Waiting for module scripts to execute before updating `<html>` causes a visible flash of the default theme or layout shift.',
        "When `defineStore()` declares static `persist` (`'local'` or `'session'`) and `htmlAttrs` with the default JSON serializer, `vite-plugin-vue-static` analyzes which stores each page actually imports and injects a minimal synchronous script at the top of `<head>` to restore those attributes before first paint.",
      ],
      bullets: [
        '**Per-page injection**: Pure static pages that never import the store receive 0 B of injected script.',
        '**Writable `ref` first**: Storage holds writable `ref` values returned by `setup()`. Derived `computed` properties are not persisted and take over once the module script loads.',
        '**Safe fallback**: The injected script wraps storage access in `try/catch` and falls back to defaults in private browsing or restricted environments.',
        '**Static literal requirement**: Keep `id`, `persist`, `key`, and `htmlAttrs` as static literals. Providing a custom `serializer` disables automatic `<head>` injection to avoid deserialization mismatches.',
      ],
      table: {
        headers: ['Condition', 'Auto-Injected in <head>', 'Behavior'],
        rows: [
          [
            "`persist: 'local' | 'session'` + `htmlAttrs` (static literals)",
            'Yes (used pages only)',
            'Restores `document.documentElement` attributes before first paint',
          ],
          [
            '`persist: false` (default)',
            'No',
            'In-memory singleton only; does not touch Web Storage',
          ],
          [
            'Custom `serializer` provided',
            'No',
            'Skips build-time injection; runtime store deserializes and syncs attributes',
          ],
          [
            'Page does not import store',
            'No (0 B)',
            'Excluded by the per-page dependency graph to keep static pages script-free',
          ],
        ],
      },
    },
  ],
}
