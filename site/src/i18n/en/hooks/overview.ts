import type { DocEntry } from '../../../data/doc-types.js'

export const enHooksOverviewDoc: DocEntry = {
  slug: 'overview',
  group: 'Getting Started',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'Overview & Reactivity Architecture',
  summary:
    '@vue-static-template/use is the official on-demand composables package for Vue Static Template. Built on @vue-static-template/core/reactivity with zero vue runtime dependency, full tree-shaking, SSR/SSG safety, and cross-page persistence.',
  sections: [
    {
      id: 'use-install-and-overview',
      heading: 'Installation & Exports',
      badge: 'Optional package',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use shared base types',
        content: `export interface ReadonlyRef<T = unknown> {
  readonly value: T
}

export type MaybeRefOrGetter<T = unknown> = T | ReadonlyRef<T> | (() => T)`,
      },
      paragraphs: [
        'Install with `pnpm add @vue-static-template/use`. This package depends directly on the `./reactivity` entry of `@vue-static-template/core`, has zero `vue` dependency, and declares `sideEffects: false` so unused composables are fully tree-shaken during Vite builds.',
        'All browser-facing composables degrade safely during build time and SSR when `window`, `document`, Web Storage, `matchMedia`, or native Observer APIs are unavailable. Side-effecting composables clean up automatically on watcher cleanup. Except for `useElementEffect`, all others also register `_onScopeDispose`. `defineStore()` runs inside a detached scope and is cleaned up explicitly with `$dispose()`.',
        'Functions that accept element targets recognize `Ref`, plain `{ value }` boxes from `useTemplateRef()`, and getter functions. Functions that accept values resolve `MaybeRefOrGetter<T>` via `isRef()` and getters.',
      ],
      table: {
        headers: ['Category', 'Exports', 'Description'],
        rows: [
          [
            'Persistent state',
            '`useLocalStorage`, `useSessionStorage`',
            'SSR/SSG-safe Web Storage refs with same-page sync, cross-tab sync, and custom serializers',
          ],
          [
            'Timing & async',
            '`useDebounce`, `useThrottle`, `useAsyncAction`',
            'Debounced and throttled ComputedRefs with `.stop()`, plus race-safe async actions injecting `{ signal }`',
          ],
          [
            'Shared store',
            '`defineStore`',
            'Same-page singleton state with opt-in `local`/`session` persistence, microtask batch writes, and `htmlAttrs` anti-flash hydration',
          ],
          [
            'DOM & events',
            '`useElementEffect`, `useEventListener`, `useResizeObserver`, `useIntersectionObserver`, `useClickOutside`, `useMediaQuery`',
            'Element effects, event listeners, resize and intersection observers, outside-click detection, and media queries',
          ],
        ],
      },
      code: {
        lang: 'bash',
        title: 'Install @vue-static-template/use',
        content: 'pnpm add @vue-static-template/use',
      },
    },
    {
      id: 'use-reactivity-architecture',
      heading: 'Reactivity Architecture & Import Rules',
      badge: 'Lightweight signal core',
      paragraphs: [
        'In Vue Static Template, local non-escaping scalar `ref()` and `computed()` calls are erased at compile time (0 B runtime). When a page imports `@vue-static-template/use` or a custom external `useXxx` composable, the compiler automatically attaches a single shared lightweight signal core (`@vue-static-template/core/reactivity`, about 3.7 KB gzip after tree-shaking). Pure static pages continue emitting 0 B JS.',
        'Inside `.vue` files, import reactivity primitives from `vite-plugin-vue-static`. Inside standalone `.ts` composables or store modules, import them from `@vue-static-template/core/reactivity` (or `vite-plugin-vue-static`). Never import runtime symbols from `vue`.',
        'Name custom composables and functions returned by `defineStore()` with a `useXxx` prefix (`/^use[A-Z]/`) so the compiler recognizes them as browser composable calls.',
      ],
      table: {
        headers: ['File Type', 'Canonical Imports', 'Role'],
        rows: [
          [
            'Site `.vue` component',
            '`vite-plugin-vue-static` + `@vue-static-template/use`',
            'Compile-time analysis erases local scalars to 0 B and mounts the shared signal core only when hooks are used',
          ],
          [
            'Standalone `.ts` composable or UI library',
            '`@vue-static-template/core/reactivity` + `@vue-static-template/use`',
            'Shares one reactivity instance across Dev and Build without depending on `vue`',
          ],
          [
            'Shared store module (`src/stores/*.ts`)',
            '`defineStore` (`@vue-static-template/use`)',
            'When `persist` and `htmlAttrs` are static literals, the plugin injects an anti-flash `<head>` script per page',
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
    {
      id: 'use-reading-order',
      heading: 'Choose a Guide by Use Case',
      paragraphs: [
        'Jump straight to the section matching your task for full TypeScript signatures and runnable examples:',
      ],
      table: {
        headers: ['Guide', 'Covered APIs', 'Typical Use Cases'],
        rows: [
          [
            '[Storage, Timing & Async](./state-and-async.html)',
            '`useLocalStorage`, `useSessionStorage`, `useDebounce`, `useThrottle`, `useAsyncAction`',
            'Form draft persistence, debounced search inputs, throttled scroll handlers, and abortable requests',
          ],
          [
            '[defineStore & Anti-Flash Hydration](./store.html)',
            '`defineStore`, `$id`, `$reset`, `$dispose`, `htmlAttrs`',
            'Shared cart state, sidebar preferences, and flicker-free cross-page theme switching',
          ],
          [
            '[DOM Effects, Events & Observers](./dom.html)',
            '`useElementEffect`, `useEventListener`, `useResizeObserver`, `useIntersectionObserver`, `useClickOutside`, `useMediaQuery`',
            'Third-party chart setup/teardown, global shortcuts, size and viewport tracking, click-outside popovers',
          ],
        ],
      },
    },
  ],
}
