import { SIG_BASE_TYPES } from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const zhGuideEntries: HooksPageEntry[] = [
  {
    slug: 'overview',
    kind: 'guide',
    category: 'guides',
    title: '总览与响应式架构',
    navLabel: '总览与架构',
    shortDesc: '安装方式、零 vue 包依赖说明、Tree-shaking 与导入约定。',
    summary:
      '@vue-static-template/use 是面向 Vue Static Template 的按需组合式函数包。直接基于 @vue-static-template/core/reactivity 构建，不依赖 vue 运行时包，完整支持 Tree-shaking、SSR/SSG 安全降级与跨页状态持久化。',
    sections: [
      {
        id: 'install',
        heading: '安装与导出总览',
        badge: '可选扩展包',
        signature: SIG_BASE_TYPES,
        paragraphs: [
          '通过 `pnpm add @vue-static-template/use` 安装。本包直接调用 `@vue-static-template/core` 的 `./reactivity` 子入口，**不依赖 `vue` 包**（注意：`package.json` 的 `peerDependencies` 中声明了 `@vue/reactivity: >=3.4.0 <4.0.0`，供独立响应式类型与生态兼容使用；如遇包管理器提示，请按需安装）。声明了 `sideEffects: false`，未导入的函数会在构建时完整 Tree-shaking 移除。',
          '所有浏览器相关函数在缺少 `window`、`document`、Web Storage、`matchMedia` 或原生 Observer API 的构建期与 SSR 环境中均安全降级，不会抛错。带副作用的组合式函数会在侦听器清理或作用域自动销毁时回收资源；`defineStore()` 运行在独立分离作用域内，通过 `$dispose()` 显式销毁。',
          '接收元素引用的函数同时识别 `Ref`、[`useTemplateRef()`](../framework/api/dom-and-async.html) 的引用盒与 getter 函数；接收普通值的函数通过 `isRef()` 与 getter 解析 `MaybeRefOrGetter<T>`。',
        ],
        table: {
          headers: ['分类', '导出函数', '典型场景'],
          rows: [
            [
              '状态与存储',
              '[`useLocalStorage`](./use-local-storage.html)、[`useSessionStorage`](./use-session-storage.html)',
              'SSR/SSG 安全的 Web Storage 双向同步 Ref，支持同页与跨标签页同步',
            ],
            [
              '时序与异步',
              '[`useDebounce`](./use-debounce.html)、[`useThrottle`](./use-throttle.html)、[`useAsyncAction`](./use-async-action.html)',
              '防抖/节流只读计算属性与带 `AbortSignal` 竞态保护的异步请求',
            ],
            [
              '共享 Store',
              '[`defineStore`](./define-store.html)',
              '同页单例状态、按需跨页持久化、微任务批写入与 `<head>` 首屏防闪烁',
            ],
            [
              'DOM 与观察器',
              '[`useElementEffect`](./use-element-effect.html)、[`useEventListener`](./use-event-listener.html)、[`useResizeObserver`](./use-resize-observer.html)、[`useIntersectionObserver`](./use-intersection-observer.html)、[`useClickOutside`](./use-click-outside.html)、[`useMediaQuery`](./use-media-query.html)',
              '元素副作用、事件监听、尺寸与视口观察、外部点击判定与媒体查询',
            ],
          ],
        },
        code: {
          lang: 'bash',
          title: '安装依赖',
          content: 'pnpm add @vue-static-template/use',
        },
      },
      {
        id: 'reactivity-architecture',
        heading: '响应式架构与导入约定',
        badge: '轻信号内核',
        paragraphs: [
          '在 Vue Static Template 中，纯局部无逃逸的标量 `ref()` 与 `computed()` 会在编译期擦除（0 B 运行时）。当页面引入 `@vue-static-template/use` 或自定义外部 `useXxx` 组合式函数时，编译器自动按需接入单份共享惰性 Proxy 内核（[`@vue-static-template/core/reactivity`](../framework/api/reactivity-core.html)，Tree-shaking 后约 `3.7 KB gzip`）；纯静态页面继续保持 0 B JS。',
          '在 `.vue` 文件中统一从 [`vite-plugin-vue-static`](../framework/api/vite-plugin.html) 导入响应式原语；在独立 `.ts` 组合式函数或 Store 模块中，请从 [`@vue-static-template/core/reactivity`](../framework/api/reactivity-core.html) 导入，切勿从 `vue` 导入运行时符号。',
          '自定义组合式函数与 `defineStore()` 返回的调用函数须遵循 `useXxx`（`/^use[A-Z]/`）命名规范，便于编译器将其识别为浏览器端组合式调用。',
        ],
        table: {
          headers: ['文件类型', '规范导入来源', '说明'],
          rows: [
            [
              '站点 `.vue` 组件',
              '`vite-plugin-vue-static` + `@vue-static-template/use`',
              '局部标量 0 B 擦除，调用 Hook 时按需挂载单份响应式内核',
            ],
            [
              '独立 `.ts` 组合式函数 / 组件库',
              '`@vue-static-template/core/reactivity` + `@vue-static-template/use`',
              '保证 Dev 与 Build 共用同一份响应式实例，不依赖 `vue` 包',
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
          title: '在 SFC 中组合多个 Hooks',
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
    ],
  },
  {
    slug: 'state-and-async',
    kind: 'guide',
    category: 'guides',
    title: '状态、时序与异步选型',
    navLabel: '状态与异步选型',
    shortDesc: '如何在 ref、Storage Hook、防抖节流、异步操作与 Store 之间做选型。',
    summary:
      '本指南帮助你根据作用域、持久化需求和并发特征，快速为静态站点交互选择合适的状态与异步工具。',
    sections: [
      {
        id: 'decision-matrix',
        heading: '状态管理选型矩阵',
        paragraphs: [
          'Vue Static Template 默认保持纯静态 0 B JS。需要客户端状态时，优先选择作用域最小、序列化成本最低的方案：',
        ],
        table: {
          headers: ['需求', '推荐 API', '原因'],
          rows: [
            ['单个组件内的临时标量状态', '`ref()`（编译期擦除）', '无逃逸时产出 0 B 运行时内核'],
            [
              '单个需跨刷新保留的值',
              '[`useLocalStorage`](./use-local-storage.html)',
              '支持同页同步、跨标签页同步与自定义序列化器',
            ],
            [
              '仅当前标签页会话内保留的值',
              '[`useSessionStorage`](./use-session-storage.html)',
              '标签页关闭自动清理，避免跨会话脏数据',
            ],
            [
              '高频输入或滚动降频',
              '[`useDebounce`](./use-debounce.html) / [`useThrottle`](./use-throttle.html)',
              '基于 `MaybeRefOrGetter<T>`，附 `.stop()` 句柄自动清理定时器',
            ],
            [
              '带取消与竞态保护的异步请求',
              '[`useAsyncAction`](./use-async-action.html)',
              '自动注入 `{ signal }` 并丢弃过期响应',
            ],
            [
              '多组件共享状态或首屏防闪烁',
              '[`defineStore`](./define-store.html)',
              '独立分离作用域单例，按需开启 `persist` 与 `htmlAttrs`',
            ],
          ],
        },
      },
      {
        id: 'storage-notes',
        heading: '序列化与 SSR 安全细节',
        paragraphs: [
          '`useLocalStorage` 与 `useSessionStorage` 默认对字符串直通存储，对其他值使用 `JSON.parse` / `JSON.stringify`。需要持久化 `Set`、`Map` 或 `Date` 时，请传入自定义 `StorageSerializer<T>`（参见 [`useLocalStorage` 自定义序列化器示例](./use-local-storage.html#custom-serializer)）。',
          '普通对象或数组形式的 `defaultValue` 会经 `structuredClone` 克隆，防止深层修改污染默认值。隐私模式或无 `window` 环境自动降级为内存 `ref`。',
        ],
      },
    ],
  },
  {
    slug: 'store',
    kind: 'guide',
    category: 'guides',
    title: 'Store 与首屏防闪烁',
    navLabel: 'Store 与防闪烁',
    shortDesc: '多页静态站共享状态架构、在线同步演示与 <head> 防闪烁水合机制。',
    summary:
      '理解 defineStore 如何结合分离作用域单例、按需 Web Storage 持久化与 vite-plugin-vue-static 构建期注入，实现多页站点零闪烁主题与状态同步。',
    demo: 'store',
    sections: [
      {
        id: 'store-head-hydration',
        heading: '零闪烁 <head> 属性水合机制',
        badge: '构建期自动注入',
        paragraphs: [
          '在静态多页站点（MPA）中，主题模式、侧栏折叠或字体缩放通常保存在 `localStorage`。若等到页面模块脚本加载后再写入 `<html>` 属性，首屏会出现明显闪白或布局跳动。',
          "当 [`defineStore()`](./define-store.html) 同时声明了静态的 `persist`（`'local'` 或 `'session'`）与 `htmlAttrs` 且使用默认 JSON 序列化器时，[`vite-plugin-vue-static`](../framework/api/vite-plugin.html) 会在开发与构建期分析每个页面的依赖图，仅在用到该 Store 的页面 `<head>` 顶部自动注入一段极简同步脚本，在首次绘制前恢复属性。",
        ],
        bullets: [
          '**按页精准注入**：未引入该 Store 的纯静态页面保持 0 B 注入，不污染无关页面。',
          '**可写 `ref` 优先恢复**：持久化存储仅保存 `setup()` 返回的可写 `ref` 值；`computed` 派生属性不会写入存储，会在模块脚本就绪后接管同步。',
          '**安全兜底**：注入脚本自动包裹 `try/catch`，隐私模式或禁用 Storage 时静默回退默认值。',
          '**静态字面量要求**：`id`、`persist`、`key` 与 `htmlAttrs` 需写为静态字面量；配置自定义 `serializer` 时自动跳过 `<head>` 注入以避免反序列化不一致。',
        ],
        table: {
          headers: ['配置条件', '是否注入 <head> 脚本', '说明'],
          rows: [
            [
              "`persist: 'local' | 'session'` + `htmlAttrs`（静态字面量）",
              '是（仅用到的页面）',
              '首帧绘制前恢复 `document.documentElement` 属性，避免闪烁',
            ],
            ['`persist: false`（默认）', '否', '仅同页内存单例，不读写 Web Storage'],
            [
              '配置了自定义 `serializer`',
              '否',
              '跳过构建期注入，由运行时 Store 自行反序列化并同步',
            ],
            ['页面未导入该 Store', '否（0 B）', '构建期按页面依赖图裁剪，保持纯静态页零脚本开销'],
          ],
        },
        tip: {
          variant: 'accent',
          title: '查看完整 API 与代码示例',
          body: '完整的 `defineStore` 类型签名、`pick`/`omit` 筛选、`theme.ts` 与 `cart.ts` 实战示例请查看 [`defineStore` API 页面](./define-store.html)。',
        },
      },
    ],
  },
  {
    slug: 'dom',
    kind: 'guide',
    category: 'guides',
    title: 'DOM 副作用与观察器总览',
    navLabel: 'DOM 与观察器',
    shortDesc: '目标元素解析约定、SSR 安全降级与清理语义对比。',
    summary:
      '六个 DOM 组合式函数共享同一套目标元素解析、SSR 安全降级与自动清理模型，让你在零 VDOM 的 .vue 组件中安全操作浏览器 API。',
    sections: [
      {
        id: 'target-resolution',
        heading: '统一目标解析与清理语义',
        paragraphs: [
          '所有接收元素或事件的 Hook 都基于 [`useTemplateRef()`](../framework/api/dom-and-async.html)、`Ref`、原生 DOM 实例或 getter 函数解析目标。目标切换或置空时自动解绑旧监听器与观察器，无需手动在卸载时编写样板代码。',
          '在构建期 / SSR 缺少 `window`、`document` 或对应 Observer 构造器时，所有函数均直接返回空停止句柄，不会抛出 `ReferenceError`。',
        ],
        table: {
          headers: ['函数', '典型用途', '清理方式'],
          rows: [
            [
              '[`useElementEffect`](./use-element-effect.html)',
              '初始化与销毁第三方图表、Canvas 实例',
              '监听清理回调 + 停止句柄（通过 `onWatcherCleanup(stop, true)`）',
            ],
            [
              '[`useEventListener`](./use-event-listener.html)',
              '绑定窗口快捷键、`scroll` 或元素事件',
              '自动 `removeEventListener` + 返回 `stop()`',
            ],
            [
              '[`useResizeObserver`](./use-resize-observer.html)',
              '读取单/多容器响应式尺寸',
              '自动 `observer.disconnect()` + 返回 `stop()`',
            ],
            [
              '[`useIntersectionObserver`](./use-intersection-observer.html)',
              '监听元素进入/离开视口或滚动容器',
              '自动 `observer.disconnect()` + 返回 `stop()`',
            ],
            [
              '[`useClickOutside`](./use-click-outside.html)',
              '点击外部关闭下拉菜单、弹层或气泡',
              '捕获阶段监听自动解绑 + 返回 `stop()`',
            ],
            [
              '[`useMediaQuery`](./use-media-query.html)',
              '响应式监听 `window.matchMedia`',
              '自动解绑 `change` 事件 + `.stop()`',
            ],
          ],
        },
      },
    ],
  },
]
