import {
  SIG_ASYNC_ACTION_SHORT,
  SIG_ASYNC_ACTION_TYPES,
  SIG_DEFINE_STORE_SHORT,
  SIG_DEFINE_STORE_TYPES,
} from '../signatures/async-store.js'
import type { HooksPageEntry } from '../types.js'

export const zhAsyncStoreHooks: HooksPageEntry[] = [
  {
    slug: 'use-async-action',
    kind: 'hook',
    category: 'timing',
    title: 'useAsyncAction',
    navLabel: 'useAsyncAction',
    shortDesc: '带 AbortSignal 自动取消与竞态保护的异步操作封装。',
    summary:
      '返回 { execute, data, error, pending, reset }，自动取消上一次未完成的请求并丢弃过期响应。',
    meta: {
      category: '时序与异步',
      pkg: '@vue-static-template/use',
      cleanup: '自动中止进行中请求',
      ssr: 'SSR 安全',
    },
    demo: 'async-action',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与选项',
        signature: SIG_ASYNC_ACTION_SHORT,
        fullTypes: SIG_ASYNC_ACTION_TYPES,
        paragraphs: [
          '每次调用 `execute(...args)` 都会创建新的 `AbortController`，并将 `{ signal }` 作为回调首参传入，业务参数从第二个参数开始接收。',
          '再次调用 `execute()`、执行 `reset()`、清理外层侦听器或作用域自动销毁时，都会递增请求序号并调用 `abort()` 中止旧请求，忽略过期响应与错误。若 `abort` 回调同步触发 `reset()` 或新请求，本次执行会立即返回 `undefined`。',
          '即使回调不使用 `signal`，也请保留首参占位（例如 `async (_ctx, id: string) => loadItem(id)`）；单独声明回调时可导入 `type AsyncActionContext` 标注首参。',
        ],
        table: {
          headers: ['选项 / 返回字段', '类型', '说明'],
          rows: [
            ['initialData?', 'TData', 'data 的初始值，也是 reset() 与 resetOnExecute 恢复的值'],
            [
              'resetOnExecute?',
              'boolean（默认 false）',
              '每次 execute() 开始时重置 data 为 initialData',
            ],
            [
              'throwOnError?',
              'boolean（默认 false）',
              '为 true 时除写入 error 外继续抛出（过期请求不抛）',
            ],
            [
              'execute',
              '(...args: TArgs) => Promise<TData | undefined>',
              '发起操作并取消上一次未完成请求',
            ],
            ['data / error / pending', 'ShallowRef', '浅层响应式结果、错误和进行中状态'],
            ['reset()', '() => void', '中止当前请求并重置 data、error 和 pending'],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '带自动取消的搜索请求',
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
  <input v-model="query" type="search" placeholder="输入关键词..." />
  <button type="button" :disabled="search.pending.value" @click="runSearch">
    {{ search.pending.value ? '搜索中…' : '搜索' }}
  </button>
  <p v-if="search.error.value">{{ String(search.error.value) }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useDebounce', href: './use-debounce.html' },
      { label: '状态与异步选型指南', href: './state-and-async.html' },
    ],
  },
  {
    slug: 'define-store',
    kind: 'hook',
    category: 'store',
    title: 'defineStore',
    navLabel: 'defineStore',
    shortDesc: '同页单例共享状态，按需开启 local/session 持久化与首屏防闪烁。',
    summary:
      '基于独立分离作用域的轻量 Store：支持同页多组件实时联动、pick/omit 字段筛选、微任务批写入，以及搭配 vite-plugin-vue-static 的零闪烁 <head> 属性水合。',
    meta: {
      category: '共享 Store',
      pkg: '@vue-static-template/use',
      cleanup: '独立作用域，$dispose() 销毁',
      ssr: 'SSR 安全回退内存单例',
    },
    demo: 'store',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与选项',
        signature: SIG_DEFINE_STORE_SHORT,
        fullTypes: SIG_DEFINE_STORE_TYPES,
        paragraphs: [
          '按 `id` 惰性创建每窗口单例；未调用该 Store 的页面经 `/* @__NO_SIDE_EFFECTS__ */` 彻底 Tree-shaking 保持 0 B 开销。',
          "默认 `persist: false`（仅内存共享，避免把 `loading`、`error` 或弹窗状态写入磁盘）。显式配置 `persist: 'local'` 或 `'session'` 后启用跨页持久化（默认键 `'vst:store:' + id`），写入默认 `flush: 'post'` 在微任务中合并变更并在 `pagehide` / `visibilitychange(hidden)` 时自动刷盘。",
          '运行时自动持久化 `setup()` 返回的可写 `ref` 和 `shallowRef`，跳过 `computed` 与操作函数；支持 `pick` / `omit` 筛选字段。默认 JSON 序列化在开发阶段检测到 `Map`、`Set`、`Date` 或 `RegExp` 时会发出告警。',
          '内置成员 `$id` 只读；`$reset()` 将所有可写 `ref` 恢复为克隆的初始快照，**仅当至少一个持久化字段值实际发生变化时才调度存储写入**；`$dispose()` 停止内部作用域、刷出待写队列、移除监听并从注册表注销。',
        ],
        table: {
          headers: ['选项 / 成员', '类型和默认值', '说明'],
          rows: [
            [
              'persist?',
              "'local' | 'session' | false（默认 false）",
              '选择 localStorage、sessionStorage 或仅内存',
            ],
            ['key?', "string（默认 'vst:store:' + id）", '自定义 Web Storage 键名'],
            ['pick? / omit?', 'readonly StoreKey<T>[]', '精确白名单或黑名单筛选持久化字段'],
            [
              'htmlAttrs?',
              'Partial<Record<StoreKey<T>, string>>',
              '将字段同步为 <html> 属性；配合静态 persist 自动启用 <head> 防闪烁注入',
            ],
            [
              'serializer?',
              'StorageSerializer<Record<string, unknown>>',
              '自定义序列化器（开启后跳过自动 <head> 注入）',
            ],
            [
              'listenToStorageChanges?',
              "boolean（默认 persist === 'local'）",
              '是否监听跨标签页 storage 事件',
            ],
            ['onError?', '(error: unknown) => void', '捕获存储访问、解析与写入异常'],
            [
              'flush?',
              "'post' | 'sync'（默认 'post'）",
              '默认微任务批写入并在离页刷盘；sync 立即落盘',
            ],
            [
              '$id / $reset() / $dispose()',
              'StoreBuiltins',
              '实例标识、恢复初始快照、显式销毁作用域',
            ],
          ],
        },
        tip: {
          variant: 'warning',
          title: '命名约定与静态字面量要求',
          body: '导出的 Store 调用函数请遵循 `useXxx` 命名规范（如 `useThemeStore`）。使用 `htmlAttrs` 自动防闪烁注入时，请将 `id`、`persist`、`key` 与 `htmlAttrs` 写为静态字面量，便于 [`vite-plugin-vue-static`](../framework/api/vite-plugin.html) 在构建期识别。',
        },
      },
      {
        id: 'usage',
        heading: '完整示例：主题切换与购物车',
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
    {{ theme.isDark.value ? '切换浅色' : '切换深色' }}
  </button>
  <button type="button" @click="theme.$reset">恢复默认</button>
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
      { label: 'Store 与首屏防闪烁机制', href: './store.html' },
      { label: 'useLocalStorage', href: './use-local-storage.html' },
      {
        label: 'vite-plugin-vue-static 配置',
        href: '../framework/api/vite-plugin.html',
        external: true,
      },
    ],
  },
]
