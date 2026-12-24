import type { DocSection } from '../../doc-types.js'

export const useStateAndAsyncSections: DocSection[] = [
  {
    id: 'use-local-storage',
    heading: 'useLocalStorage(key, defaultValue, options?)',
    badge: '持久化状态',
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
      '返回与 `localStorage` 双向同步的深层响应式 `Ref<T>`。默认对字符串使用直通序列化，对其他类型使用 `JSON.parse` 和 `JSON.stringify`；写入 `undefined`（或在未提供自定义 `serializer` 时写入 `null`）会调用 `removeItem(key)`。',
      "普通对象或数组形式的 `defaultValue` 会先经 `structuredClone` 克隆，确保深层修改不会污染清空存储后恢复的默认值。同一页面内的多个组件监听相同 `key` 时会通过页内订阅实时同步；默认同时启用跨标签页 `storage` 事件同步；`flush` 未指定时本地变更同步写盘，设为 `'post'` 时仅合并微任务内的磁盘写入。",
      '缺少 `window` 或访问 `localStorage` 抛错（如隐私模式受限）时安全回退为内存 `ref(defaultValue)`，并通过 `onError` 上报异常。作用域销毁或侦听器清理时会停止侦听、刷出待写队列并移除事件监听。',
    ],
    table: {
      headers: ['选项', '类型和默认值', '说明'],
      rows: [
        [
          'serializer?',
          'StorageSerializer<T>',
          '自定义 read / write 序列化器（如 Set、Map 或日期对象）',
        ],
        [
          'listenToStorageChanges?',
          'boolean（localStorage 默认 true）',
          '监听存储变更同步（显式设为 false 会同时关闭跨标签页与同页多组件同步）',
        ],
        ['onError?', '(error: unknown) => void', '捕获访问、读取、解析或写入存储时的异常'],
        [
          'flush?',
          "'post' | 'sync'（默认同步写入）",
          "设为 'post' 时在微任务内合并高频连续变更的磁盘写入",
        ],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：持久化对象设置并处理异常',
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
    onError: (err) => console.warn('存储不可用', err),
  },
)

prefs.value.fontSize = 16`,
    },
  },
  {
    id: 'use-session-storage',
    heading: 'useSessionStorage(key, defaultValue, options?)',
    badge: '持久化状态',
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
      '与 `useLocalStorage()` 共用同一套读写、序列化、同页多组件实时同步、异常兜底和深层侦听实现，底层改为 `window.sessionStorage`。',
      '省略 `listenToStorageChanges` 时默认保持同页多组件实时同步，并跳过跨标签页 `storage` 事件监听（会话存储仅在当前标签页内有效）；若显式设为 `false`，则会同时关闭同页多组件同步。其余参数、`StorageSerializer<T>` 和 SSR / SSG 降级语义完全一致。',
    ],
    code: {
      lang: 'ts',
      title: '示例：在当前会话内保留筛选条件',
      content: `import { useSessionStorage } from '@vue-static-template/use'

const filterKeyword = useSessionStorage('search:draft', '')

filterKeyword.value = 'vite'`,
    },
  },
  {
    id: 'use-debounce',
    heading: 'useDebounce(source, delay?, options?)',
    badge: '时序控制',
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
      '基于 `MaybeRefOrGetter<T>` 生成防抖后的只读计算属性，并附带 `.stop()` 手动停止句柄。每次源值同步变化都会重置延迟定时器；`delay <= 0` 或 `maxWait <= 0` 时立即同步更新。',
      '调用 `.stop()`、侦听器清理或作用域销毁时会清除所有未触发的定时器并停止内部侦听。',
    ],
    table: {
      headers: ['参数 / 选项', '类型和默认值', '说明'],
      rows: [
        ['source', 'MaybeRefOrGetter<T>', '待防抖的 Ref、ComputedRef 或 getter'],
        ['delay?', 'MaybeRefOrGetter<number>（默认 200）', '防抖等待毫秒数，支持响应式动态调整'],
        ['options.maxWait?', 'MaybeRefOrGetter<number>', '连续触发期间强制刷新的最大等待毫秒数'],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：对搜索词做 300 ms 防抖',
      content: `import { ref, watch } from '@vue-static-template/core/reactivity'
import { useDebounce } from '@vue-static-template/use'

const keyword = ref('')
const debouncedKeyword = useDebounce(keyword, 300, { maxWait: 1000 })

watch(debouncedKeyword, (value) => {
  console.log('触发搜索：', value)
})`,
    },
  },
  {
    id: 'use-throttle',
    heading: 'useThrottle(source, interval?, options?)',
    badge: '时序控制',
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
      '基于 `MaybeRefOrGetter<T>` 生成节流后的只读计算属性，并附带 `.stop()` 手动停止句柄。默认同时启用前沿触发（`leading: true`）和尾沿补发（`trailing: true`）。',
      '当 `leading` 与 `trailing` 均为 `false` 时不更新值；`interval <= 0` 时立即更新。调用 `.stop()`、侦听器清理或作用域销毁时会自动清除冷却定时器并停止内部侦听。',
    ],
    table: {
      headers: ['参数 / 选项', '类型和默认值', '说明'],
      rows: [
        ['source', 'MaybeRefOrGetter<T>', '待节流的 Ref、ComputedRef 或 getter'],
        ['interval?', 'MaybeRefOrGetter<number>（默认 200）', '节流间隔毫秒数，支持响应式动态调整'],
        ['options.leading?', 'boolean（默认 true）', '是否在冷却窗口开始时立即输出首个值'],
        ['options.trailing?', 'boolean（默认 true）', '是否在冷却窗口结束时补发最新值'],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：限制滚动位置更新频率',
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
    badge: '异步竞态保护',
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
      '封装带竞态保护和中止信号的异步操作，返回 `{ execute, data, error, pending, reset }`。每次调用 `execute(...args)` 都会创建新的 `AbortController`，并将 `{ signal }` 作为回调的首个参数传入，业务参数从第二个参数开始接收。',
      '再次调用 `execute()`、执行 `reset()`、清理外层侦听器或销毁作用域时，都会递增请求序号并调用 `abort()` 中止旧请求，同时忽略过期响应与错误。若 `abort` 监听回调同步触发了 `reset()` 或新请求，本次执行会立即返回 `undefined` 而不会覆盖最新状态。',
      '即使回调不使用 `signal`，也请保留首参占位（例如 `async (_ctx, id: string) => loadItem(id)`）；单独定义回调时可导入 `type AsyncActionContext` 标注首参。',
    ],
    table: {
      headers: ['选项 / 返回字段', '类型', '说明'],
      rows: [
        ['initialData?', 'TData', 'data 的初始值，以及 reset() 与 resetOnExecute 时恢复的值'],
        [
          'resetOnExecute?',
          'boolean（默认 false）',
          '每次 execute() 开始时将 data 重置为 initialData',
        ],
        [
          'throwOnError?',
          'boolean（默认 false）',
          '为 true 时除写入 error 外继续向上抛出（过期请求不抛）',
        ],
        [
          'execute',
          '(...args: TArgs) => Promise<TData | undefined>',
          '发起操作并自动取消前一次未完成请求',
        ],
        ['data / error / pending', 'ShallowRef', '浅层响应式结果、错误和进行中状态'],
        ['reset()', '() => void', '中止当前请求并重置 data、error 和 pending'],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：带自动中止的搜索请求',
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

await search.execute('Vue') // page 默认为 1
await search.execute('Vue', 2) // 自动取消上一次未完成的请求`,
    },
  },
]
