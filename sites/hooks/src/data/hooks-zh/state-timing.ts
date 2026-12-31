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

export const zhStateTimingHooks: HooksPageEntry[] = [
  {
    slug: 'use-local-storage',
    kind: 'hook',
    category: 'state',
    title: 'useLocalStorage',
    navLabel: 'useLocalStorage',
    shortDesc: 'SSR/SSG 安全的 localStorage 双向同步 Ref，支持同页与跨标签页同步。',
    summary:
      '返回与 localStorage 双向同步的深层响应式 Ref<T>，支持同页多组件实时同步、跨标签页同步、微任务批写入与自定义序列化器。',
    meta: {
      category: '状态与存储',
      pkg: '@vue-static-template/use',
      cleanup: '自动清理监听并刷盘',
      ssr: 'SSR 安全回退内存 ref',
    },
    demo: 'local-storage',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与说明',
        signature: SIG_LOCAL_STORAGE_SHORT,
        fullTypes: SIG_STORAGE_TYPES,
        paragraphs: [
          '默认对字符串直通存储，对其他类型使用 `JSON.parse` 和 `JSON.stringify`；写入 `undefined`（或在未提供自定义 `serializer` 时写入 `null`）会调用 `removeItem(key)`。',
          '普通对象或数组形式的 `defaultValue` 会先经 `structuredClone` 克隆，确保深层修改不会污染清空存储后恢复的默认值。同一页面多个组件监听相同 `key` 时实时同步，默认同时监听跨标签页 `storage` 事件。',
          '缺少 `window` 或访问 `localStorage` 抛错（如隐私模式受限）时安全回退为内存 `ref(defaultValue)` 并通过 `onError` 上报。',
        ],
        table: {
          headers: ['选项', '类型和默认值', '说明'],
          rows: [
            [
              'serializer?',
              'StorageSerializer<T>',
              '自定义 read / write 序列化器（如 Set、Map、Date）',
            ],
            [
              'listenToStorageChanges?',
              'boolean（默认 true）',
              '监听存储变更；设为 false 会同时关闭跨标签页与同页多组件同步',
            ],
            ['onError?', '(error: unknown) => void', '捕获访问、读取、解析或写入存储时的异常'],
            [
              'flush?',
              "'post' | 'sync'（默认同步写入）",
              "设为 'post' 时在微任务内合并高频连续变更的磁盘写入",
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '持久化侧栏偏好设置',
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
    onError: (err) => console.warn('存储不可用', err),
  },
)

function increaseFont() {
  prefs.value.fontSize += 1
}
</script>

<template>
  <button type="button" @click="increaseFont">
    字号：{{ prefs.fontSize }}px
  </button>
</template>`,
        },
        paragraphs: [],
      },
      {
        id: 'custom-serializer',
        heading: '自定义 StorageSerializer 示例',
        paragraphs: [
          '当需要持久化 `Set`、`Map` 或 `Date` 等非 JSON 原生类型时，传入实现了 `read` 与 `write` 的序列化器：',
        ],
        code: {
          lang: 'ts',
          title: '持久化 Set<string>',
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
      { label: '状态与异步选型指南', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'use-session-storage',
    kind: 'hook',
    category: 'state',
    title: 'useSessionStorage',
    navLabel: 'useSessionStorage',
    shortDesc: '仅限当前标签页会话的 sessionStorage 响应式 Ref，同页多组件实时同步。',
    summary:
      '与 useLocalStorage 共用同一套读写、序列化、异常兜底与深层侦听实现，底层改为 window.sessionStorage。',
    meta: {
      category: '状态与存储',
      pkg: '@vue-static-template/use',
      cleanup: '自动清理监听并刷盘',
      ssr: 'SSR 安全回退内存 ref',
    },
    demo: 'session-storage',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与说明',
        signature: SIG_SESSION_STORAGE_SHORT,
        fullTypes: SIG_STORAGE_TYPES,
        paragraphs: [
          '省略 `listenToStorageChanges` 时默认保持同页多组件实时同步，并跳过跨标签页 `storage` 事件监听（`sessionStorage` 仅在当前标签页内有效）；若显式设为 `false`，则会同时关闭同页多组件同步。',
          '其余选项、`StorageSerializer<T>` 与 SSR / SSG 降级语义与 [`useLocalStorage`](./use-local-storage.html) 完全一致。',
        ],
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '在当前会话内保留筛选词',
          content: `<script setup lang="ts">
import { useSessionStorage } from '@vue-static-template/use'

const filterKeyword = useSessionStorage('search:draft', '')

function clearFilter() {
  filterKeyword.value = ''
}
</script>

<template>
  <input v-model="filterKeyword" type="search" placeholder="筛选关键词..." />
  <button type="button" @click="clearFilter">清空</button>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useLocalStorage', href: './use-local-storage.html' },
      { label: '状态与异步选型指南', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'use-debounce',
    kind: 'hook',
    category: 'timing',
    title: 'useDebounce',
    navLabel: 'useDebounce',
    shortDesc: '基于 MaybeRefOrGetter 的防抖只读计算属性，支持 maxWait 与 .stop()。',
    summary:
      '生成防抖后的只读 ComputedRef 并附带 .stop() 句柄，适合搜索输入、远程联想与高频表单校验。',
    meta: {
      category: '时序与异步',
      pkg: '@vue-static-template/use',
      cleanup: '自动清除定时器与侦听',
      ssr: 'SSR 安全',
    },
    demo: 'debounce',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与参数',
        signature: SIG_DEBOUNCE_SHORT,
        fullTypes: SIG_DEBOUNCE_TYPES,
        paragraphs: [
          '每次源值变化都会重置延迟定时器；`delay <= 0` 或 `maxWait <= 0` 时立即同步更新。调用 `.stop()`、侦听器清理或作用域自动销毁时会清除所有未触发定时器并停止内部侦听。',
        ],
        table: {
          headers: ['参数 / 选项', '类型和默认值', '说明'],
          rows: [
            ['source', 'MaybeRefOrGetter<T>', '待防抖的 Ref、ComputedRef 或 getter'],
            [
              'delay?',
              'MaybeRefOrGetter<number>（默认 200）',
              '防抖等待毫秒数，支持响应式动态调整',
            ],
            [
              'options.maxWait?',
              'MaybeRefOrGetter<number>',
              '连续触发期间强制刷新的最大等待毫秒数',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '搜索词 300ms 防抖',
          content: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import { useDebounce } from '@vue-static-template/use'

const keyword = ref('')
const debouncedKeyword = useDebounce(keyword, 300, { maxWait: 1000 })

watch(debouncedKeyword, (value) => {
  if (value.trim()) console.log('发起搜索：', value)
})
</script>

<template>
  <input v-model="keyword" type="search" placeholder="输入关键词..." />
  <p>防抖值：{{ debouncedKeyword }}</p>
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
    shortDesc: '基于 MaybeRefOrGetter 的节流只读计算属性，支持 leading / trailing。',
    summary:
      '生成节流后的只读 ComputedRef 并附带 .stop() 句柄，适合滚动位置、拖拽与实时指标降频更新。',
    meta: {
      category: '时序与异步',
      pkg: '@vue-static-template/use',
      cleanup: '自动清除定时器与侦听',
      ssr: 'SSR 安全',
    },
    demo: 'throttle',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与参数',
        signature: SIG_THROTTLE_SHORT,
        fullTypes: SIG_THROTTLE_TYPES,
        paragraphs: [
          '默认同时启用前沿触发（`leading: true`）和尾沿补发（`trailing: true`）。当两者均为 `false` 时不更新值；`interval <= 0` 时立即更新。',
        ],
        table: {
          headers: ['参数 / 选项', '类型和默认值', '说明'],
          rows: [
            ['source', 'MaybeRefOrGetter<T>', '待节流的 Ref、ComputedRef 或 getter'],
            [
              'interval?',
              'MaybeRefOrGetter<number>（默认 200）',
              '节流间隔毫秒数，支持响应式动态调整',
            ],
            ['options.leading?', 'boolean（默认 true）', '是否在冷却窗口开始时立即输出首个值'],
            ['options.trailing?', 'boolean（默认 true）', '是否在冷却窗口结束时补发最新值'],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '节流更新滚动位置',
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
  <span>当前滚动：{{ throttledY }} px</span>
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
