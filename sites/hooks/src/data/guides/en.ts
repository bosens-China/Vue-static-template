import { SIG_BASE_TYPES } from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const enGuideEntries: HooksPageEntry[] = [
  {
    slug: 'overview',
    kind: 'guide',
    category: 'guides',
    title: 'Overview & Reactivity Architecture',
    navLabel: 'Overview',
    shortDesc: 'Installation, zero vue package dependency note, tree-shaking, and import rules.',
    summary:
      '@vue-static-template/use is the official on-demand composables package for Vue Static Template. Built directly on @vue-static-template/core/reactivity with zero vue runtime dependency, full tree-shaking, SSR/SSG safety, and cross-page persistence.',
    sections: [
      {
        id: 'install',
        heading: 'Installation & Exports',
        badge: 'Optional package',
        signature: SIG_BASE_TYPES,
        paragraphs: [
          'Install with `pnpm add @vue-static-template/use`. This package builds directly on the `./reactivity` entry of `@vue-static-template/core` with **no dependency on the `vue` package** (note: `package.json` declares `@vue/reactivity: >=3.4.0 <4.0.0` in `peerDependencies` for ecosystem compatibility; install it if your package manager asks). `sideEffects: false` guarantees unused composables are tree-shaken away.',
          'All browser-facing composables degrade safely during build time and SSR when `window`, `document`, Web Storage, `matchMedia`, or native Observer APIs are unavailable. Side-effecting composables clean up automatically on watcher cleanup and automatic scope disposal; `defineStore()` runs inside a detached scope and is cleaned up explicitly with `$dispose()`.',
          'Functions accepting element targets support `Ref`, [`useTemplateRef()`](../framework/api/dom-and-async.html) boxes, and getter functions. Value-based composables resolve `MaybeRefOrGetter<T>` via `isRef()` and getters.',
        ],
        table: {
          headers: ['Category', 'Exports', 'Typical Use Cases'],
          rows: [
            [
              'State & Storage',
              '[`useLocalStorage`](./use-local-storage.html), [`useSessionStorage`](./use-session-storage.html)',
              'SSR/SSG-safe Web Storage refs with same-page and cross-tab sync',
            ],
            [
              'Timing & Async',
              '[`useDebounce`](./use-debounce.html), [`useThrottle`](./use-throttle.html), [`useAsyncAction`](./use-async-action.html)',
              'Debounced/throttled computed refs and race-safe async actions with `AbortSignal`',
            ],
            [
              'Store',
              '[`defineStore`](./define-store.html)',
              'Same-page singleton state, opt-in persistence, microtask batch writes, and `<head>` anti-flash hydration',
            ],
            [
              'DOM & Observers',
              '[`useElementEffect`](./use-element-effect.html), [`useEventListener`](./use-event-listener.html), [`useResizeObserver`](./use-resize-observer.html), [`useIntersectionObserver`](./use-intersection-observer.html), [`useClickOutside`](./use-click-outside.html), [`useMediaQuery`](./use-media-query.html)',
              'Element effects, event listeners, resize/viewport observers, outside clicks, and media queries',
            ],
          ],
        },
        code: {
          lang: 'bash',
          title: 'Install package',
          content: 'pnpm add @vue-static-template/use',
        },
      },
      {
        id: 'reactivity-architecture',
        heading: 'Reactivity Architecture & Import Rules',
        badge: 'Lazy Proxy kernel',
        paragraphs: [
          'In Vue Static Template, local non-escaping scalar `ref()` and `computed()` calls are erased at compile time (0 B runtime). When a page imports `@vue-static-template/use` or a custom external `useXxx` composable, the compiler attaches a single shared lazy Proxy kernel ([`@vue-static-template/core/reactivity`](../framework/api/reactivity-core.html), ~`3.7 KB gzip` after tree-shaking). Pure static pages keep emitting 0 B JS.',
          'Inside `.vue` files, import reactivity primitives from [`vite-plugin-vue-static`](../framework/api/vite-plugin.html). Inside standalone `.ts` composables or store modules, import them from [`@vue-static-template/core/reactivity`](../framework/api/reactivity-core.html). Never import runtime symbols from `vue`.',
          'Name custom composables and store hooks returned by `defineStore()` with a `useXxx` prefix (`/^use[A-Z]/`) so the compiler recognizes them as browser composables.',
        ],
        table: {
          headers: ['File Type', 'Canonical Imports', 'Role'],
          rows: [
            [
              'Site `.vue` component',
              '`vite-plugin-vue-static` + `@vue-static-template/use`',
              'Erases local scalars to 0 B and mounts one shared kernel only when hooks are used',
            ],
            [
              'Standalone `.ts` composable / library',
              '`@vue-static-template/core/reactivity` + `@vue-static-template/use`',
              'Shares one reactivity instance across Dev and Build without depending on `vue`',
            ],
            [
              'Store module (`src/stores/*.ts`)',
              '`defineStore` (`@vue-static-template/use`)',
              'Static `persist` and `htmlAttrs` trigger automatic per-page `<head>` anti-flash injection',
            ],
          ],
        },
        code: {
          lang: 'vue',
          title: 'Composing hooks inside a .vue component',
          content: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import { useDebounce, useLocalStorage } from '@vue-static-template/use'

const savedQuery = useLocalStorage('docs:last-query', '')
const keyword = ref(savedQuery.value)
const debounced = useDebounce(keyword, 250)

watch(debounced, (value) => {
  savedQuery.value = value
})
</script>

<template>
  <input v-model="keyword" type="search" placeholder="Search..." />
</template>`,
        },
      },
    ],
  },
  {
    slug: 'state-and-async',
    kind: 'guide',
    category: 'guides',
    title: 'State, Timing & Async Guide',
    navLabel: 'State & Async',
    shortDesc:
      'How to choose between ref, storage hooks, debounce/throttle, async actions, and stores.',
    summary:
      'Pick the right state or async composable for your static site based on scope, persistence needs, and concurrency behavior.',
    sections: [
      {
        id: 'decision-matrix',
        heading: 'State Management Matrix',
        paragraphs: [
          'Vue Static Template stays 0 B JS by default. When you need client interactivity, pick the smallest tool that fits:',
        ],
        table: {
          headers: ['Requirement', 'Recommended API', 'Why'],
          rows: [
            [
              'Local temporary scalar state',
              '`ref()` (compile-time erased)',
              'Produces 0 B runtime when non-escaping',
            ],
            [
              'Single value persisted across reloads',
              '[`useLocalStorage`](./use-local-storage.html)',
              'Same-page sync, cross-tab sync, and custom serializers',
            ],
            [
              'Single value scoped to the current tab',
              '[`useSessionStorage`](./use-session-storage.html)',
              'Clears automatically when the tab closes',
            ],
            [
              'Rate-limiting input or scroll events',
              '[`useDebounce`](./use-debounce.html) / [`useThrottle`](./use-throttle.html)',
              'Accepts `MaybeRefOrGetter<T>` with `.stop()` timer cleanup',
            ],
            [
              'Abortable, race-safe async requests',
              '[`useAsyncAction`](./use-async-action.html)',
              'Injects `{ signal }` and discards stale responses',
            ],
            [
              'Shared state or anti-flash theme hydration',
              '[`defineStore`](./define-store.html)',
              'Detached-scope singleton with opt-in `persist` and `htmlAttrs`',
            ],
          ],
        },
      },
      {
        id: 'storage-notes',
        heading: 'Serialization & SSR Safety',
        paragraphs: [
          '`useLocalStorage` and `useSessionStorage` pass strings through directly and serialize other values with `JSON.parse` / `JSON.stringify`. For `Set`, `Map`, or `Date`, provide a custom `StorageSerializer<T>` (see the [`useLocalStorage` custom serializer example](./use-local-storage.html#custom-serializer)).',
          'Plain object and array `defaultValue` inputs are cloned with `structuredClone` so deep mutations never corrupt the fallback default. Private browsing and SSR environments fall back cleanly to an in-memory `ref`.',
        ],
      },
    ],
  },
  {
    slug: 'store',
    kind: 'guide',
    category: 'guides',
    title: 'Store & Anti-Flash Hydration',
    navLabel: 'Store & Anti-Flash',
    shortDesc:
      'Shared state architecture, live sync demo, and build-time <head> attribute hydration.',
    summary:
      'Learn how defineStore combines detached-scope singletons, opt-in Web Storage persistence, and vite-plugin-vue-static <head> injection for flicker-free cross-page themes and shared state.',
    demo: 'store',
    sections: [
      {
        id: 'store-head-hydration',
        heading: 'Zero-Flash <head> Attribute Hydration',
        badge: 'Build-time injection',
        paragraphs: [
          'In a static multi-page site (MPA), user preferences like theme mode, sidebar state, or font scale usually live in `localStorage`. Waiting for module scripts to execute before updating `<html>` causes a visible flash or layout shift.',
          "When [`defineStore()`](./define-store.html) declares static `persist` (`'local'` or `'session'`) and `htmlAttrs` with the default JSON serializer, [`vite-plugin-vue-static`](../framework/api/vite-plugin.html) analyzes the per-page dependency graph and injects a tiny synchronous script at the top of `<head>` only on pages that use the store.",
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
        tip: {
          variant: 'accent',
          title: 'Full API & Examples',
          body: 'See the [`defineStore` API page](./define-store.html) for full TypeScript definitions, `pick`/`omit` filtering, `theme.ts`, and `cart.ts` examples.',
        },
      },
    ],
  },
  {
    slug: 'dom',
    kind: 'guide',
    category: 'guides',
    title: 'DOM Effects & Observers Guide',
    navLabel: 'DOM & Observers',
    shortDesc:
      'Unified target resolution, SSR safety, and cleanup semantics across all 6 DOM hooks.',
    summary:
      'All six DOM composables share unified target resolution, SSR-safe degradation, and automatic cleanup for zero-VDOM .vue components.',
    sections: [
      {
        id: 'target-resolution',
        heading: 'Target Resolution & Cleanup',
        paragraphs: [
          'Every element and event composable accepts [`useTemplateRef()`](../framework/api/dom-and-async.html), a `Ref`, a raw DOM instance, or a getter function. Changing or clearing the target automatically tears down the previous listener or observer.',
          'During build time or SSR when `window`, `document`, or Observer constructors are missing, every hook returns a no-op stop handle without throwing.',
        ],
        table: {
          headers: ['Composable', 'Primary Use Case', 'Cleanup Behavior'],
          rows: [
            [
              '[`useElementEffect`](./use-element-effect.html)',
              'Initialize & tear down charts or canvas instances',
              'Cleanup callback + stop handle (`onWatcherCleanup(stop, true)`)',
            ],
            [
              '[`useEventListener`](./use-event-listener.html)',
              'Window shortcuts, scroll, or element events',
              'Automatic `removeEventListener` + `stop()`',
            ],
            [
              '[`useResizeObserver`](./use-resize-observer.html)',
              'Observe single or multiple element dimensions',
              'Automatic `observer.disconnect()` + `stop()`',
            ],
            [
              '[`useIntersectionObserver`](./use-intersection-observer.html)',
              'Track viewport or scroll container intersection',
              'Automatic `observer.disconnect()` + `stop()`',
            ],
            [
              '[`useClickOutside`](./use-click-outside.html)',
              'Dismiss dropdowns, popovers, or drawers',
              'Capture listener cleanup + `stop()`',
            ],
            [
              '[`useMediaQuery`](./use-media-query.html)',
              'Reactive `window.matchMedia` tracking',
              'Automatic `change` listener removal + `.stop()`',
            ],
          ],
        },
      },
    ],
  },
]
