import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const interactionRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-interaction',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '主题切换、共享状态与表单',
    summary:
      '用 defineStore() 实现跨页共享与首屏防闪烁，用 useClickOutside 处理点击外部收起，表单优先原生 action 或 @submit.prevent。',
    sections: [
      {
        id: 'recipe-theme',
        heading: '主题切换与防闪烁脚本',
        paragraphs: [
          '仅需跟随系统深浅色时，纯 CSS `prefers-color-scheme` 即可保持 0 B JS。',
          '需要手动切换并持久化时，把读取 `localStorage` 并切换根元素 class 的逻辑放进 `index.html` 的 `<head>` 内联脚本里，避免深色用户首屏闪白；运行期切换交给 `useLocalStorage` 或下一节的 `defineStore()`（完整 API 见 [Hooks 频道](../hooks/overview.html)）。',
        ],
        code: {
          lang: 'html',
          title: 'index.html',
          content: `<script>
  try {
    const saved = localStorage.getItem('theme')
    const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.classList.toggle('dark', dark)
  } catch {}
</script>`,
        },
        bullets: [
          '封装主题逻辑的组合式函数必须以 `useXxx` 命名，且从 `@vue-static-template/core/reactivity`（或当前框架包）导入响应式原语。',
          '若想省去手写 `<head>` 脚本，直接改用下一节 `defineStore()` 的 `persist` + `htmlAttrs`。',
        ],
      },
      {
        id: 'recipe-shared-store',
        heading: '跨页共享状态（defineStore）',
        paragraphs: [
          '多个组件或页面共享主题、字号等状态时，直接使用 `@vue-static-template/use` 的 [defineStore()](../hooks/store.html)。配置 `persist` 与 `htmlAttrs` 后，`vite-plugin-vue-static` 会自动向用到该 Store 的页面 `<head>` 注入防闪烁脚本，未使用的页面保持 0 B 注入。',
        ],
        code: {
          lang: 'ts',
          title: 'src/stores/theme.ts',
          content: `import { computed, ref } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref<'light' | 'dark'>('light')
    const isDark = computed(() => mode.value === 'dark')
    const toggle = () => {
      mode.value = mode.value === 'dark' ? 'light' : 'dark'
    }
    return { mode, isDark, toggle }
  },
  { persist: 'local', htmlAttrs: { mode: 'data-theme' } },
)`,
        },
        bullets: [
          '单个独立持久化值优先用 `useLocalStorage`；组件临时状态直接用 `ref()`。',
          '完整选项（`pick`/`omit`、`$reset()`、`$dispose()` 与自定义序列化器）见 [共享 Store 文档](../hooks/store.html)。',
        ],
      },
      {
        id: 'recipe-click-outside',
        heading: '点击外部自动关闭',
        paragraphs: [
          '下拉菜单和自定义浮层可调用 `@vue-static-template/use` 的 [useClickOutside](../hooks/dom.html#use-click-outside)。务必通过 `ignore` 排除触发按钮，避免点按钮关闭时又立刻被重新打开。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/DropdownMenu.vue',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const menu = useTemplateRef<HTMLDivElement>('menu')

function toggleMenu() {
  open.value = !open.value
}

useClickOutside(
  menu,
  () => {
    open.value = false
  },
  { ignore: [trigger] },
)
</script>

<template>
  <button ref="trigger" type="button" :aria-expanded="open" @click="toggleMenu">菜单</button>
  <div v-if="open" ref="menu" role="menu"><a href="/docs/index.html">查看文档</a></div>
</template>`,
        },
      },
      {
        id: 'recipe-form-submit',
        heading: '表单提交：原生 action 与异步反馈',
        paragraphs: [
          '静态站表单通常投递至 Formspree 或自有 Serverless 接口。无需内联提示时直接用原生 `<form action method>`，保持 **0 B JS**；需要「提交中 / 已发送」状态时改用 `@submit.prevent` 配合 `fetch`。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ContactForm.vue',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const status = ref<'idle' | 'sending' | 'done' | 'error'>('idle')

async function submit(event: SubmitEvent) {
  const form = event.currentTarget as HTMLFormElement
  status.value = 'sending'
  try {
    const res = await fetch('https://formspree.io/f/your-id', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(form),
    })
    status.value = res.ok ? 'done' : 'error'
    if (res.ok) form.reset()
  } catch {
    status.value = 'error'
  }
}
</script>

<template>
  <form @submit.prevent="submit($event)">
    <input type="email" name="email" required />
    <textarea name="message" required></textarea>
    <button type="submit" :disabled="status === 'sending'">发送</button>
    <p v-if="status === 'done'">已发送。</p>
    <p v-if="status === 'error'">发送失败，请稍后重试。</p>
  </form>
</template>`,
        },
        tip: {
          title: '不要把密钥写进前端',
          body: '浏览器脚本里的所有 token 都是公开的；需要鉴权的写入操作必须经过第三方表单服务或后端 Serverless 接口。',
          variant: 'destructive',
        },
      },
      {
        id: 'recipe-rich-island',
        heading: '重交互孤岛按需挂载',
        paragraphs: [
          '极少数需要高频流式 diff 的模块（如 AI 对话面板、复杂协同画板）不需要把整页改回 SPA：在 `.vue` 里只输出占位容器，进入视口后通过 `useIntersectionObserver`（见 [DOM Hooks](../hooks/dom.html)）动态 `import()` 独立 Web Component 或轻量渲染器挂载，让页面其余部分继续保持 0 B JS。',
        ],
      },
    ],
  },
]
