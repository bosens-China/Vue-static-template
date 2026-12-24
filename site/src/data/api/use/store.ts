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
      "默认开启 `localStorage` 跨页持久化（`persist: 'local'`）与跨标签页 `storage` 事件同步，存储键默认为 `'vst:store:' + id`。`defineStore()` 会在运行时自动持久化 `setup()` 返回的所有可写 `ref` 和 `shallowRef`，并自动跳过 `computed` 与操作函数；可通过 `pick` 或 `omit` 进一步筛选需要持久化的字段。",
      "配置 `htmlAttrs` 后，Store 会响应式同步指定字段（支持 `ref` 和 `computed`）到 `document.documentElement` 属性：值为 `false`、`null` 或 `undefined` 时移除属性，其余值以 `String(value)` 写入。配合 `vite-plugin-vue-static` 且使用静态 `persist`（`'local'` 或 `'session'`）与默认 JSON 序列化器时，插件会在开发与构建期自动向使用该 Store 的页面 `<head>` 注入极简内联脚本，在首帧绘制前恢复已持久化的可写 `ref` 字段对应的 `<html>` 属性避免闪烁（`computed` 字段不会写入 Web Storage，将在脚本加载后同步），未使用该 Store 的页面保持 0 B 注入。",
      '返回的 Store 实例附带只读 `$id`、`$reset()`（将全部可写 `ref` 恢复为初始快照并同步写回存储）和 `$dispose()`（停止内部作用域、刷出待写队列、移除监听并从注册表注销）。在缺少 `window` 或访问 Web Storage 抛错的环境中自动安全降级为内存状态，存取异常通过 `onError` 上报。',
    ],
    table: {
      headers: ['选项 / 内置成员', '类型和默认值', '说明'],
      rows: [
        [
          'persist?',
          "'local' | 'session' | false（默认 'local'）",
          "持久化存储区域：'local' 写入 localStorage，'session' 写入 sessionStorage，false 仅保留同页内存单例",
        ],
        ['key?', "string（默认 'vst:store:' + id）", '自定义 Web Storage 存储键名'],
        ['pick?', 'readonly StoreKey<T>[]', '仅持久化指定的可写 ref 字段'],
        ['omit?', 'readonly StoreKey<T>[]', '从持久化字段中排除指定的可写 ref（如临时弹层状态）'],
        [
          'htmlAttrs?',
          'Partial<Record<StoreKey<T>, string>>',
          '将字段值同步为 document.documentElement 属性，并自动启用 vite-plugin-vue-static 首屏防闪烁注入',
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
          "'sync' | 'post'（默认 'sync'）",
          "设为 'post' 时在微任务内合并高频连续变更的磁盘写入",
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
    // 默认 persist: 'local'，存储键为 'vst:store:theme'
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
        title: 'src/stores/cart.ts（用 omit 跳过临时界面状态）',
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
    // items 自动持久化到 localStorage，totalCount 和 add 自动跳过，drawerOpen 通过 omit 排除
    omit: ['drawerOpen'],
  },
)`,
      },
    ],
    tip: {
      title: '命名约定与静态检测提示',
      body: '导出的 Store 调用函数请遵循 useXxx 命名规范（如 useThemeStore），编译器才能在 .vue 中按浏览器组合式函数处理。使用 htmlAttrs 自动防闪烁注入时，请将 id、persist、key 和 htmlAttrs 写为静态字面量，便于 vite-plugin-vue-static 在构建期静态识别。',
    },
  },
]
