# `@vue-static-template/use`

面向 Vue Static Template 的按需浏览器与响应式组合式函数包。直接基于 `@vue-static-template/core/reactivity` 构建，零 `'vue'` 依赖，`sideEffects: false` 支持完整 Tree-shaking，并在组件或作用域销毁时自动清理副作用。

API 参考：[`@vue-static-template/use`](https://bosens-china.github.io/Vue-static-template/hooks/overview.html)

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

- `defineStore(id, setup, options?)`：同页单例共享 Store，默认仅内存（按需配 `persist: 'local' | 'session'` 开启跨页持久化与微任务批写入，配 `htmlAttrs` 自动启用首屏防闪烁注入），未使用页面保持 0 B。
- `useLocalStorage(key, defaultValue, options?)`：SSR/SSG 安全的持久化 `Ref<T>`，支持同页多组件实时同步、跨标签页同步和自定义序列化器。
- `useSessionStorage(key, defaultValue, options?)`：SSR/SSG 安全的 `sessionStorage` 持久化 `Ref<T>`，支持同页多组件实时同步和自定义序列化器。
- `useDebounce(source, delay?, options?)`：基于 `MaybeRefOrGetter<T>` 生成防抖 `Ref`，支持 `maxWait`。
- `useThrottle(source, interval?, options?)`：基于 `MaybeRefOrGetter<T>` 生成节流 `Ref`，支持 `leading` 和 `trailing`。

### 状态管理选型推荐

| 需求                         | 优先使用                                            |
| ---------------------------- | --------------------------------------------------- |
| 组件自己的临时状态           | `ref`                                               |
| 单个需要持久化的独立值       | `useLocalStorage`                                   |
| 单个需要会话保存的值         | `useSessionStorage`                                 |
| 多组件共享业务状态和操作     | `defineStore`                                       |
| 多个关联字段需要统一持久化   | `defineStore`（配 `persist: 'local' \| 'session'`） |
| 需要首屏 HTML 属性恢复防闪烁 | `defineStore`（配 `persist` + `htmlAttrs`）         |

### 共享 Store（`defineStore`）

`defineStore(id, setup, options?)` 面向多页静态站的跨组件和跨页状态共享：

- **同页单例 + 按需跨页持久化**：按 `id` 惰性创建每窗口单例；默认 `persist: false`（避免把 `loading`、`error` 或弹窗开关意外存进磁盘）。显式设置 `persist: 'local'` 或 `'session'` 后启用跨页持久化（默认键 `'vst:store:' + id`，`'local'` 时默认跨标签页同步），写入默认 `flush: 'post'` 微任务批合并并在 `pagehide` / `visibilitychange(hidden)` 时自动刷盘防丢。
- **自动筛选与 JSON 安全提示**：开启持久化时自动保存 `setup()` 返回的可写 `ref` 和 `shallowRef`，自动跳过 `computed` 和操作函数，并支持 `pick` 或 `omit` 精细筛选；默认 JSON 序列化仅保证 JSON 安全类型，开发阶段写入 `Map`、`Set` 或 `Date` 等值时会自动告警，提示配置 `serializer` 或排除该字段。
- **`htmlAttrs` 与首屏防闪烁**：通过 `htmlAttrs` 将字段同步为 `document.documentElement` 属性（`false`、`null` 或 `undefined` 时移除属性）。显式配置 `persist: 'local' | 'session'` 并搭配 `vite-plugin-vue-static` 时，插件会自动向用到该 Store 的页面 `<head>` 注入防闪烁恢复脚本；未使用的页面保持 0 B 注入。
- **内置成员与 Tree-shaking**：每个 Store 实例提供只读 `$id`、`$reset()`（恢复初始快照并同步存储）和 `$dispose()`（停止内部作用域、刷出待写队列并从注册表移除）；未使用的 Store 经 `/* @__NO_SIDE_EFFECTS__ */` 彻底 Tree-shaking，保持 0 B。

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
    persist: 'local',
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
