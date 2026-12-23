import type { DocEntry } from '../doc-types.js'
import { macrosExtraSections } from './sections/macros-extra.js'

export const macrosApiDoc: DocEntry = {
  slug: 'macros',
  group: '日常开发核心',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: '编译宏、原语和内置 Props',
  summary:
    '区分 Vue 3 原生全局宏、轻响应式原语和编译期专用宏，涵盖显式导入、client.d.ts 资源类型、可选 unplugin-auto-import 以及布局自动注入的静态 props。',
  sections: [
    {
      id: 'client-types',
      heading: '显式导入、全局宏和 client.d.ts',
      badge: 'TypeScript',
      signature: {
        lang: 'ts',
        title: '显式导入与 src/env.d.ts',
        content: `// 1. 在 <script setup lang="ts"> 中按需显式导入原语和编译期宏
import {
  ref,
  shallowRef,
  computed,
  watch,
  watchEffect,
  effect,
  nextTick,
  isRef,
  unref,
  toValue,
  useTemplateRef,
  useId,
  usePage,
  href,
  definePageMeta,
} from 'vite-plugin-vue-static'
// 也可改为 '@vue-static-template/node'、'@vue-static-template/core' 或 '@vue-static-template/core/reactivity'
// 注意：.vue 内禁止从 'vue' 导入运行时符号（仅允许纯 import type）

// 2. 在 src/env.d.ts 中补齐 4 个全局宏、*.vue、*.css、?raw/?url/?inline 和静态资源类型
/// <reference types="vite-plugin-vue-static/client" />
// 若仅使用 Node 编程式编译包或纯内核包，改为对应包的 ./client：
/// <reference types="@vue-static-template/node/client" />
/// <reference types="@vue-static-template/core/client" />`,
      },
      paragraphs: [
        '框架模板能力按来源分为三组：**4 个 Vue 3 原生全局宏**（`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel`）保持免导入，由 Volar、Oxlint 和 `client.d.ts` 原生识别。`client.d.ts` 同时补齐了 `*.vue`、`*.css`、`?raw`、`?url`、`?inline` 以及图片、字体等静态资源的模块类型。',
        "**轻响应式原语**（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`）与**编译期专用宏**（`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent`、`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction` 和 `hydrateOnMediaQuery`）均由三层主包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core`）及 `@vue-static-template/core/browser` 直接导出；三个主包在 `package.json` 的 `exports['.']` 中均提供 `browser` 条件指向轻响应式入口，并同步暴露纯轻量的 `./reactivity` 子路径（含轻响应式原语及 `Ref`、`ShallowRef`、`ComputedRef`、`TemplateRef` 等类型，适合在 Node.js 单元测试中避免加载插件或编译器主入口）。本项目对齐 Vue 3 SFC 语法与 Volar、Oxlint 和 Oxfmt 工具链，不劫持 `'vue'` 包：`.vue` 内从 `'vue'` 导入运行时符号会在编译期触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 仍允许），`.vue` 外交由 Vite 原生处理。",
        '可证明安全的局部标量基本值 `ref` 和 `computed`（无引用逃逸）会在构建期擦除导入语句（0 B 运行时，不会进入 `vendor/`）；当 `ref` 持有普通 Object、Array、`Map` 或 `Set`、存在引用逃逸，或使用 `shallowRef`、`nextTick`、外部 `use*` 组合式函数、`watch` 与 `watchEffect` 时，会自动按需共享单份惰性深层 `Proxy` 信号内核（`@vue-static-template/core/reactivity`，Vite 按需 Tree-shaking 后 `gzip` 约 3.7 KB）。上述轻响应式原语均可在 `.ts` 组合式函数和 Vitest 单元测试中直接运行；编译期专用宏仅限 `.vue` `<script setup>` 内使用，在外部 `.ts`/`.js` 中做运行时导入会在编译与构建期直接报错。',
        '偏好省略导入的团队可按需安装 `unplugin-auto-import`，在 `vite.config.ts` 中配置导出清单并生成 `src/auto-imports.d.ts`。',
      ],
      table: {
        headers: ['分类或类型', '符号与定义', '导入方式和说明'],
        rows: [
          [
            'Vue 原生全局宏',
            'defineProps、defineEmits、defineSlots 和 defineModel',
            '保持全局免导入，由 client.d.ts、Volar 和 Oxlint 原生识别',
          ],
          [
            '轻响应式原语',
            'ref、shallowRef、computed、watch、watchEffect、onWatcherCleanup、effect、nextTick、isRef、unref 和 toValue',
            '显式导入；局部无逃逸标量 ref/computed 为 0 B 擦除，深层对象/集合 ref、shallowRef、nextTick、组合式函数和 watch 按需共享 gzip 约 3.7 KB 惰性深层 Proxy 内核，支持在 .ts 和单测中运行',
          ],
          [
            '编译期专用宏',
            'useTemplateRef、useId、usePage、href、definePageMeta、defineAsyncComponent 和 hydrateOn*',
            '显式导入并在构建期擦除；仅可在 .vue 中使用，在普通运行时直接调用会抛出异常',
          ],
          [
            'Ref<T> 和 ComputedRef<T>',
            '{ value: T } / { readonly value: T }',
            'ref() 与 computed() 返回的引用类型',
          ],
          [
            'Watch* 与 MaybeRef* 类型',
            'WatchSource、WatchOptions、WatchCallback、WatchStopHandle、OnCleanup、MaybeRef 和 MaybeRefOrGetter',
            '编写通用组合式函数与侦听回调时使用的完整辅助类型',
          ],
          [
            'TemplateRef<T>、PageContext 和 PageMeta',
            '{ readonly value: T } / PageContext<Frontmatter> / { title?, description?, lang?, canonical?, meta?, links? }',
            'DOM 模板引用、构建期页面上下文与页面元数据宏类型',
          ],
        ],
      },
      tip: {
        title: '零自定义 Oxlint 全局变量',
        body: '采用默认显式导入时，.oxlintrc.json 只需启用 env.browser，无需声明任何自定义全局变量。若启用了 unplugin-auto-import 省略导入，只需在 tsconfig.json 中包含生成的 src/auto-imports.d.ts。',
      },
    },
    {
      id: 'define-props-emits-slots',
      heading: 'defineProps<...>()、defineEmits<...>() 和 defineSlots<...>()',
      badge: 'Vue 全局宏',
      signature: {
        lang: 'ts',
        title: '组件通信和插槽宏',
        content: `function defineProps<T extends object>(): T
function defineEmits<T extends (...args: never[]) => void>(): T
function defineEmits<T extends { [K in keyof T]: readonly unknown[] }>(): <K extends keyof T>(
  event: K,
  ...args: T[K]
) => void
function defineSlots<T extends Record<string, (props: never) => unknown>>(): T`,
      },
      paragraphs: [
        '三项均为 Vue 3 原生全局宏（无需导入），统一采用纯 TypeScript 泛型语法。`defineProps` 仅支持 Vue 3.5 及以上解构默认值写法，支持内联类型以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型，禁止 `withDefaults()` 和运行时数组或对象写法。',
        '静态传参时在编译期直接求值；交互组件中透传给 `initXxx(root, props)`；父组件传入响应式 prop 或自定义组件 `v-model` 时，还会按需生成 `{ update }` 方法实现父到子细粒度同步。',
        '`defineEmits` 支持具名元组、调用签名以及导入类型，编译为 `initXxx(root, { onEvent })` 回调参数；`defineSlots` 仅提供编辑期插槽类型校验，编译期完全擦除。',
      ],
      table: {
        headers: ['宏', '编译期行为', '禁止写法'],
        rows: [
          [
            'defineProps<{ ... }>()',
            '静态展开、透传至 initXxx(root, props)，响应式传参时按需生成 update()',
            'withDefaults()、defineProps([...]) 和 defineProps({...})',
          ],
          [
            'defineEmits<{ ... }>()',
            '转换为 initXxx(root, { onXxx }) 回调调用',
            "defineEmits(['change']) 与运行时校验对象",
          ],
          [
            'defineSlots<{ ... }>()',
            '纯类型检查，编译期完全擦除（0 B 产物）',
            '旧版 slot="..." 和 v-slot:',
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: '示例：类型化 Props 解构、Emits 和 Slots',
        content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const { label, checked = false } = defineProps<{
  label: string
  checked?: boolean
}>()

const emit = defineEmits<{
  change: [value: boolean]
}>()

defineSlots<{
  default?: () => unknown
}>()

const isOn = ref(checked)

function handleToggle() {
  isOn.value = !isOn.value
  emit('change', isOn.value)
}
</script>

<template>
  <button type="button" role="switch" :aria-checked="isOn" @click="handleToggle">
    <span>{{ label }}</span>
    <slot />
  </button>
</template>`,
      },
    },
    {
      id: 'define-model',
      heading: 'defineModel<T>(name?, options?)',
      badge: 'Vue 全局宏',
      signature: {
        lang: 'ts',
        title: '组件双向绑定宏',
        content: `function defineModel<T>(options?: { required?: boolean; default?: T }): Ref<T>
function defineModel<T>(name: string, options?: { required?: boolean; default?: T }): Ref<T>
// 既无 required 也无 default 时返回 Ref<T | undefined>`,
      },
      paragraphs: [
        "`defineModel()` 对应父组件的 `v-model`，`defineModel('open')` 对应 `v-model:open`。返回值是可读写的 `Ref`，赋值会通知父组件；父组件未绑定时，它作为组件内部状态独立工作。",
        '使用 `defineModel` 的组件会接入共享响应式内核。名称须为字符串字面量，每个名称只能声明一次；`[model, modifiers]` 解构和 `get` / `set` 选项会触发 `INVALID_DEFINE_MODEL`。',
      ],
      code: {
        lang: 'vue',
        title: '示例：可折叠面板',
        content: `<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })

function toggle() {
  open.value = !open.value
}
</script>

<template>
  <button type="button" :aria-expanded="open" @click="toggle">详情</button>
  <div v-show="open"><slot /></div>
</template>`,
      },
    },
    {
      id: 'define-page-meta',
      heading: 'definePageMeta(meta)',
      badge: '编译期专用宏',
      signature: {
        lang: 'ts',
        title: '页面元数据宏',
        content: `function definePageMeta(meta: PageMeta): void

interface PageMeta {
  title?: string
  description?: string
  lang?: string
  canonical?: string
  meta?: Record<string, string>
  links?: ReadonlyArray<Record<string, string>>
}`,
      },
      paragraphs: [
        '由已安装包导出的编译期页面元数据宏（构建期自动擦除），用于页面组件（`src/pages/**/*.vue`）声明静态页面头部信息。构建时会自动提取并注入 `index.html` 的 `<title>`、`<meta name="description">`、`<html lang>` 和自定义 `<meta>` 标签。',
        '对于批量路由页，`.paths.ts` 返回的 `meta` 会合并覆盖组件内的静态声明。',
      ],
      table: {
        headers: ['字段', '类型', '注入目标'],
        rows: [
          ['title?', 'string', '替换 <title> 标签，并注入祖先 layout.vue 的 pageTitle'],
          ['description?', 'string', '写入 <meta name="description" content="...">'],
          ['lang?', 'string', '设置 <html lang="..."> 语言属性'],
          ['canonical?', 'string', '生成 <link rel="canonical" href="..."> 标签'],
          ['meta?', 'Record<string, string>', '生成自定义 <meta>（如 og:title 和 og:type）'],
          [
            'links?',
            'ReadonlyArray<Record<string, string>>',
            '生成自定义 <link> 标签（如 alternate 和 hreflang）',
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: '示例：支持静态字面量与构建期常量、模板字符串',
        content: `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
import { LATEST_ISSUE } from '@/data/issues'

definePageMeta({
  title: \`第 \${LATEST_ISSUE.issue} 期 · Vue Static Template\`,
  description: LATEST_ISSUE.summary,
  lang: 'zh-CN',
  meta: {
    'og:type': 'article',
  },
})
</script>`,
      },
      tip: {
        title: '注意事项',
        body: 'definePageMeta() 必须传入静态对象字面量（不支持展开运算符或计算键名），字段值支持字符串字面量以及构建期可静态求值的常量、props 和模板字符串；引用 ref / computed、浏览器运行时对象或求值结果非字符串时会抛出 INVALID_PAGE_META。批量路由页可继续通过 .paths.ts 的 meta 字段按页覆写。',
      },
    },
    ...macrosExtraSections,
  ],
}
