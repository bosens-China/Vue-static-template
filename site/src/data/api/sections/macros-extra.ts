import type { DocSection } from '../../doc-types'

export const macrosExtraSections: DocSection[] = [
  {
    id: 'ref-and-computed',
    heading: 'ref() 和 computed()',
    badge: '轻响应式',
    signature: {
      lang: 'ts',
      title: '轻响应式原语',
      content: `function ref<T>(value: T): Ref<T>
function ref<T = undefined>(): Ref<T | undefined>
function computed<T>(getter: () => T): ComputedRef<T>`,
    },
    paragraphs: [
      "`ref(initial)` 和 `computed(() => expr)` 须从当前已安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入；`.vue` 内禁止从 `'vue'` 导入运行时符号（仅允许纯 `import type`）。当局部 `ref` 初值与后续写入均为标量基本值且无引用逃逸、`computed` 纯局部可内联时，编译器在构建期擦除导入语句并降维为作用域消歧后的原生 JS（0 B 运行时）。",
      '当 `ref` 持有普通 Object、Array、`Map` 或 `Set`（含深层属性或集合方法修改）、存在引用逃逸，或组件使用了外部 `useXxx` 组合式函数、`watch()` 与 `watchEffect()` 时，会自动切换至单份共享的惰性深层 `Proxy` 信号内核（`@vue-static-template/core/reactivity`，Vite 按需 Tree-shaking 后 `gzip` 约 2.5 KB）。此时 `ref` 和 `computed` 保留真实 `{ value }` 形态（普通对象嵌套 `Ref` 自动解包，数组、`Map` 和 `Set` 内保留显式 `.value`），可直接传入组合式函数或在 Vitest 单元测试中运行。',
    ],
    table: {
      headers: ['原语', '标量擦除模式（0 B 运行时）', '惰性深层 Proxy 信号模式'],
      rows: [
        [
          'ref(value)',
          '局部标量降维为 let count = 0 与合并连续更新的 updateCount()',
          '支持标量及 Object / Array / Map / Set 惰性深层 Proxy 追踪，自动通知 DOM effect 与 watch',
        ],
        [
          'computed(() => expr)',
          '降维为普通 getter 函数 const getDouble = () => count * 2',
          '带两层异常恢复的懒计算缓存 ComputedRef，依赖变化时自动失效重算',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：ref() 和 computed() 组合使用',
      content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(0)
const isZero = computed(() => count.value === 0)

function handleReset() {
  count.value = 0
}
</script>

<template>
  <button type="button" :disabled="isZero" @click="handleReset">重置（{{ count }}）</button>
</template>`,
    },
    tip: {
      title: '注意事项',
      body: '仅支持只读计算函数 computed(() => ...)，不支持可写 computed({ get, set })、reactive() 和 shallowRef()。',
    },
  },
  {
    id: 'watch-and-composables',
    heading: 'watch()、watchEffect() 和组合式函数工具',
    badge: '按需轻信号',
    signature: {
      lang: 'ts',
      title: '侦听与工具原语（由安装包及 @vue-static-template/core/reactivity 导出）',
      content: `function watch<T>(
  source: WatchSource<T>,
  cb: WatchCallback<T, T | undefined>,
  options?: WatchOptions,
): WatchStopHandle
function watchEffect(fn: (onCleanup: OnCleanup) => void): WatchStopHandle
function isRef<T = unknown>(value: unknown): value is Ref<T>
function unref<T>(value: MaybeRef<T>): T
function toValue<T>(source: MaybeRefOrGetter<T>): T`,
    },
    paragraphs: [
      '用于编写跨组件复用的 `use*` 组合式函数，或在组件内响应状态变化并执行副作用（如同步 `localStorage`、更新 `document.documentElement.classList` 或发起防抖请求）。',
      '`watch()` 支持单个 `Ref`、`ComputedRef`、getter 函数以及多源数组，支持 `{ immediate, once }` 选项与 `onCleanup` 清理回调，且回调内部默认不追踪额外依赖。`watchEffect()` 立即运行并自动追踪依赖，再次触发或调用返回句柄停止前会先执行 `onCleanup`。',
      "通过 `import { useDark } from '@/composables/useDark'` 导入的本地或别名组合式函数不会在 Node.js 构建期执行。Vite 构建时会跨页去重并输出至 `assets/js/composables/<name>.js`，全站仅共享一份 `assets/js/vendor/reactivity-[hash].js`。无论项目本地组合式函数还是零 VDOM `.vue` 组件库内的 `.ts`/`.js` 组合式函数，都应从 `@vue-static-template/core/reactivity`（或当前框架安装包）导入响应式原语而非 `'vue'`，以确保 Dev（`optimizeDeps`）与 Build 始终共用单份响应式内核实例。",
    ],
    table: {
      headers: ['原语', '作用', '说明'],
      rows: [
        [
          'watch(source, cb, opts?)',
          '侦听单源、getter 或多源数组变化',
          '支持 immediate、once 和 onCleanup，返回 stop() 句柄',
        ],
        [
          'watchEffect(fn)',
          '立即运行并自动追踪依赖',
          '每次重跑或停止前自动执行上一次 onCleanup 注册的清理函数',
        ],
        [
          'isRef、unref 和 toValue',
          '组合式函数参数拆包工具',
          '方便编写接受 MaybeRef 或 MaybeRefOrGetter 参数的通用组合式函数',
        ],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：配合 useTemplateRef 编写可复用弹窗组合式函数',
      content: `import type { TemplateRef } from 'vite-plugin-vue-static'

export function useDialog(dialogEl: TemplateRef<HTMLDialogElement | null>) {
  function open() {
    if (dialogEl.value && !dialogEl.value.open) dialogEl.value.showModal()
  }
  function close() {
    dialogEl.value?.close()
  }
  function handleBackdropClick(event: MouseEvent) {
    if (event.target === dialogEl.value) dialogEl.value?.close()
  }
  return { open, close, handleBackdropClick }
}`,
    },
  },
  {
    id: 'template-ref-and-id',
    heading: 'useTemplateRef() 和 useId()',
    badge: '编译期专用宏',
    signature: {
      lang: 'ts',
      title: 'DOM 引用和稳定唯一 ID',
      content: `function useTemplateRef<T extends Element = HTMLElement>(key: string): TemplateRef<T | null>
function useId(): string`,
    },
    paragraphs: [
      "`useTemplateRef('name')` 和 `useId()` 均由已安装包导出并在编译期擦除导入。`useTemplateRef('name')` 对应模板中的 `ref=\"name\"` 属性，编译为 `root.querySelector('[data-ref=\"name\"]')`，常用于调用 `<dialog>.showModal()`、`input.focus()` 或挂载第三方浏览器库。",
      '`useId()` 在编译期执行，返回组件实例唯一的确定性 ID 字符串并直接写入静态 HTML，不产生浏览器端运行时代码。',
    ],
    table: {
      headers: ['原语', '执行阶段', '编译结果', '典型场景'],
      rows: [
        [
          "useTemplateRef('dialog')",
          '浏览器端',
          'root.querySelector(\'[data-ref="dialog"]\')',
          '控制 <dialog>、聚焦输入框和挂载编辑器',
        ],
        [
          'useId()',
          '编译期（0 B JS）',
          '唯一字符串字面量',
          '<label :for>、popovertarget 和 aria-controls',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：结合 useId() 和 useTemplateRef() 控制原生弹窗',
      content: `<script setup lang="ts">
import { useId, useTemplateRef } from 'vite-plugin-vue-static'

const titleId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')

function openDialog() {
  dialogRef.value?.showModal()
}
</script>

<template>
  <button type="button" @click="openDialog">打开弹窗</button>
  <dialog ref="dialog" :aria-labelledby="titleId">
    <h3 :id="titleId">确认操作</h3>
  </dialog>
</template>`,
    },
  },
  {
    id: 'layout-injected-props',
    heading: 'layout.vue 自动注入的静态 Props',
    badge: '布局内置',
    signature: {
      lang: 'ts',
      title: 'layout.vue 内置静态 Props',
      content: `interface LayoutInjectedProps {
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}`,
    },
    paragraphs: [
      '每个 `layout.vue` 均可通过 `defineProps` 声明以下 3 个只读静态 props。它们用于在构建期零 JS 渲染导航激活态和当前页标题，并适配任意目录深度和 `cleanUrls` 的相对根链接。',
    ],
    table: {
      headers: ['Prop 名称', '示例值', '说明'],
      rows: [
        ['currentPath', "'/docs/syntax'", '当前页面的标准化路由路径（用于高亮导航激活态）'],
        [
          'pageTitle',
          "'模板、插槽和静态语法 · Vue Static Template'",
          '来自 definePageMeta 或 .paths.ts metaOverride 的页面标题',
        ],
        [
          'rootPrefix',
          "'./'、'../' 或 '/Vue-static-template/'",
          '到站点根目录的精确相对前缀或显式 Vite base',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：在 src/pages/layout.vue 中使用内置 Props',
      content: `<script setup lang="ts">
const { currentPath = '/', pageTitle = '', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const homeHref = \`\${rootPrefix}index.html\`
const isDocs = currentPath.startsWith('/docs/')
</script>

<template>
  <header :data-page-title="pageTitle">
    <a :href="homeHref">首页</a>
    <span v-if="isDocs">文档模式</span>
  </header>
  <slot />
</template>`,
    },
  },
]
