import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const interactionRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-interaction',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '主题切换、共享 Store、点击外部关闭和表单提交',
    summary:
      '主题与跨页共享状态可直接用 @vue-static-template/use 的 defineStore() 搭配 htmlAttrs 自动防闪烁，或用 useLocalStorage / useMediaQuery 加手写防闪烁脚本；弹层用 useClickOutside，表单优先用原生 action，需要内联反馈时再用 @submit.prevent 搭配 fetch。',
    sections: [
      {
        id: 'recipe-theme',
        heading: '主题切换：组合式函数加防闪烁脚本',
        badge: '约 3.7 KB gzip',
        paragraphs: [
          '主题状态依赖 `document` 和 `localStorage`，只能在浏览器里读写，所以放进以 `use` 开头的组合式函数。因为它返回 `ref`，函数名必须符合 `useXxx` 规范，编译器才能跨模块追踪依赖。',
          '组合式函数在页面加载时才运行，首屏已经渲染完毕，深色用户可能看到一次白屏闪烁。把「读取偏好并写 class」这件事前移到 `index.html` 的内联脚本里，脚本在首帧绘制前执行。',
          '下面的 `useDark` 展示最精简的手写版本；生产项目可直接组合 `@vue-static-template/use` 的 `useLocalStorage` 和 `useMediaQuery`，自带同页多组件实时同步、跨标签页同步、字符串无引号默认序列化（兼容上方 `index.html` 脚本）、SSR/SSG 安全降级和作用域自动清理；若希望省去手写 `index.html` 防闪烁脚本并在多组件间共享 Store，请直接看下一节 `defineStore()`。完整参数见 API 参考 `@vue-static-template/use`（`/api/use.html`）。',
        ],
        codes: [
          {
            lang: 'html',
            title: 'index.html：在 <head> 里内联，避免首屏闪烁',
            content: `<script>
  try {
    const saved = localStorage.getItem('theme')
    const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.classList.toggle('dark', dark)
  } catch {}
</script>`,
          },
          {
            lang: 'ts',
            title: 'src/composables/useDark.ts（最小手写版）',
            content: `import { ref, watch } from 'vite-plugin-vue-static'

export function useDark(storageKey = 'theme') {
  const isDark = ref(document.documentElement.classList.contains('dark'))

  watch(isDark, (dark) => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem(storageKey, dark ? 'dark' : 'light')
  })

  function toggle() {
    isDark.value = !isDark.value
  }

  return { isDark, toggle }
}`,
          },
          {
            lang: 'ts',
            title: 'src/composables/useDark.ts（使用 @vue-static-template/use，含跟随系统偏好）',
            content: `import { computed, watchEffect } from '@vue-static-template/core/reactivity'
import { useLocalStorage, useMediaQuery } from '@vue-static-template/use'

type ThemeMode = 'auto' | 'light' | 'dark'

export function useDark(storageKey = 'theme') {
  const mode = useLocalStorage<ThemeMode>(storageKey, 'auto')
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const isDark = computed(() => (mode.value === 'auto' ? prefersDark.value : mode.value === 'dark'))

  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark.value)
    }
  })

  function toggle() {
    mode.value = isDark.value ? 'light' : 'dark'
  }

  return { isDark, mode, toggle }
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/ThemeToggle.vue',
            content: `<script setup lang="ts">
import { useDark } from '@/composables/useDark'

const { isDark, toggle } = useDark()
</script>

<template>
  <button type="button" :aria-pressed="isDark" @click="toggle">
    {{ isDark ? '切换为浅色' : '切换为深色' }}
  </button>
</template>`,
          },
        ],
        tip: {
          title: '想要完全 0 B 的切换？',
          body: '把主题交给 CSS：prefers-color-scheme 媒体查询覆盖多数需求，不需要任何脚本。只有「用户可手动覆盖系统偏好」时才需要上面的组合式函数。',
        },
      },
      {
        id: 'recipe-shared-store',
        heading: '跨页共享状态与自动防闪烁：defineStore()',
        badge: '@vue-static-template/use',
        paragraphs: [
          '在多页静态站里选择状态管理方式时，直接按场景对照下表即可，不需要纠结：',
          "当顶栏、侧边栏和设置页等多个组件都需要读写同一份共享状态（如主题模式、字号偏好或购物车），直接使用 `@vue-static-template/use` 的 `defineStore(id, setup, options?)`。它默认仅保留同页内存单例（`persist: false`，防止误持久化 `loading` 和弹窗状态）；显式传入 `persist: 'local'` 或 `'session'` 后开启跨页持久化（默认键 `'vst:store:' + id`、`flush: 'post'` 批合并并在离页时自动刷盘），且解构 `const { isDark, toggle } = useThemeStore()` 不会丢失响应性。",
          '同时配置 `persist` 与 `htmlAttrs` 后，`vite-plugin-vue-static` 会在开发与构建期自动向用到该 Store 的页面 `<head>` 注入防闪烁恢复脚本，无需手动维护 `index.html` 内联脚本；未使用该 Store 的页面保持 0 B 注入。',
        ],
        table: {
          headers: ['需求', '优先使用'],
          rows: [
            ['组件自己的临时状态', 'ref'],
            ['单个需要持久化的独立值', 'useLocalStorage'],
            ['单个需要会话保存的值', 'useSessionStorage'],
            ['多组件共享业务状态和操作', 'defineStore'],
            ['多个关联字段需要统一持久化', "defineStore（配 persist: 'local' | 'session'）"],
            ['需要首屏 HTML 属性恢复防闪烁', 'defineStore（配 persist + htmlAttrs）'],
          ],
        },
        codes: [
          {
            lang: 'ts',
            title: 'src/stores/theme.ts',
            content: `import { computed, ref } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref<'light' | 'dark'>('light')
    const isDark = computed(() => mode.value === 'dark')

    function toggle() {
      mode.value = mode.value === 'dark' ? 'light' : 'dark'
    }

    return { mode, isDark, toggle }
  },
  {
    persist: 'local',
    htmlAttrs: { mode: 'data-theme' },
  },
)`,
          },
          {
            lang: 'vue',
            title: 'src/components/ThemeSwitch.vue',
            content: `<script setup lang="ts">
import { useThemeStore } from '@/stores/theme'

const { isDark, toggle } = useThemeStore()
</script>

<template>
  <button type="button" :aria-pressed="isDark" @click="toggle">
    {{ isDark ? '切换为浅色' : '切换为深色' }}
  </button>
</template>`,
          },
          {
            lang: 'css',
            title: 'src/styles/theme.css（配合 html[data-theme] 零闪烁生效）',
            content: `:root {
  --bg: #ffffff;
  --fg: #111827;
}

html[data-theme='dark'] {
  --bg: #0f172a;
  --fg: #f8fafc;
}`,
          },
        ],
        tip: {
          title: '仅用到该 Store 的页面才会注入',
          body: '未导入 useThemeStore 的纯静态页面不会获得任何 <head> 脚本或 JS 产物，继续保持 0 B。',
        },
      },
      {
        id: 'recipe-click-outside',
        heading: '菜单与弹层：点击外部自动关闭',
        paragraphs: [
          '下拉菜单和自定义弹层常见需求是「点击区域外自动收起」。直接调用 `@vue-static-template/use` 的 `useClickOutside` 即可，通过 `ignore` 排除触发按钮，避免捕获阶段抢先关闭后又被点击事件重新打开。菜单销毁或 `v-if` 切换为 `false` 时会自动解绑监听（详见 API 参考 `@vue-static-template/use`）。',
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
  <button ref="trigger" type="button" :aria-expanded="open" @click="toggleMenu">
    操作菜单
  </button>
  <div v-if="open" ref="menu" role="menu">
    <a href="/docs/index.html">查看文档</a>
  </div>
</template>`,
        },
      },
      {
        id: 'recipe-form-native',
        heading: '表单提交（一）：原生 action，0 B JS',
        paragraphs: [
          '静态站没有自己的后端，表单通常投递到第三方端点（Formspree、Getform、自建 Serverless 等）。最简单的写法就是原生 `<form action method>`，零脚本，也不会有校验逻辑的维护成本。用 `required`、`type="email"` 等原生属性做基础校验。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/contact.vue',
          content: `<template>
  <form action="https://formspree.io/f/your-id" method="POST">
    <label>
      邮箱
      <input type="email" name="email" required />
    </label>
    <label>
      留言
      <textarea name="message" rows="4" required></textarea>
    </label>
    <button type="submit">发送</button>
  </form>
</template>`,
        },
      },
      {
        id: 'recipe-form-fetch',
        heading: '表单提交（二）：需要内联反馈时用 @submit.prevent',
        paragraphs: [
          '需要「提交中」「已发送」这类即时反馈、又不想整页跳转时，用 `@submit.prevent` 拦截默认行为，再用 `fetch` 发送 `FormData`。状态用一个字符串联合类型的 `ref`，模板里分支渲染。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ContactForm.vue',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

type Status = 'idle' | 'sending' | 'done' | 'error'

const ENDPOINT = 'https://formspree.io/f/your-id'
const status = ref<Status>('idle')

async function submit(event: SubmitEvent) {
  const form = event.currentTarget as HTMLFormElement
  status.value = 'sending'
  try {
    const res = await fetch(ENDPOINT, {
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
    <p v-if="status === 'done'">已发送，谢谢！</p>
    <p v-if="status === 'error'">发送失败，请稍后重试。</p>
  </form>
</template>`,
        },
        tip: {
          title: '不要把密钥写进前端',
          body: '任何出现在浏览器里的 token 都是公开的。需要鉴权的写操作请交给第三方表单服务或你自己的 Serverless 函数，由它保管密钥。',
          variant: 'destructive',
        },
      },
      {
        id: 'recipe-rich-island',
        heading: '复杂流式交互孤岛：Web Component / Preact 逃生舱',
        badge: '架构边界',
        paragraphs: [
          'Vue Static Template 专注静态骨架与轻量细粒度 DOM 交互（零 VDOM）。当页面里仅有一小块区域需要高频流式渲染、复杂树 diff 或完整富文本/虚拟列表引擎（例如流式 AI 对话面板、实时协同画板或大型数据透视表）时，**不要试图把整个页面改回 SPA**，也不要硬塞进编译期静态模板。',
          '推荐采用「静态占位容器 + 懒加载独立孤岛」模式：在 `.vue` 页面里只输出一个零 JS 占位容器并通过 `data-*` 传递初始配置，随后由独立 `.ts` 挂载模块按需动态 `import()` 一个原生 Web Component 或极轻 Preact 孤岛（或配合 `defineAsyncComponent` + `hydrateOnVisible` 延迟到进入视口时加载），让页面 95% 的内容继续保持 0 B JS 与秒开首屏。',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/components/AiChatIsland.vue（静态占位 + 视口触发懒挂载）',
            content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useIntersectionObserver } from '@vue-static-template/use'

const { endpoint = '/api/chat' } = defineProps<{ endpoint?: string }>()
const host = useTemplateRef<HTMLDivElement>('host')
let mounted = false

const stop = useIntersectionObserver(
  host,
  async (entries) => {
    if (mounted || !entries.some((e) => e.isIntersecting) || !host.value) return
    mounted = true
    stop()
    // 仅在滚动进入视口时按需拉取重交互孤岛（Rolldown 自动拆至独立异步 chunk）
    const { mountAiChatWidget } = await import('@/islands/ai-chat')
    mountAiChatWidget(host.value, { endpoint })
  },
  { rootMargin: '160px 0px' },
)
</script>

<template>
  <div ref="host" class="ai-chat-slot" :data-endpoint="endpoint">
    <p class="ai-chat-placeholder">正在加载智能助手…</p>
  </div>
</template>`,
          },
          {
            lang: 'ts',
            title: 'src/islands/ai-chat.ts（独立挂载 Web Component 或 Preact 孤岛）',
            content: `export function mountAiChatWidget(el: HTMLElement, opts: { endpoint: string }) {
  el.replaceChildren()
  // 可直接挂载自定义 Web Component（customElements.define），或在此调用 preact render()
  const widget = document.createElement('ai-chat-panel')
  widget.setAttribute('endpoint', opts.endpoint)
  el.appendChild(widget)
}`,
          },
        ],
        tip: {
          title: '清晰划分零 VDOM 与富交互边界',
          body: '内容骨架、导航、卡片、表单与弹窗优先使用零 VDOM SFC 与原生 HTML5；仅对真正需要高频流式 diff 的局部模块使用异步孤岛逃生舱，兼顾首屏零水合与复杂交互能力。',
        },
      },
    ],
  },
]
