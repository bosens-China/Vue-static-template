import {
  SIG_CLICK_OUTSIDE_SHORT,
  SIG_CLICK_OUTSIDE_TYPES,
  SIG_ELEMENT_EFFECT_SHORT,
  SIG_ELEMENT_EFFECT_TYPES,
  SIG_EVENT_LISTENER_SHORT,
  SIG_EVENT_LISTENER_TYPES,
} from '../signatures/dom.js'
import type { HooksPageEntry } from '../types.js'

export const zhDomEventsHooks: HooksPageEntry[] = [
  {
    slug: 'use-element-effect',
    kind: 'hook',
    category: 'dom',
    title: 'useElementEffect',
    navLabel: 'useElementEffect',
    shortDesc: '基于 watchEffect 监听目标元素挂载、切换与卸载，自动执行清理函数。',
    summary:
      '当目标元素挂载或切换时运行 setup(el)，并在元素变更、再次执行或停止时自动运行返回的清理回调。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: 'onWatcherCleanup(stop, true)',
      ssr: 'SSR 返回空 stop 句柄',
    },
    demo: 'element-effect',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与参数',
        signature: SIG_ELEMENT_EFFECT_SHORT,
        fullTypes: SIG_ELEMENT_EFFECT_TYPES,
        paragraphs: [
          '目标非空时调用 `setup(el)`；若 `setup` 返回清理函数，会在目标变化、再次执行或停止时经 [`onWatcherCleanup`](../framework/api/reactivity-core.html) 自动调用。',
          '缺少 `window` 的 SSR / SSG 环境直接返回空停止函数。全部 6 个 DOM 组合式函数均会调用 `onWatcherCleanup(stop, true)`；与其余 5 个函数不同，本函数未额外调用 `_onScopeDispose(stop)`，仅在侦听器清理时回收。',
        ],
        table: {
          headers: ['参数', '类型', '说明'],
          rows: [
            ['target', 'ElementEffectTarget<T>', '元素实例、useTemplateRef()、Ref 或 getter'],
            ['setup', '(el: T) => void | (() => void)', '元素存在时执行，可选返回清理回调'],
            ['options?', 'WatchEffectOptions', "透传给 watchEffect()（如 flush: 'post' | 'sync'）"],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '初始化并清理 Canvas 绘制',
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
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useTemplateRef API', href: '../framework/api/dom-and-async.html', external: true },
      { label: 'useResizeObserver', href: './use-resize-observer.html' },
    ],
  },
  {
    slug: 'use-event-listener',
    kind: 'hook',
    category: 'dom',
    title: 'useEventListener',
    navLabel: 'useEventListener',
    shortDesc: '响应式事件监听，支持省略 target 默认绑定 window 并自动解绑。',
    summary:
      'target、event 与 options 均支持响应式引用或 getter，任一变化时自动解绑旧监听并重新绑定。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: '自动 removeEventListener',
      ssr: 'SSR 返回空 stop 句柄',
    },
    demo: 'event-listener',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与参数',
        signature: SIG_EVENT_LISTENER_SHORT,
        fullTypes: SIG_EVENT_LISTENER_TYPES,
        paragraphs: [
          '省略 `target` 且首参解析为字符串时默认绑定 `window`。传入对象形式的 `options` 时会浅拷贝后再传给 `addEventListener` / `removeEventListener`，避免外部原地修改影响解绑。',
        ],
        table: {
          headers: ['参数', '类型', '说明'],
          rows: [
            [
              'target?',
              'MaybeRefOrGetter<EventTarget | null | undefined>',
              '省略时默认绑定 window',
            ],
            ['event', 'MaybeRefOrGetter<K | string>', '事件名；为空字符串时跳过绑定'],
            ['listener', '(event: E) => void', '按目标与事件名自动推导事件类型'],
            ['options?', 'EventListenerOptionsParam', '支持 boolean 或 AddEventListenerOptions'],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '监听 Escape 快捷键与页面可见性',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useEventListener } from '@vue-static-template/use'

const lastKey = ref('未按下')

useEventListener('keydown', (event) => {
  lastKey.value = event.key
})
</script>

<template>
  <p>最近按键：{{ lastKey }}</p>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useClickOutside', href: './use-click-outside.html' },
      { label: 'useThrottle', href: './use-throttle.html' },
    ],
  },
  {
    slug: 'use-click-outside',
    kind: 'hook',
    category: 'dom',
    title: 'useClickOutside',
    navLabel: 'useClickOutside',
    shortDesc: '检测目标元素外部点击，兼容 Shadow DOM 与 ignore 排除列表。',
    summary:
      '默认在捕获阶段监听 document click，内部判断同时兼容 event.composedPath() 与 el.contains()。',
    meta: {
      category: 'DOM 与观察器',
      pkg: '@vue-static-template/use',
      cleanup: '自动移除 document 监听',
      ssr: 'SSR 返回空 stop 句柄',
    },
    demo: 'click-outside',
    sections: [
      {
        id: 'signature',
        heading: '函数签名与选项',
        signature: SIG_CLICK_OUTSIDE_SHORT,
        fullTypes: SIG_CLICK_OUTSIDE_TYPES,
        paragraphs: [
          '默认开启捕获阶段（`capture: true`），避免子区域调用 `stopPropagation()` 导致漏判。可通过 `ignore` 排除触发按钮或 CSS 选择器。',
        ],
        table: {
          headers: ['选项', '类型和默认值', '说明'],
          rows: [
            [
              'ignore?',
              'ReadonlyArray<ClickOutsideIgnore>',
              '排除的 CSS 选择器、元素实例、Ref 或 getter',
            ],
            ['capture?', 'boolean（默认 true）', '是否在捕获阶段监听 document 事件'],
            [
              'event?',
              "'click' | 'pointerdown' | 'mousedown'（默认 'click'）",
              '用于判定外部点击的事件名',
            ],
          ],
        },
      },
      {
        id: 'usage',
        heading: '在 SFC 中使用',
        code: {
          lang: 'vue',
          title: '点击外部关闭下拉菜单',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function toggle() {
  open.value = !open.value
}

useClickOutside(panel, () => {
  open.value = false
}, { ignore: [trigger] })
</script>

<template>
  <button ref="trigger" type="button" @click="toggle">菜单</button>
  <div v-if="open" ref="panel">下拉内容</div>
</template>`,
        },
        paragraphs: [],
      },
    ],
    seeAlso: [
      { label: 'useEventListener', href: './use-event-listener.html' },
      { label: 'DOM 与观察器总览', href: './dom.html' },
    ],
  },
]
