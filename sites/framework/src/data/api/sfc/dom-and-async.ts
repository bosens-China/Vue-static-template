import type { ApiPageDoc } from '../types.js'

export const domAndAsyncApiPage: ApiPageDoc = {
  slug: 'dom-and-async',
  group: '单文件组件（SFC）',
  title: 'DOM 与延迟激活',
  summary:
    '用于命令式 DOM 操作、编译期稳定唯一 ID，以及首屏外交互组件的按条件延迟激活策略（Islands Hydration）。',
  importHint:
    "import { useTemplateRef, useId, defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'",
  items: [
    {
      id: 'use-template-ref',
      name: 'useTemplateRef<T>(key)',
      badge: '编译期专用宏',
      summary: '获取模板中带有同名 `ref="key"` 属性的原生 DOM 元素引用。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function useTemplateRef<T extends Element = HTMLElement>(
  key: string,
): TemplateRef<T | null>

interface TemplateRef<T = unknown> {
  readonly value: T
}`,
      },
      details: [
        '`key` 必须为静态字符串字面量，且模板中应存在匹配的 `ref="key"` 属性（缺失时触发 `UNMATCHED_TEMPLATE_REF`）。',
        '静态模板内编译为 `root.querySelector(\'[data-ref="key"]\')`（标量组件保持 0 B 运行时擦除）；动态 `v-if`/`v-for` 内自动生成同步 getter 实时绑定与清空。',
        '常用于控制 `<dialog>.showModal()`、`input.focus()` 或挂载第三方 DOM 库（如图表与编辑器）。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '打开原生 dialog 弹窗',
          content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'

const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')

function openDialog() {
  dialogRef.value?.showModal()
}
</script>

<template>
  <button type="button" @click="openDialog">打开弹窗</button>
  <dialog ref="dialog">确认执行此操作？</dialog>
</template>`,
        },
      ],
      seeAlso: [
        { label: '外部 · Hooks · useElementEffect 第三方库挂载', path: 'hooks/dom.html' },
        {
          label: '指南 · 表单 v-model 和模板引用',
          path: 'framework/docs/reactivity.html#forms-and-template-refs',
        },
      ],
    },
    {
      id: 'use-id',
      name: 'useId()',
      badge: '编译期专用宏 · 0 B',
      summary: '在编译期生成组件实例唯一的确定性 ID 字符串并直接写入静态 HTML，不产生浏览器脚本。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function useId(): string`,
      },
      details: [
        '适合 `<label :for>`、`aria-labelledby`、`aria-controls` 和原生 `popovertarget` 关联。',
        '动态 `v-if`/`v-for` 挂载的子组件及其后代禁止调用 `useId()`（复制模板会产生重复 ID，触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`）；请从父组件通过稳定行键传入 `:id="row.id"`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '无障碍表单标签关联（0 B JS）',
          content: `<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

const emailId = useId()
</script>

<template>
  <label :for="emailId">订阅邮箱</label>
  <input :id="emailId" type="email" />
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 插槽与 useId',
          path: 'framework/docs/syntax.html#slots-fallthrough-and-useid',
        },
      ],
    },
    {
      id: 'define-async-component',
      name: 'defineAsyncComponent(options)',
      badge: '编译期专用宏 · 延迟激活',
      summary:
        '声明按条件延迟加载和激活的交互组件：HTML 仍在构建期完整输出，仅将浏览器 JS 拆包推迟到触发策略时加载。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type UnwrapAsyncComponent<M> = M extends { default: infer C } ? C : M

interface AsyncComponentOptions<M = Record<string, unknown>> {
  loader: () => Promise<M>
  hydrate: HydrationStrategy
}

function defineAsyncComponent<M = Record<string, unknown>>(
  options: AsyncComponentOptions<M>,
): UnwrapAsyncComponent<M>`,
      },
      details: [
        '须在 `<script setup lang="ts">` 顶层声明为 `const Comp = defineAsyncComponent(...)`；纯静态子组件不会产出激活代码。',
        '`hydrate` 必填，且 `loader` 只接受静态字符串路径的 `import(...)`。',
        '不支持 SPA 专用选项（`loadingComponent`、`errorComponent`、`delay`、`timeout` 和 `suspensible`），违反将触发 `INVALID_ASYNC_COMPONENT`；动态 `v-if`/`v-for` 内暂不支持异步组件。',
        '各触发策略的选型权衡与首屏性能建议见 [动静拆分和多页性能](../docs/best-practices.html)。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '图表组件进入视口前 150 px 时加载激活',
          content: `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'

const SalesChart = defineAsyncComponent({
  loader: () => import('../components/SalesChart.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '150px' }),
})
</script>

<template>
  <SalesChart />
</template>`,
        },
      ],
      seeAlso: [
        {
          label: 'hydrateOnVisible()',
          path: 'framework/api/dom-and-async.html#hydrate-on-visible',
        },
        { label: '指南 · 动静拆分和多页性能', path: 'framework/docs/best-practices.html' },
      ],
    },
    {
      id: 'hydrate-on-visible',
      name: 'hydrateOnVisible(options?)',
      badge: '激活策略',
      summary:
        '当组件根元素进入（或接近）浏览器视口时加载并激活组件，基于 `IntersectionObserver`。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function hydrateOnVisible(options?: {
  root?: Element | Document | null
  rootMargin?: string
  threshold?: number | number[]
}): HydrationStrategy`,
      },
      details: [
        '非首屏大型组件（如图表、评论区、地图）的首选策略。',
        "可通过 `rootMargin`（如 `'200px'`）提前预加载，避免用户滚动到位时出现明显等待。",
      ],
    },
    {
      id: 'hydrate-on-idle',
      name: 'hydrateOnIdle(maxTimeout?)',
      badge: '激活策略',
      summary:
        '在浏览器主线程空闲时激活组件，基于 `requestIdleCallback`（不支持的环境自动降级为 `setTimeout`）。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function hydrateOnIdle(maxTimeout?: number): HydrationStrategy`,
      },
      details: [
        '适合首屏内但非关键交互（如辅助工具栏、非首屏搜索提示），避免与首屏渲染争抢主线程。',
        '传入 `maxTimeout`（毫秒）可限定最长等待时间。',
      ],
    },
    {
      id: 'hydrate-on-interaction',
      name: 'hydrateOnInteraction(events)',
      badge: '激活策略',
      summary:
        '在组件元素首次触发指定 DOM 事件时加载并激活组件，并在激活后按顺序重放等待期间的事件和 props 更新。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function hydrateOnInteraction(
  events: string | readonly string[],
): HydrationStrategy`,
      },
      details: [
        "推荐优先传入 `['pointerenter', 'focusin']` 提前预热；加载失败时自动最多重试 3 次，多根与 `display: contents` 容器会自动向下收集真实目标元素。",
        '加载期间暂存的触发事件与父级 props 更新会在激活后按序重放。',
        '避免用于强依赖原生 `isTrusted` 用户激活态的首次操作（如 `<input type="file">`、剪贴板写入或 `target="_blank"` 弹窗）。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '指针悬停或聚焦时提前激活',
          content: `const CommentBox = defineAsyncComponent({
  loader: () => import('../components/CommentBox.vue'),
  hydrate: hydrateOnInteraction(['pointerenter', 'focusin']),
})`,
        },
      ],
    },
    {
      id: 'hydrate-on-media-query',
      name: 'hydrateOnMediaQuery(query)',
      badge: '激活策略',
      summary: '仅当浏览器满足指定 CSS 媒体查询（`window.matchMedia(query)`）时加载并激活组件。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function hydrateOnMediaQuery(query: string): HydrationStrategy`,
      },
      details: [
        '适合只在移动端或宽屏端才需要交互的组件（如移动端抽屉菜单或桌面端浮动目录），不匹配的设备保持 0 B 加载。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '仅在窄屏设备激活移动端抽屉',
          content: `const MobileNav = defineAsyncComponent({
  loader: () => import('../components/MobileNav.vue'),
  hydrate: hydrateOnMediaQuery('(max-width: 768px)'),
})`,
        },
      ],
    },
  ],
}
