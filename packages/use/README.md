# `@vue-static-template/use`

面向 Vue Static Template 的按需浏览器与响应式组合式函数包。直接基于 `@vue-static-template/core/reactivity` 构建，零 `'vue'` 依赖，`sideEffects: false` 支持完整 Tree-shaking，并在组件或作用域销毁时自动清理副作用。

API 参考：[`@vue-static-template/use`](https://bosens-china.github.io/Vue-static-template/api/use.html)

## 安装

```bash
pnpm add @vue-static-template/use
```

## 组合式函数一览

### DOM 与事件

- `useElementEffect(target, setup, options?)`：基于 `watchEffect` 监听目标元素挂载、切换与卸载，自动执行清理函数。
- `useEventListener([target], event, listener, options?)`：响应式事件监听，通过 `onWatcherCleanup` 自动解绑并返回手动停止句柄。
- `useResizeObserver(target, callback, options?)`：响应式 `ResizeObserver` 封装，支持单元素或多元素监听。
- `useIntersectionObserver(target, callback, options?)`：响应式 `IntersectionObserver` 封装，支持响应式 `target` 和 `root`。
- `useClickOutside(target, handler, options?)`：检测目标元素外部点击，支持通过 `ignore` 排除指定选择器或元素。
- `useMediaQuery(query)`：监听 `window.matchMedia(query)`，返回带 `.stop()` 的 `ComputedRef<boolean>`。

### 状态、Store 与节流防抖

- `defineStore(id, setup, options?)`：同页单例、默认 `localStorage` 跨页持久化与跨标签页同步的轻量 Store，支持 `htmlAttrs` 首屏防闪烁注入，未使用页面保持 0 B。
- `useLocalStorage(key, defaultValue, options?)`：SSR/SSG 安全的持久化 `Ref<T>`，支持同页多组件实时同步、跨标签页同步和自定义序列化器。
- `useSessionStorage(key, defaultValue, options?)`：SSR/SSG 安全的 `sessionStorage` 持久化 `Ref<T>`，支持同页多组件实时同步和自定义序列化器。
- `useDebounce(source, delay?, options?)`：基于 `MaybeRefOrGetter<T>` 生成防抖 `Ref`，支持 `maxWait`。
- `useThrottle(source, interval?, options?)`：基于 `MaybeRefOrGetter<T>` 生成节流 `Ref`，支持 `leading` 和 `trailing`。

### 共享 Store（`defineStore`）

`defineStore(id, setup, options?)` 面向多页静态站的跨组件和跨页状态共享，默认开箱即用：

- **同页单例 + 跨页持久化 + 跨标签页同步**：按 `id` 惰性创建每窗口单例；默认 `persist: 'local'`（也可设为 `'session'` 或 `false`）、存储键 `'vst:store:' + id`，并在 `persist === 'local'` 时默认监听 `storage` 事件同步其他标签页。
- **自动筛选持久化字段**：自动持久化 `setup()` 返回的可写 `ref` 和 `shallowRef`，自动跳过 `computed` 和操作函数；需要精细控制时可用 `pick` 或 `omit`。
- **`htmlAttrs` 与首屏防闪烁**：通过 `htmlAttrs` 将字段同步为 `document.documentElement` 属性（`false`、`null` 或 `undefined` 时移除属性）。搭配 `vite-plugin-vue-static` 时，插件会自动向用到该 Store 的页面 `<head>` 注入防闪烁恢复脚本；未使用的页面保持 0 B 注入。
- **内置成员与 Tree-shaking**：每个 Store 实例提供只读 `$id`、`$reset()`（恢复初始快照并同步存储）和 `$dispose()`（停止内部作用域并从注册表移除）；未使用的 Store 经 `/* @__NO_SIDE_EFFECTS__ */` 彻底 Tree-shaking，保持 0 B。

```ts
// src/stores/theme.ts
import { computed, ref } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref<'light' | 'dark'>('light')
    const isDark = computed(() => mode.value === 'dark')

    function toggle() {
      mode.value = mode.value === 'dark' ? 'light' : 'dark'
    }

    return { mode, isDark, toggle }
  },
  {
    htmlAttrs: { mode: 'data-theme' },
  },
)
```

```vue
<!-- src/components/ThemeSwitch.vue -->
<script setup lang="ts">
import { useThemeStore } from '@/stores/theme'

const theme = useThemeStore()
</script>

<template>
  <button type="button" :aria-pressed="theme.isDark.value" @click="theme.toggle">
    {{ theme.isDark.value ? '切换浅色' : '切换深色' }}
  </button>
  <button type="button" @click="theme.$reset">重置</button>
</template>
```

> 导出的 Store 调用函数请遵循 `useXxx` 命名规范（如 `useThemeStore`），以便 SFC 编译器按浏览器组合式函数识别。

### 异步操作

`useAsyncAction(fn, options?)` 返回 `{ execute, data, error, pending, reset }`。每次调用 `execute(...args)` 都会向回调传入新的 `{ signal }` 首参（`AbortSignal`）以及后续业务参数：

```ts
import { useAsyncAction } from '@vue-static-template/use'

const search = useAsyncAction(async ({ signal }, keyword: string, page = 1) => {
  const query = new URLSearchParams({ keyword, page: String(page) })
  const response = await fetch(`/api/search?${query}`, { signal })
  if (!response.ok) throw new Error(response.statusText)
  return response.json()
})

search.execute('Vue') // page 默认为 1
search.execute('Vue', 2) // 自动取消上一次未完成的请求
```

再次调用、执行 `reset()`、清理侦听器或销毁作用域时，都会中止当前 `signal` 并忽略过期结果。即使回调参数用不到取消信号，也请保留首参占位（例如 `async (_ctx, id: string) => loadItem(id)`）；单独声明回调时，可导入 `type AsyncActionContext` 标注首参。

## 在 SFC 中使用

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside, useLocalStorage } from '@vue-static-template/use'

const panel = useTemplateRef<HTMLElement>('panel')
const theme = useLocalStorage('theme', 'light')

useClickOutside(panel, () => {
  // 关闭菜单
})
</script>
```

所有函数在缺少 `window`、`document` 或 Web Storage 的构建期/SSR 环境中均安全降级，未使用的函数会在构建时彻底 Tree-shaking 移除。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
