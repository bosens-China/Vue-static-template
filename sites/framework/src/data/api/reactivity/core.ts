import type { ApiPageDoc } from '../types.js'

export const reactivityCoreApiPage: ApiPageDoc = {
  slug: 'reactivity-core',
  group: '响应式 API',
  title: '响应式：核心',
  summary:
    '用于声明组件交互状态、派生计算与副作用侦听的核心原语。可证明安全的局部标量保持 0 B 擦除，深层状态与侦听按需共享单份惰性 Proxy 内核。',
  importHint:
    "import { ref, computed, watch, watchEffect, onWatcherCleanup, nextTick } from 'vite-plugin-vue-static'",
  items: [
    {
      id: 'ref',
      name: 'ref<T>(value?)',
      badge: '0 B 擦除 / 信号内核',
      summary: '接受一个内部值，返回一个可读写的响应式引用对象，通过 `.value` 读写。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function ref<T>(value: T): Ref<T>
function ref<T = undefined>(): Ref<T | undefined>

interface Ref<T> {
  value: T
}`,
      },
      details: [
        '当局部 `ref` 初值与后续写入均为基本类型且无引用逃逸时，编译器在构建期擦除导入并降维为原生 `let` 与合并后的精准 DOM 更新函数（0 B 运行时）。',
        '当持有普通 Object、Array、`Map` 或 `Set`、发生引用逃逸，或组件使用了 `watch`/`watchEffect`/外部 `useXxx` 时，自动切换至单份共享的惰性深层 `Proxy` 内核（`@vue-static-template/core/reactivity`，Tree-shaking 后 `gzip` 约 3.7 KB）。',
        '信号模式下普通对象内嵌套的 `Ref` 自动解包；Array、`Map` 和 `Set` 内保留显式 `.value`。',
        '须单变量独立声明（禁止 `const a = ref(0), b = ref(1)`），且不提供 `reactive()`——对象状态统一用 `ref()`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '局部标量计数器（0 B 运行时擦除）',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const count = ref(0)

function increment() {
  count.value++
}
</script>

<template>
  <button type="button" @click="increment">点击 {{ count }} 次</button>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 轻响应式与两档切换',
          path: 'framework/docs/reactivity.html#reactivity-fundamentals',
        },
        { label: 'shallowRef()', path: 'framework/api/reactivity-utilities.html#shallow-ref' },
      ],
    },
    {
      id: 'computed',
      name: 'computed<T>(getter)',
      badge: '0 B 擦除 / 信号内核',
      summary: '接受一个只读 getter 函数，返回根据响应式依赖自动缓存和更新的 `ComputedRef`。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function computed<T>(getter: () => T): ComputedRef<T>

interface ComputedRef<T> {
  readonly value: T
}`,
      },
      details: [
        '仅支持只读计算函数 `computed(() => expr)`；可写 `computed({ get, set })` 会触发 `INVALID_COMPUTED`。',
        '在 0 B 擦除档降维为普通 getter 函数；在信号档具备惰性求值缓存与异常恢复能力，依赖变化时自动失效重算。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '根据 ref 派生按钮禁用态',
          content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(0)
const isZero = computed(() => count.value === 0)

function reset() {
  count.value = 0
}
</script>

<template>
  <button type="button" :disabled="isZero" @click="reset">重置（{{ count }}）</button>
</template>`,
        },
      ],
      seeAlso: [
        { label: 'ref()', path: 'framework/api/reactivity-core.html#ref' },
        { label: '指南 · 轻响应式', path: 'framework/docs/reactivity.html' },
      ],
    },
    {
      id: 'watch',
      name: 'watch(source, callback, options?)',
      badge: '信号内核',
      summary: '显式侦听一个或多个响应式数据源，在源变化时执行回调并返回停止侦听句柄。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function watch<T>(
  source: WatchSource<T>,
  cb: WatchCallback<T, T | undefined>,
  options?: WatchOptions,
): WatchStopHandle
function watch<T extends readonly WatchSource<unknown>[]>(
  sources: readonly [...T],
  cb: WatchCallback<
    { -readonly [K in keyof T]: T[K] extends WatchSource<infer V> ? V : never },
    { -readonly [K in keyof T]: T[K] extends WatchSource<infer V> ? V : never } | undefined
  >,
  options?: WatchOptions,
): WatchStopHandle`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 WatchSource / WatchOptions / WatchCallback 类型定义',
        content: `type WatchSource<T = unknown> = Ref<T> | ShallowRef<T> | ComputedRef<T> | (() => T)
type OnCleanup = (cleanupFn: () => void) => void
type WatchCallback<V = unknown, OV = unknown> = (
  value: V,
  oldValue: OV,
  onCleanup: OnCleanup,
) => void
type WatchStopHandle = () => void

interface WatchOptions {
  immediate?: boolean
  once?: boolean
  deep?: boolean | number
  flush?: 'post' | 'sync'
}`,
      },
      details: [
        '支持单个 `Ref`、`ShallowRef`、`ComputedRef`、getter 函数以及多源数组；回调内部默认不追踪额外依赖。',
        "默认 `flush: 'post'` 通过微任务队列合并同轮连续写入（DOM `effect()` 仍同步更新）；需立即触发时传入 `flush: 'sync'`。不支持 `flush: 'pre'`（触发 `UNSUPPORTED_WATCH_FLUSH`）。",
        '`deep` 支持布尔值或正整数深度上限；下次触发或调用返回的 `stop()` 前会自动执行通过 `onCleanup` 注册的清理函数。',
        '若副作用仅需在按钮点击等交互时执行，优先直接写在事件处理函数中，可避免引入信号内核。',
      ],
      tables: [
        {
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            ['`immediate?`', '`boolean`（默认 `false`）', '创建侦听器时立即执行一次回调'],
            ['`once?`', '`boolean`（默认 `false`）', '首次触发回调后自动停止侦听'],
            ['`deep?`', '`boolean | number`（默认 `false`）', '开启深层遍历追踪或指定最大遍历深度'],
            ['`flush?`', "`'post' | 'sync'`（默认 `'post'`）", '微任务批处理或同步立即执行'],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: '侦听关键词变化并在重跑前取消旧请求',
          content: `import { ref, watch } from 'vite-plugin-vue-static'

const query = ref('')

watch(query, (next, _prev, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  fetch(\`/api/search?q=\${encodeURIComponent(next)}\`, { signal: controller.signal })
})`,
        },
      ],
      seeAlso: [
        { label: 'watchEffect()', path: 'framework/api/reactivity-core.html#watch-effect' },
        {
          label: 'onWatcherCleanup()',
          path: 'framework/api/reactivity-core.html#on-watcher-cleanup',
        },
        { label: '外部 · Hooks · useAsyncAction', path: 'hooks/state-and-async.html' },
      ],
    },
    {
      id: 'watch-effect',
      name: 'watchEffect(effect, options?)',
      badge: '信号内核',
      summary: '立即运行函数并自动追踪其同步读取的响应式依赖，依赖变化时重新执行。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function watchEffect(
  fn: (onCleanup: OnCleanup) => void,
  options?: { flush?: 'post' | 'sync' },
): WatchStopHandle`,
      },
      details: [
        "首次同步执行以收集依赖，后续变更默认按 `flush: 'post'` 微任务批处理；同样禁止 `flush: 'pre'`。",
        '重跑或调用返回句柄停止前自动执行 `onCleanup` 注册的清理回调。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '自动追踪并同步文档主题类名',
          content: `import { ref, watchEffect } from 'vite-plugin-vue-static'

const theme = ref<'light' | 'dark'>('light')

const stop = watchEffect(() => {
  document.documentElement.dataset.theme = theme.value
})`,
        },
      ],
      seeAlso: [
        { label: 'watch()', path: 'framework/api/reactivity-core.html#watch' },
        { label: '外部 · Hooks · useElementEffect', path: 'hooks/dom.html' },
      ],
    },
    {
      id: 'on-watcher-cleanup',
      name: 'onWatcherCleanup(cleanupFn, failSilently?)',
      badge: '信号内核',
      summary:
        '在 `watch()` 或 `watchEffect()` 的同步执行阶段注册清理函数，方便在嵌套辅助函数中解耦资源回收。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function onWatcherCleanup(
  cleanupFn: () => void,
  failSilently?: boolean,
): void`,
      },
      details: [
        '必须在 `watch` 或 `watchEffect` 回调的同步阶段调用（`await` 之后调用无效）。',
        '下次侦听器重新触发或被停止时自动执行 `cleanupFn`；在无活跃侦听器上下文时默认告警，`failSilently: true` 可静默忽略。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '在辅助函数内部注册定时清理',
          content: `import { onWatcherCleanup, watchEffect } from 'vite-plugin-vue-static'

function pollStatus(url: string) {
  const timer = setInterval(() => fetch(url), 5000)
  onWatcherCleanup(() => clearInterval(timer))
}

watchEffect(() => {
  pollStatus('/status.json')
})`,
        },
      ],
      seeAlso: [
        { label: 'watch()', path: 'framework/api/reactivity-core.html#watch' },
        { label: 'watchEffect()', path: 'framework/api/reactivity-core.html#watch-effect' },
      ],
    },
    {
      id: 'next-tick',
      name: 'nextTick(fn?)',
      badge: '信号内核',
      summary: '等待当前微任务队列中的待执行侦听器（`watch` / `watchEffect`）刷新完毕。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function nextTick<T = void, R = void>(
  fn?: () => R | PromiseLike<R>,
): Promise<Awaited<R>>`,
      },
      details: [
        "模板 DOM `effect()` 始终同步更新（与 0 B 擦除档行为一致）；`nextTick()` 主要用于等待默认 `flush: 'post'` 的 `watch` / `watchEffect` 副作用完成。",
        '传入回调 `fn` 时在微任务刷新后执行并返回其结果的 `Promise`。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '等待微任务侦听副作用执行完毕',
          content: `import { nextTick, ref, watch } from 'vite-plugin-vue-static'

const count = ref(0)
let synced = 0
watch(count, (value) => {
  synced = value
})

count.value = 2
await nextTick()
// 此时 synced === 2`,
        },
      ],
      seeAlso: [{ label: 'watch()', path: 'framework/api/reactivity-core.html#watch' }],
    },
  ],
}
