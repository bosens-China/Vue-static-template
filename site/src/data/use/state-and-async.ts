import type { DocEntry } from '../doc-types.js'
import { useStateAndAsyncSections } from '../api/use/state-and-async.js'

export const useStateAndAsyncDoc: DocEntry = {
  slug: 'state-and-async',
  group: '状态与异步',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: '持久化状态、时序与异步',
  summary:
    '覆盖 useLocalStorage、useSessionStorage、useDebounce、useThrottle 与 useAsyncAction，提供 SSR/SSG 安全的 Web Storage 同步、防抖节流与带 AbortSignal 竞态保护的异步请求封装。',
  sections: useStateAndAsyncSections,
}
