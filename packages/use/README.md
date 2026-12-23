# `@vue-static-template/use`

Tree-shakable, zero-VDOM browser and reactivity composables for Vue Static Template, built directly on `@vue-static-template/core/reactivity` with zero `'vue'` dependency.

## Installation

```bash
pnpm add @vue-static-template/use
```

## Composables

### DOM

- `useElementEffect(target, setup, options?)` — runs `watchEffect` with automatic cleanup whenever a target element mounts, changes, or unmounts.
- `useEventListener([target], event, listener, options?)` — reactive event listener with automatic cleanup via `onWatcherCleanup` and a returned stop handle.
- `useResizeObserver(target, callback, options?)` — reactive `ResizeObserver` wrapper supporting single or multiple targets.
- `useIntersectionObserver(target, callback, options?)` — reactive `IntersectionObserver` wrapper supporting reactive `target` and `root`.
- `useClickOutside(target, handler, options?)` — detects clicks outside a target element with optional `ignore` selectors/elements.
- `useMediaQuery(query)` — reactive `ComputedRef<boolean>` tracking `window.matchMedia(query)` with `.stop()`.

### State

- `useLocalStorage(key, defaultValue, options?)` — SSR-safe persistent `Ref<T>` backed by `localStorage`, cross-tab sync, and custom serializer support.
- `useSessionStorage(key, defaultValue, options?)` — SSR-safe persistent `Ref<T>` backed by `sessionStorage` with custom serializer support.
- `useDebounce(source, delay?, options?)` — reactive debounced ref derived from `MaybeRefOrGetter<T>` with optional `maxWait`.
- `useThrottle(source, interval?, options?)` — reactive throttled ref derived from `MaybeRefOrGetter<T>` with `leading` and `trailing` options.

### Async

`useAsyncAction(fn, options?)` returns `{ execute, data, error, pending, reset }`. Each call to `execute(...args)` invokes `fn({ signal }, ...args)` with a fresh `AbortSignal`.

```ts
import { useAsyncAction } from '@vue-static-template/use'

const search = useAsyncAction(async ({ signal }, keyword: string, page = 1) => {
  const query = new URLSearchParams({ keyword, page: String(page) })
  const response = await fetch(`/api/search?${query}`, { signal })
  if (!response.ok) throw new Error(response.statusText)
  return response.json()
})

search.execute('Vue') // page defaults to 1
search.execute('Vue', 2) // cancels the previous request
```

A new call, `reset()`, watcher cleanup, or scope disposal aborts the pending signal. Pass it to `fetch` to cancel the request. The hook ignores stale results even if the operation ignores the signal.

If your action has arguments but does not need cancellation, keep the context slot, e.g. `useAsyncAction(async (_ctx, id: string) => loadItem(id))`. For a separately declared callback, import `type AsyncActionContext` to annotate the first parameter.

## Usage

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside, useLocalStorage } from '@vue-static-template/use'

const panel = useTemplateRef<HTMLElement>('panel')
const theme = useLocalStorage('theme', 'light')

useClickOutside(panel, () => {
  // close menu
})
</script>
```

All composables are SSR/SSG-safe when `window`, `document`, or web storage APIs are absent, and `sideEffects: false` guarantees unused composables are completely tree-shaken away.

## License

[MIT](../../LICENSE)
