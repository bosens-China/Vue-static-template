import type { DocEntry } from '../../../data/doc-types.js'

export const enHooksStateAndAsyncDoc: DocEntry = {
  slug: 'state-and-async',
  group: 'State & Async',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'Storage, Timing & Async',
  summary:
    'Covers useLocalStorage, useSessionStorage, useDebounce, useThrottle, and useAsyncAction for SSR/SSG-safe persistence, rate limiting, and AbortSignal-backed async flows.',
  sections: [
    {
      id: 'use-local-storage',
      heading: 'useLocalStorage(key, defaultValue, options?)',
      badge: 'Persistent state',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export interface StorageSerializer<T> {
  read: (raw: string) => T
  write: (value: T) => string
}

export interface UseStorageOptions<T> {
  serializer?: StorageSerializer<T>
  listenToStorageChanges?: boolean
  onError?: (error: unknown) => void
  flush?: WatchFlush
}

export function useLocalStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T>`,
      },
      paragraphs: [
        'Returns a deep reactive `Ref<T>` kept in two-way sync with `localStorage`. Strings pass through directly while other types use `JSON.parse` and `JSON.stringify`. Writing `undefined` (or `null` without a custom `serializer`) calls `removeItem(key)`.',
        "Plain object and array `defaultValue` inputs are cloned with `structuredClone` so deep mutations never corrupt the fallback default. Multiple components on the same page sharing a `key` stay synced via in-page subscriptions, and cross-tab `storage` events are enabled by default. Writes happen synchronously unless `flush: 'post'` is passed to batch disk writes within a microtask.",
        'When `window` is unavailable or `localStorage` throws (such as restricted private mode), it falls back to an in-memory `ref(defaultValue)` and reports the error through `onError`. Disposal stops watching, flushes queued writes, and removes listeners.',
      ],
      table: {
        headers: ['Option', 'Type & Default', 'Description'],
        rows: [
          [
            'serializer?',
            'StorageSerializer<T>',
            'Custom read/write serializer (for example Set, Map, or Date)',
          ],
          [
            'listenToStorageChanges?',
            'boolean (default true for localStorage)',
            'Sync storage updates (passing false disables both cross-tab and same-page sync)',
          ],
          [
            'onError?',
            '(error: unknown) => void',
            'Handles storage access, read, parse, or write errors',
          ],
          [
            'flush?',
            "'post' | 'sync' (sync by default)",
            "Pass 'post' to coalesce frequent writes within a microtask",
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: 'Example: persist object preferences with error handling',
        content: `import { useLocalStorage } from '@vue-static-template/use'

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

prefs.value.fontSize = 16`,
      },
    },
    {
      id: 'use-session-storage',
      heading: 'useSessionStorage(key, defaultValue, options?)',
      badge: 'Persistent state',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export function useSessionStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T>`,
      },
      paragraphs: [
        'Shares the same read/write, serialization, same-page sync, error fallback, and deep watching implementation as `useLocalStorage()`, backed by `window.sessionStorage`.',
        'When `listenToStorageChanges` is omitted, same-page multi-component sync stays enabled while cross-tab `storage` listeners are skipped (session storage is tab-scoped). Passing `false` explicitly disables same-page sync too. All other options, `StorageSerializer<T>`, and SSR/SSG behavior match `useLocalStorage()`.',
      ],
      code: {
        lang: 'ts',
        title: 'Example: keep a filter draft for the current tab session',
        content: `import { useSessionStorage } from '@vue-static-template/use'

const filterKeyword = useSessionStorage('search:draft', '')

filterKeyword.value = 'vite'`,
      },
    },
    {
      id: 'use-debounce',
      heading: 'useDebounce(source, delay?, options?)',
      badge: 'Timing',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export interface UseDebounceOptions {
  maxWait?: MaybeRefOrGetter<number>
}

export interface UseDebounceReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}

export function useDebounce<T>(
  source: MaybeRefOrGetter<T>,
  delay: MaybeRefOrGetter<number> = 200,
  options?: UseDebounceOptions,
): UseDebounceReturn<T>`,
      },
      paragraphs: [
        'Creates a debounced readonly computed ref from `MaybeRefOrGetter<T>` with a `.stop()` handle. Each synchronous source change resets the timer. Setting `delay <= 0` or `maxWait <= 0` updates immediately.',
        'Calling `.stop()`, watcher cleanup, or scope disposal clears pending timers and stops the internal watcher.',
      ],
      table: {
        headers: ['Parameter / Option', 'Type & Default', 'Description'],
        rows: [
          ['source', 'MaybeRefOrGetter<T>', 'Ref, ComputedRef, or getter to debounce'],
          [
            'delay?',
            'MaybeRefOrGetter<number> (default 200)',
            'Delay in milliseconds; supports reactive updates',
          ],
          [
            'options.maxWait?',
            'MaybeRefOrGetter<number>',
            'Maximum wait in milliseconds before forcing an update during continuous input',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: 'Example: debounce search queries by 300 ms',
        content: `import { ref, watch } from '@vue-static-template/core/reactivity'
import { useDebounce } from '@vue-static-template/use'

const keyword = ref('')
const debouncedKeyword = useDebounce(keyword, 300, { maxWait: 1000 })

watch(debouncedKeyword, (value) => {
  console.log('Search:', value)
})`,
      },
    },
    {
      id: 'use-throttle',
      heading: 'useThrottle(source, interval?, options?)',
      badge: 'Timing',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export interface UseThrottleOptions {
  leading?: boolean
  trailing?: boolean
}

export interface UseThrottleReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}

export function useThrottle<T>(
  source: MaybeRefOrGetter<T>,
  interval: MaybeRefOrGetter<number> = 200,
  options?: UseThrottleOptions,
): UseThrottleReturn<T>`,
      },
      paragraphs: [
        'Creates a throttled readonly computed ref from `MaybeRefOrGetter<T>` with a `.stop()` handle. Both leading (`leading: true`) and trailing (`trailing: true`) emissions are enabled by default.',
        'When both `leading` and `trailing` are `false`, no updates are emitted. When `interval <= 0`, updates propagate synchronously. Disposal clears the cooldown timer and stops the internal watcher.',
      ],
      table: {
        headers: ['Parameter / Option', 'Type & Default', 'Description'],
        rows: [
          ['source', 'MaybeRefOrGetter<T>', 'Ref, ComputedRef, or getter to throttle'],
          [
            'interval?',
            'MaybeRefOrGetter<number> (default 200)',
            'Throttle interval in milliseconds; supports reactive updates',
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
      code: {
        lang: 'ts',
        title: 'Example: throttle scroll position updates',
        content: `import { ref } from '@vue-static-template/core/reactivity'
import { useEventListener, useThrottle } from '@vue-static-template/use'

const scrollY = ref(0)
const throttledY = useThrottle(scrollY, 150)

useEventListener('scroll', () => {
  scrollY.value = window.scrollY
})

console.log(throttledY.value)`,
      },
    },
    {
      id: 'use-async-action',
      heading: 'useAsyncAction(fn, options?)',
      badge: 'Race-safe async',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use',
        content: `export interface AsyncActionContext {
  readonly signal: AbortSignal
}

export type AsyncActionArgs<TFn extends (...args: never[]) => Promise<unknown>> =
  Parameters<TFn> extends [unknown, ...infer Rest] ? Rest : []

export interface UseAsyncActionOptions<TData> {
  initialData?: TData
  resetOnExecute?: boolean
  throwOnError?: boolean
}

export interface UseAsyncActionReturn<TData, TArgs extends unknown[]> {
  execute: (...args: TArgs) => Promise<TData | undefined>
  data: ShallowRef<TData | undefined>
  error: ShallowRef<unknown>
  pending: ShallowRef<boolean>
  reset: () => void
}

export function useAsyncAction<
  TFn extends (context: AsyncActionContext, ...args: never[]) => Promise<unknown>,
>(
  fn: TFn,
  options?: UseAsyncActionOptions<Awaited<ReturnType<TFn>>>,
): UseAsyncActionReturn<Awaited<ReturnType<TFn>>, AsyncActionArgs<TFn>>`,
      },
      paragraphs: [
        'Wraps an async operation with race protection and cancellation, returning `{ execute, data, error, pending, reset }`. Each `execute(...args)` call creates a fresh `AbortController` and passes `{ signal }` as the first argument; your own parameters follow from the second argument onward.',
        'Calling `execute()` again, calling `reset()`, watcher cleanup, or scope disposal increments the request sequence and calls `abort()` on the previous request, discarding stale results and errors. If an `abort` handler synchronously triggers `reset()` or another run, the cancelled run returns `undefined` without overwriting newer state.',
        'Even if your callback ignores `signal`, keep the first parameter placeholder (for example `async (_ctx, id: string) => loadItem(id)`). When typing a standalone callback, import `type AsyncActionContext`.',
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
            'Runs the action and cancels any previous in-flight request',
          ],
          [
            'data / error / pending',
            'ShallowRef',
            'Shallow reactive result, error, and loading flag',
          ],
          [
            'reset()',
            '() => void',
            'Aborts the active request and resets data, error, and pending',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: 'Example: abortable search request',
        content: `import { useAsyncAction, type AsyncActionContext } from '@vue-static-template/use'

interface SearchResult {
  items: string[]
}

async function fetchSearch(
  { signal }: AsyncActionContext,
  keyword: string,
  page = 1,
): Promise<SearchResult> {
  const query = new URLSearchParams({ keyword, page: String(page) })
  const response = await fetch(\`/api/search?\${query}\`, { signal })
  if (!response.ok) throw new Error(response.statusText)
  return response.json() as Promise<SearchResult>
}

const search = useAsyncAction(fetchSearch, { resetOnExecute: true })

await search.execute('Vue') // page defaults to 1
await search.execute('Vue', 2) // automatically cancels the first request`,
      },
    },
  ],
}
