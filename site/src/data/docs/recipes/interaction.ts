import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const interactionRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-interaction',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '主题切换和表单提交',
    summary:
      '主题切换用一个 useDark() 组合式函数加 index.html 内联防闪烁脚本；表单优先用原生 action 提交，需要内联反馈时再用 @submit.prevent 搭配 fetch。',
    sections: [
      {
        id: 'recipe-theme',
        heading: '主题切换：组合式函数加防闪烁脚本',
        badge: '约 2.5 KB gzip',
        paragraphs: [
          '主题状态依赖 `document` 和 `localStorage`，只能在浏览器里读写，所以放进以 `use` 开头的组合式函数。因为它返回 `ref`，函数名必须符合 `useXxx` 规范，编译器才能跨模块追踪依赖。',
          '组合式函数在页面加载时才运行，首屏已经渲染完毕，深色用户可能看到一次白屏闪烁。把「读取偏好并写 class」这件事前移到 `index.html` 的内联脚本里，脚本在首帧绘制前执行。',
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
            title: 'src/composables/useDark.ts',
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
    ],
  },
]
