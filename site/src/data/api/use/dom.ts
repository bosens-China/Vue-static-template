import type { DocSection } from '../../doc-types.js'

export const useDomSections: DocSection[] = [
  {
    id: 'use-element-effect',
    heading: 'useElementEffect(target, setup, options?)',
    badge: 'DOM 副作用',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export type ElementEffectTarget<T = Element> = MaybeRefOrGetter<T | null | undefined>
export type ElementEffectSetup<T = Element> = (el: T) => void | (() => void)

export function useElementEffect<T = Element>(
  target: ElementEffectTarget<T>,
  setup: ElementEffectSetup<T>,
  options?: WatchEffectOptions,
): WatchStopHandle`,
    },
    paragraphs: [
      '基于 `watchEffect()` 监听目标元素挂载、切换或置空。目标非空时调用 `setup(el)`；若 `setup` 返回函数，会在目标变化、再次执行或停止时经 `onWatcherCleanup` 自动调用。',
      '缺少 `window` 的 SSR / SSG 环境直接返回空停止函数。组件或外层侦听器销毁时会自动停止；与其余 5 个 DOM 组合式函数不同，本函数通过 `onWatcherCleanup(stop, true)` 注册清理。',
    ],
    table: {
      headers: ['参数', '类型', '说明'],
      rows: [
        ['target', 'ElementEffectTarget<T>', '支持元素实例、useTemplateRef()、Ref 或 getter 函数'],
        ['setup', '(el: T) => void | (() => void)', '元素存在时执行，可选返回清理回调'],
        ['options?', 'WatchEffectOptions', "透传给 watchEffect()（如 flush: 'post' | 'sync'）"],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：元素挂载后初始化并清理第三方实例',
      content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useElementEffect } from '@vue-static-template/use'

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

useElementEffect(canvas, (el) => {
  const ctx = el.getContext('2d')
  if (ctx) ctx.fillRect(0, 0, el.width, el.height)
  return () => ctx?.clearRect(0, 0, el.width, el.height)
})
</script>

<template>
  <canvas ref="canvas" width="240" height="80" />
</template>`,
    },
  },
  {
    id: 'use-event-listener',
    heading: 'useEventListener([target], event, listener, options?)',
    badge: 'DOM 事件',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export type EventListenerOptionsParam = MaybeRefOrGetter<
  boolean | AddEventListenerOptions | undefined
>

export function useEventListener<K extends keyof WindowEventMap>(
  event: MaybeRefOrGetter<K>,
  listener: (event: WindowEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof WindowEventMap>(
  target: MaybeRefOrGetter<Window | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: WindowEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof DocumentEventMap>(
  target: MaybeRefOrGetter<Document | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: DocumentEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof HTMLElementEventMap>(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: HTMLElementEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<K extends keyof ElementEventMap>(
  target: MaybeRefOrGetter<Element | null | undefined>,
  event: MaybeRefOrGetter<K>,
  listener: (event: ElementEventMap[K]) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<E extends Event = Event>(
  target: MaybeRefOrGetter<EventTarget | null | undefined>,
  event: MaybeRefOrGetter<string>,
  listener: (event: E) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle
export function useEventListener<E extends Event = Event>(
  event: MaybeRefOrGetter<string>,
  listener: (event: E) => void,
  options?: EventListenerOptionsParam,
): WatchStopHandle`,
    },
    paragraphs: [
      '响应式事件监听封装。省略 `target` 且首参解析为字符串时，默认绑定到 `window`；`target`、`event` 和 `options` 均可为响应式引用或 getter，任一变化时自动解绑旧监听并重新绑定。',
      '传入对象形式的 `options` 时会浅拷贝一份再传给 `addEventListener` 和 `removeEventListener`，避免外部原地修改影响解绑。支持返回句柄手动停止，也会在侦听器清理或作用域销毁时自动解绑。',
    ],
    table: {
      headers: ['参数', '类型', '说明'],
      rows: [
        ['target?', 'MaybeRefOrGetter<EventTarget | null | undefined>', '省略时默认绑定 window'],
        ['event', 'MaybeRefOrGetter<K | string>', '事件名；为空字符串时跳过绑定'],
        ['listener', '(event: E) => void', '按目标与事件名自动推导事件类型'],
        ['options?', 'EventListenerOptionsParam', '支持 boolean 或 AddEventListenerOptions'],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：监听窗口快捷键与文档可见性',
      content: `import { useEventListener } from '@vue-static-template/use'

const stopKeydown = useEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    stopKeydown()
  }
})

useEventListener(document, 'visibilitychange', () => {
  if (document.hidden) console.log('页面进入后台')
})`,
    },
  },
  {
    id: 'use-resize-observer',
    heading: 'useResizeObserver(target, callback, options?)',
    badge: 'Observer',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export type ResizeObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseResizeObserverOptions {
  box?: ResizeObserverBoxOptions
}

export function useResizeObserver(
  target: ResizeObserverTarget,
  callback: ResizeObserverCallback,
  options?: UseResizeObserverOptions,
): WatchStopHandle`,
    },
    paragraphs: [
      '响应式 `ResizeObserver` 封装，支持单个元素或元素数组（自动过滤 `null` 和 `undefined`）。目标列表变化时自动断开旧实例并重新观察。',
      '在缺少 `window` 或 `ResizeObserver` 的环境中直接返回空停止函数。调用返回句柄、侦听器清理或作用域销毁时自动执行 `observer.disconnect()`。',
    ],
    table: {
      headers: ['参数 / 选项', '类型', '说明'],
      rows: [
        ['target', 'ResizeObserverTarget', '单个元素、元素数组、Ref 或 getter'],
        ['callback', 'ResizeObserverCallback', '原生 ResizeObserver 回调'],
        [
          'options.box?',
          'ResizeObserverBoxOptions',
          "观测盒模型（如 'content-box' 或 'border-box'）",
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：实时读取容器宽度',
      content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useResizeObserver } from '@vue-static-template/use'

const box = useTemplateRef<HTMLElement>('box')
const width = ref(0)

useResizeObserver(box, (entries) => {
  const entry = entries[0]
  if (entry) width.value = Math.round(entry.contentRect.width)
})
</script>

<template>
  <div ref="box">宽度：{{ width }} px</div>
</template>`,
    },
  },
  {
    id: 'use-intersection-observer',
    heading: 'useIntersectionObserver(target, callback, options?)',
    badge: 'Observer',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export type IntersectionObserverTarget = MaybeRefOrGetter<
  Element | null | undefined | ReadonlyArray<Element | null | undefined>
>

export interface UseIntersectionObserverOptions {
  root?: MaybeRefOrGetter<Element | Document | null | undefined>
  rootMargin?: string
  threshold?: number | number[]
}

export function useIntersectionObserver(
  target: IntersectionObserverTarget,
  callback: IntersectionObserverCallback,
  options?: UseIntersectionObserverOptions,
): WatchStopHandle`,
    },
    paragraphs: [
      '响应式 `IntersectionObserver` 封装，支持监听单个或多个元素，且 `options.root` 也支持响应式引用或 getter。过滤 `null` 和 `undefined` 后没有任何有效元素时不创建观察器。',
      '缺少 `window` 或 `IntersectionObserver` 时安全返回空停止函数；目标切换、侦听器清理或作用域销毁时自动调用 `observer.disconnect()`。',
    ],
    table: {
      headers: ['选项', '类型', '说明'],
      rows: [
        [
          'root?',
          'MaybeRefOrGetter<Element | Document | null | undefined>',
          '响应式滚动容器，未指定时使用浏览器视口',
        ],
        ['rootMargin?', 'string', "根边界外扩或收缩边距（如 '120px 0px'）"],
        ['threshold?', 'number | number[]', '触发回调的可见比例阈值'],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：检测元素进入视口',
      content: `import { ref } from '@vue-static-template/core/reactivity'
import { useIntersectionObserver } from '@vue-static-template/use'

export function useInView(el: { value: Element | null }) {
  const visible = ref(false)
  const stop = useIntersectionObserver(
    el,
    (entries) => {
      visible.value = entries.some((entry) => entry.isIntersecting)
    },
    { rootMargin: '80px 0px', threshold: 0.1 },
  )
  return { visible, stop }
}`,
    },
  },
  {
    id: 'use-click-outside',
    heading: 'useClickOutside(target, handler, options?)',
    badge: 'DOM 事件',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export type ClickOutsideTarget = MaybeRefOrGetter<Element | null | undefined>
export type ClickOutsideIgnore = MaybeRefOrGetter<Element | null | undefined> | string

export interface UseClickOutsideOptions {
  ignore?: ReadonlyArray<ClickOutsideIgnore>
  capture?: boolean
  event?: 'click' | 'pointerdown' | 'mousedown'
}

export function useClickOutside(
  target: ClickOutsideTarget,
  handler: (event: Event) => void,
  options?: UseClickOutsideOptions,
): WatchStopHandle`,
    },
    paragraphs: [
      '在 `document` 上监听外部交互，目标元素内部判断同时兼容 `event.composedPath()`（Shadow DOM）和 `el.contains()`。默认监听 `click` 并开启捕获阶段（`capture: true`），避免子区域调用 `stopPropagation()` 导致漏判。',
      '缺少 `window` 或 `document` 时直接返回空停止函数。调用返回句柄、侦听器清理或作用域销毁时自动移除 `document` 监听。',
    ],
    table: {
      headers: ['选项', '类型和默认值', '说明'],
      rows: [
        [
          'ignore?',
          'ReadonlyArray<ClickOutsideIgnore>',
          '排除的 CSS 选择器、元素实例、Ref 或 getter（如触发按钮）',
        ],
        ['capture?', 'boolean（默认 true）', '是否在捕获阶段监听 document 事件'],
        [
          'event?',
          "'click' | 'pointerdown' | 'mousedown'（默认 'click'）",
          '用于判定外部点击的事件名',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：点击外部关闭下拉菜单',
      content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function toggle() {
  open.value = !open.value
}

useClickOutside(
  panel,
  () => {
    open.value = false
  },
  { ignore: [trigger] },
)
</script>

<template>
  <button ref="trigger" type="button" @click="toggle">菜单</button>
  <div v-if="open" ref="panel">下拉内容</div>
</template>`,
    },
  },
  {
    id: 'use-media-query',
    heading: 'useMediaQuery(query)',
    badge: '响应式查询',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/use',
      content: `export interface UseMediaQueryReturn extends ComputedRef<boolean> {
  readonly stop: WatchStopHandle
}

export function useMediaQuery(query: MaybeRefOrGetter<string>): UseMediaQueryReturn`,
    },
    paragraphs: [
      '封装 `window.matchMedia(query)` 并返回带 `.stop()` 方法的 `ComputedRef<boolean>`。`query` 支持响应式字符串或 getter；为空字符串时结果重置为 `false`。',
      '缺少 `window` 或 `window.matchMedia` 时返回始终为 `false` 的只读计算属性与空 `stop`。浏览器环境下通过监听 `change` 事件实时更新，并在 `stop()`、侦听器清理或作用域销毁时自动解绑。',
    ],
    code: {
      lang: 'ts',
      title: '示例：监听深色模式偏好',
      content: `import { useMediaQuery } from '@vue-static-template/use'

const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')

// 读取当前匹配状态
console.log(prefersDark.value)

// 需要提前取消监听时调用
prefersDark.stop()`,
    },
  },
]
