import type { DocSection } from '../../doc-types.js'

export const useStoreSections: DocSection[] = [
  {
    id: 'define-store',
    heading: 'defineStore(id, setup, options?)',
    badge: '跨页共享 Store',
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
      '定义按 `id` 惰性初始化的轻量 Store，并在独立分离作用域内维护每窗口单例。同一页面的多个组件调用同一个 `useXxxStore()` 时共享同一份响应式状态，修改后实时联动；未调用该 Store 的页面经 Tree-shaking 保持 0 B 开销。',
      "默认 `persist: false`（仅同页内存共享，避免意外把 `loading`、`error` 或弹窗状态写入磁盘）。显式配置 `persist: 'local'` 或 `'session'` 后启用跨页持久化（存储键默认 `'vst:store:' + id`，`'local'` 时默认跨标签页 `storage` 同步），写入默认 `flush: 'post'` 在微任务中合并高频变更，并在 `pagehide` 与 `visibilitychange(hidden)` 时自动刷盘，不影响同步 DOM 更新与读取。",
      '`defineStore()` 在运行时自动持久化 `setup()` 返回的可写 `ref` 和 `shallowRef`，并跳过 `computed` 与操作函数；可通过 `pick` 或 `omit` 精细筛选持久化字段。默认序列化仅保证 JSON 安全类型，开发阶段检测到 `Map`、`Set`、`Date` 或 `RegExp` 等非 JSON 值时会发出控制台告警（生产构建自动 Tree-shaking 移除该检查），请配合自定义 `serializer` 或 `pick`/`omit` 处理。',
      "配置 `htmlAttrs` 后，Store 会响应式同步指定字段（支持 `ref` 和 `computed`）到 `document.documentElement` 属性：值为 `false`、`null` 或 `undefined` 时移除属性，其余值以 `String(value)` 写入。显式开启静态 `persist`（`'local'` 或 `'session'`）且使用默认 JSON 序列化器时，`vite-plugin-vue-static` 会在开发与构建期自动向用到该 Store 的页面 `<head>` 注入极简内联脚本，在首帧绘制前恢复已持久化的可写 `ref` 字段对应的 `<html>` 属性避免闪烁（`computed` 字段不会写入 Web Storage，将在脚本加载后同步），未使用该 Store 的页面保持 0 B 注入。",
      '返回的 Store 实例附带只读 `$id`、`$reset()`（将全部可写 `ref` 恢复为初始快照并同步写回存储）和 `$dispose()`（停止内部作用域、刷出待写队列、移除监听并从注册表注销）。在缺少 `window` 或访问 Web Storage 抛错的环境中自动安全降级为内存状态，存取异常通过 `onError` 上报。',
    ],
    table: {
      headers: ['选项 / 内置成员', '类型和默认值', '说明'],
      rows: [
        [
          'persist?',
          "'local' | 'session' | false（默认 false）",
          "持久化存储区域：默认 false 仅保留同页内存单例；设为 'local' 写入 localStorage，'session' 写入 sessionStorage",
        ],
        ['key?', "string（默认 'vst:store:' + id）", '自定义 Web Storage 存储键名'],
        ['pick?', 'readonly StoreKey<T>[]', '仅持久化指定的可写 ref 字段'],
        ['omit?', 'readonly StoreKey<T>[]', '从持久化字段中排除指定的可写 ref（如临时弹层状态）'],
        [
          'htmlAttrs?',
          'Partial<Record<StoreKey<T>, string>>',
          "将字段值同步为 document.documentElement 属性；配合 persist: 'local' | 'session' 自动启用 vite-plugin-vue-static 首屏防闪烁注入",
        ],
        [
          'serializer?',
          'StorageSerializer<Record<string, unknown>>',
          '自定义整体 JSON 对象的读写序列化器（配置自定义序列化器时跳过自动 <head> 注入）',
        ],
        [
          'listenToStorageChanges?',
          "boolean（默认 persist === 'local'）",
          '是否监听 window storage 事件同步其他标签页变更',
        ],
        ['onError?', '(error: unknown) => void', '捕获访问、读取、解析或写入存储时的异常'],
        [
          'flush?',
          "'post' | 'sync'（默认 'post'）",
          "默认 'post' 在微任务内合并连续写入并在离页（pagehide / visibilitychange）自动刷盘；设为 'sync' 立即同步落盘",
        ],
        ['$id', 'readonly string', '当前 Store 的唯一标识'],
        ['$reset()', '() => void', '将所有可写 ref 恢复为克隆的初始值，并同步持久化字段'],
        ['$dispose()', '() => void', '停止内部作用域、刷出待写变更并从注册表移除该 Store'],
      ],
    },
    codes: [
      {
        lang: 'ts',
        title: 'src/stores/theme.ts（跨页主题 Store + htmlAttrs 首屏防闪烁）',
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
    persist: 'local', // 存储键默认为 'vst:store:theme'
    // vite-plugin-vue-static 自动在用到的页面 <head> 注入防闪烁脚本
    htmlAttrs: { mode: 'data-theme' },
  },
)`,
      },
      {
        lang: 'vue',
        title: 'src/components/ThemeSwitch.vue（同页多组件实时共享）',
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
        title: 'src/stores/cart.ts（显式 persist + pick 仅持久化业务数据）',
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
    // 只持久化 items，避免临时抽屉开关状态写入 localStorage
    pick: ['items'],
  },
)`,
      },
    ],
    tip: {
      variant: 'warning',
      title: '命名约定与静态检测提示',
      body: '导出的 Store 调用函数请遵循 useXxx 命名规范（如 useThemeStore），编译器才能在 .vue 中按浏览器组合式函数处理。使用 htmlAttrs 自动防闪烁注入时，请将 id、persist、key 和 htmlAttrs 写为静态字面量，便于 vite-plugin-vue-static 在构建期静态识别。',
    },
  },
]
