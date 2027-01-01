import {
  SIG_INTERSECTION_OBSERVER_SHORT,
  SIG_INTERSECTION_OBSERVER_TYPES,
  SIG_MEDIA_QUERY_SHORT,
  SIG_MEDIA_QUERY_TYPES,
  SIG_RESIZE_OBSERVER_SHORT,
  SIG_RESIZE_OBSERVER_TYPES,
} from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const zhDomObserversHooks: HooksPageEntry[] = [
  {
    slug: 'use-resize-observer',
    kind: 'hook',
    category: 'dom',
    title: 'useResizeObserver',
    navLabel: 'useResizeObserver',
    shortDesc: '响应式 ResizeObserver 封装，支持单元素或多元素尺寸监听。',
    summary:
      '自动过滤 null/undefined 目标，在目标变化时断开旧实例并重新观察，销毁时自动 disconnect()。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: '自动 observer.disconnect()',
      ssr: 'SSR 返回空 stop 句柄',
    },
    demo: 'resize-observer',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与选项',
        signature: SIG_RESIZE_OBSERVER_SHORT,
        fullTypes: SIG_RESIZE_OBSERVER_TYPES,
        paragraphs: [
          '支持单个元素或元素数组。在缺少 `window` 或 `ResizeObserver` 的环境中直接返回空停止函数。',
        ],
        table: {
          headers: ['参数 / 选项', '类型', '说明'],
          rows: [
            ['target', 'ResizeObserverTarget', '单个元素、元素数组、Ref 或 getter'],
            ['callback', 'ResizeObserverCallback', '原生 ResizeObserver 回调'],
            [
              'options.box?',
              'ResizeObserverBoxOptions',
              "观测盒模型（'content-box'、'border-box' 或 'device-pixel-content-box'）",
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '实时读取容器宽度',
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
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useIntersectionObserver', href: './use-intersection-observer.html' },
      { label: 'useElementEffect', href: './use-element-effect.html' },
    ],
  },
  {
    slug: 'use-intersection-observer',
    kind: 'hook',
    category: 'dom',
    title: 'useIntersectionObserver',
    navLabel: 'useIntersectionObserver',
    shortDesc: '响应式 IntersectionObserver 封装，支持响应式 target 与 root。',
    summary:
      '支持单元素或多元素视口可见性监听；过滤空值后无有效元素时不创建观察器，销毁时自动 disconnect()。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: '自动 observer.disconnect()',
      ssr: 'SSR 返回空 stop 句柄',
    },
    demo: 'intersection-observer',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与选项',
        signature: SIG_INTERSECTION_OBSERVER_SHORT,
        fullTypes: SIG_INTERSECTION_OBSERVER_TYPES,
        paragraphs: [
          '`options.root` 也支持响应式引用或 getter。缺少 `window` 或 `IntersectionObserver` 时安全返回空停止函数。',
        ],
        table: {
          headers: ['选项', '类型', '说明'],
          rows: [
            [
              'root?',
              'MaybeRefOrGetter<Element | Document | null | undefined>',
              '滚动容器，默认使用浏览器视口',
            ],
            ['rootMargin?', 'string', "根边界外扩或收缩边距（如 '120px 0px'）"],
            ['threshold?', 'number | number[]', '触发回调的可见比例阈值'],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '检测元素是否进入视口',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useIntersectionObserver } from '@vue-static-template/use'

const sentinel = useTemplateRef<HTMLElement>('sentinel')
const inView = ref(false)

useIntersectionObserver(
  sentinel,
  (entries) => {
    inView.value = entries.some((entry) => entry.isIntersecting)
  },
  { rootMargin: '80px 0px', threshold: 0.1 },
)
</script>

<template>
  <div ref="sentinel">可见状态：{{ inView ? '已进入视口' : '未进入视口' }}</div>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useResizeObserver', href: './use-resize-observer.html' },
      { label: 'useTemplateRef API', href: '../framework/api/dom-and-async.html', external: true },
    ],
  },
  {
    slug: 'use-media-query',
    kind: 'hook',
    category: 'dom',
    title: 'useMediaQuery',
    navLabel: 'useMediaQuery',
    shortDesc: '监听 window.matchMedia(query)，返回带 .stop() 的布尔计算属性。',
    summary:
      '支持响应式查询字符串或 getter；空字符串或 SSR 环境下安全返回 false，并在销毁时解绑 change 事件。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: '自动解绑 change 事件',
      ssr: 'SSR 返回 false',
    },
    demo: 'media-query',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与参数',
        signature: SIG_MEDIA_QUERY_SHORT,
        fullTypes: SIG_MEDIA_QUERY_TYPES,
        paragraphs: [
          '缺少 `window` 或 `window.matchMedia` 时返回始终为 `false` 的只读计算属性与空 `stop()`。浏览器端监听 `change` 事件实时更新。',
        ],
        table: {
          headers: ['参数 / 返回值', '类型', '说明'],
          rows: [
            [
              'query',
              'MaybeRefOrGetter<string>',
              "CSS 媒体查询字符串（如 '(prefers-color-scheme: dark)'）；空字符串重置为 false",
            ],
            [
              '返回值',
              'ComputedRef<boolean> & { readonly stop: WatchStopHandle }',
              '当前是否匹配的只读布尔引用，附手动停止句柄',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '实时响应深色模式与视口宽度',
          content: `<script setup lang="ts">
import { useMediaQuery } from '@vue-static-template/use'

const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
const isWide = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <p>系统深色模式：{{ prefersDark ? '开启' : '关闭' }}</p>
  <p>桌面宽屏：{{ isWide ? '是' : '否' }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'DOM 与观察器总览', href: './dom.html' },
      { label: 'useEventListener', href: './use-event-listener.html' },
    ],
  },
]
