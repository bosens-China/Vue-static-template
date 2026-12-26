import type { DocEntry } from '../doc-types.js'

export const useOverviewDoc: DocEntry = {
  slug: 'overview',
  group: '快速开始',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: '总览与响应式架构',
  summary:
    '@vue-static-template/use 是面向 Vue Static Template 的官方按需组合式函数包。基于 @vue-static-template/core/reactivity 构建，零 vue 运行时依赖，完整支持 Tree-shaking、SSR/SSG 安全降级与跨页状态持久化。',
  sections: [
    {
      id: 'use-install-and-overview',
      heading: '安装与导出总览',
      badge: '可选扩展包',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use 共享基础类型',
        content: `export interface ReadonlyRef<T = unknown> {
  readonly value: T
}

export type MaybeRefOrGetter<T = unknown> = T | ReadonlyRef<T> | (() => T)`,
      },
      paragraphs: [
        '通过 `pnpm add @vue-static-template/use` 安装。本包直接依赖 `@vue-static-template/core` 的 `./reactivity` 子入口，不依赖 `vue`，且声明了 `sideEffects: false`，未导入的函数会在 Vite 构建时完整 Tree-shaking 移除。',
        '所有浏览器相关函数在缺少 `window`、`document`、Web Storage、`matchMedia` 或原生 Observer API 的构建期与 SSR 环境中均安全降级，不会抛错。所有带副作用的组合式函数均在侦听器清理时自动回收；除 `useElementEffect` 外，其余组合式函数同时接入作用域销毁回调 `_onScopeDispose`；`defineStore()` 则在独立分离作用域内运行，通过 `$dispose()` 显式销毁。',
        '需要接收元素引用的函数会同时识别 `Ref`、`useTemplateRef()` 的纯 `{ value }` 引用盒和 getter 函数；接收普通值的函数通过 `isRef()` 和 getter 解析 `MaybeRefOrGetter<T>`。',
      ],
      table: {
        headers: ['分类', '导出函数', '说明'],
        rows: [
          [
            '持久化状态',
            '`useLocalStorage`、`useSessionStorage`',
            'SSR/SSG 安全的 Web Storage 双向同步 Ref，支持同页多组件实时同步、跨标签页同步与自定义序列化器',
          ],
          [
            '时序与异步',
            '`useDebounce`、`useThrottle`、`useAsyncAction`',
            '防抖/节流 ComputedRef（附 `.stop()`）与首参注入 `{ signal }` 的竞态保护异步操作',
          ],
          [
            '共享 Store',
            '`defineStore`',
            '同页单例共享状态，按需开启 `local`/`session` 跨页持久化、微任务批写入与 `htmlAttrs` 首屏防闪烁',
          ],
          [
            'DOM 与事件',
            '`useElementEffect`、`useEventListener`、`useResizeObserver`、`useIntersectionObserver`、`useClickOutside`、`useMediaQuery`',
            '元素副作用、事件监听、尺寸和视口观察、外部点击判定与媒体查询',
          ],
        ],
      },
      code: {
        lang: 'bash',
        title: '安装 @vue-static-template/use',
        content: 'pnpm add @vue-static-template/use',
      },
    },
    {
      id: 'use-reactivity-architecture',
      heading: '响应式架构与导入约定',
      badge: '轻信号内核',
      paragraphs: [
        '在 Vue Static Template 中，纯局部无逃逸的标量 `ref()` 与 `computed()` 会在编译期擦除（0 B 运行时）。当页面引入 `@vue-static-template/use` 或自定义外部 `useXxx` 组合式函数时，编译器自动按需接入单份共享轻信号内核（`@vue-static-template/core/reactivity`，Tree-shaking 后 `gzip` 约 3.7 KB），未用到交互的纯静态页面继续保持 0 B JS。',
        '在站点 `.vue` 文件中统一从 `vite-plugin-vue-static` 导入响应式原语；在独立 `.ts` 组合式函数或 Store 模块中，请从 `@vue-static-template/core/reactivity`（或 `vite-plugin-vue-static`）导入，切勿从 `vue` 导入运行时符号。',
        '所有自定义封装的组合式函数及 `defineStore()` 返回的调用函数须遵循 `useXxx`（`/^use[A-Z]/`）命名规范，便于编译器将其准确识别为浏览器端组合式调用。',
      ],
      table: {
        headers: ['文件类型', '规范导入来源', '作用说明'],
        rows: [
          [
            '站点 `.vue` 组件',
            '`vite-plugin-vue-static` + `@vue-static-template/use`',
            '编译期分析依赖，局部标量 0 B 擦除，调用 Hook 时按需挂载轻信号内核',
          ],
          [
            '独立 `.ts` 组合式函数 / 组件库',
            '`@vue-static-template/core/reactivity` + `@vue-static-template/use`',
            '确保 Dev 与 Build 共用单份响应式实例，不依赖 `vue` 包',
          ],
          [
            '共享 Store 模块（`src/stores/*.ts`）',
            '`defineStore`（`@vue-static-template/use`）',
            '静态声明 `persist` 与 `htmlAttrs` 时，插件自动按页注入首屏防闪烁 `<head>` 脚本',
          ],
        ],
      },
      code: {
        lang: 'vue',
        title: '在 .vue 组件中组合使用 Hooks',
        content: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import { useDebounce, useLocalStorage } from '@vue-static-template/use'

const savedQuery = useLocalStorage('docs:last-query', '')
const keyword = ref(savedQuery.value)
const debounced = useDebounce(keyword, 250)

watch(debounced, (value) => {
  savedQuery.value = value
})
</script>

<template>
  <input v-model="keyword" type="search" placeholder="输入关键词..." />
</template>`,
      },
    },
    {
      id: 'use-reading-order',
      heading: '按场景选择对应章节',
      paragraphs: ['根据当前业务需求直接进入对应子页面查阅完整类型签名与示例：'],
      table: {
        headers: ['专题页面', '覆盖 API', '典型场景'],
        rows: [
          [
            '[持久化状态、时序与异步](./state-and-async.html)',
            '`useLocalStorage`、`useSessionStorage`、`useDebounce`、`useThrottle`、`useAsyncAction`',
            '表单草稿保存、搜索框防抖、滚动节流与带自动取消的接口请求',
          ],
          [
            '[defineStore 与首屏防闪烁](./store.html)',
            '`defineStore`、`$id`、`$reset`、`$dispose`、`htmlAttrs`',
            '多组件共享购物车、侧栏状态或跨页无闪烁主题切换',
          ],
          [
            '[DOM 副作用、事件与观察器](./dom.html)',
            '`useElementEffect`、`useEventListener`、`useResizeObserver`、`useIntersectionObserver`、`useClickOutside`、`useMediaQuery`',
            '第三方图表挂载销毁、全局快捷键、元素尺寸与视口监听、点击外部关闭弹层',
          ],
        ],
      },
    },
  ],
}
