import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const browserRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-browser-libs',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '远程 API 与第三方浏览器库',
    summary:
      '构建期一致的数据直接用顶层 await 展开为 0 B HTML；实时交互请求用 useAsyncAction，第三方 DOM 库配合 useTemplateRef / useElementEffect 按需挂载。',
    sections: [
      {
        id: 'recipe-build-vs-browser',
        heading: '构建期与浏览器分工',
        paragraphs: [
          '动手前先问一句：**这份数据每个访客看到的是否相同？** 相同就在 `src/data/*.ts` 或 `.paths.ts` 用顶层 `await` 拉取，否则再交给浏览器请求。',
        ],
        table: {
          headers: ['场景', '运行阶段', '推荐写法'],
          rows: [
            [
              '静态榜单、发行说明等公共数据',
              '构建期',
              '`src/data/*.ts` 顶层 `await fetch()`（0 B JS）',
            ],
            [
              '随用户输入触发的异步请求',
              '浏览器',
              '调用 `@vue-static-template/use` 的 `useAsyncAction()`',
            ],
            [
              '原生 DOM 挂载与第三方库',
              '浏览器',
              '配合 `useTemplateRef()` 与 `useElementEffect()`',
            ],
            ['重型可视化或编辑器', '浏览器（按需）', '在事件函数内动态 `await import(...)`'],
          ],
        },
        tip: {
          variant: 'destructive',
          title: '禁止在顶层 const 中直接读取浏览器全局并放进模板',
          body: '如 `const theme = localStorage.getItem("theme")` 会触发 `STATIC_EVAL_ERROR`；请改用 `const theme = ref("light")` 后在顶层赋值，或抽为 `useXxx()` 组合式函数。',
        },
      },
      {
        id: 'recipe-remote-build',
        heading: '构建期抓取数据（0 B JS）',
        paragraphs: [
          '`src/data/*.ts` 支持顶层 `await`，结果在构建期直接写入 HTML，零浏览器脚本。请求失败时建议直接抛错，便于 CI 第一时间发现异常。',
        ],
        code: {
          lang: 'ts',
          title: 'src/data/release.ts',
          content: `interface Release {
  tag_name: string
  html_url: string
}

const res = await fetch('https://api.github.com/repos/vuejs/core/releases/latest')
if (!res.ok) throw new Error('Failed to fetch release: ' + res.status)

export const latest = (await res.json()) as Release`,
        },
      },
      {
        id: 'recipe-remote-browser',
        heading: '浏览器端请求（useAsyncAction）',
        paragraphs: [
          '随输入或筛选频繁触发请求时，推荐使用 `@vue-static-template/use` 的 [useAsyncAction](../hooks/state-and-async.html#use-async-action)：统一管理 `pending`、`error`、`data`，并在重跑或销毁时自动中止旧请求的 `AbortSignal` 防止竞态覆盖。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/SearchPosts.vue',
          content: `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import { useAsyncAction } from '@vue-static-template/use'

interface PostItem {
  title: string
  url: string
}

const page = usePage()
const { data: items, error, pending, execute } = useAsyncAction(
  async ({ signal }, keyword: string) => {
    const res = await fetch(page.rootPrefix + 'search-index.json', { signal })
    if (!res.ok) throw new Error(String(res.status))
    const list = (await res.json()) as PostItem[]
    const q = keyword.trim().toLowerCase()
    return q ? list.filter((item) => item.title.toLowerCase().includes(q)).slice(0, 5) : list.slice(0, 5)
  },
  { initialData: [] as PostItem[] },
)

function handleSearch(event: Event) {
  execute((event.target as HTMLInputElement).value)
}

execute('')
</script>

<template>
  <input type="search" placeholder="筛选文章" @input="handleSearch($event)" />
  <p v-if="pending">加载中…</p>
  <p v-else-if="error">加载失败，请稍后重试。</p>
  <ul v-else-if="items">
    <li v-for="item in items" :key="item.url"><a :href="item.url">{{ item.title }}</a></li>
  </ul>
</template>`,
        },
        bullets: [
          '静态 JSON 地址统一通过 `page.rootPrefix` 拼接，确保子目录部署正常。',
          '回调参数即使不用 `signal`，也须保留首参占位（如 `async (_ctx, id: string) => ...`）。',
        ],
      },
      {
        id: 'recipe-third-party',
        heading: '第三方库挂载与自动清理',
        paragraphs: [
          '需要操作真实 DOM 的库（图表、编辑器、地图）推荐用 `useTemplateRef()` 获取元素，再用 [useElementEffect](../hooks/dom.html) 在元素挂载/卸载时自动执行初始化与清理。重型依赖可放进事件函数用 `await import(...)` 懒加载。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ChartBox.vue',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useElementEffect } from '@vue-static-template/use'

const host = useTemplateRef<HTMLDivElement>('host')
const open = ref(false)

function toggleChart() {
  open.value = !open.value
}

useElementEffect(host, (el) => {
  let disposed = false
  let chart: { destroy: () => void } | undefined

  void import('chart.js/auto').then(({ Chart }) => {
    if (disposed) return
    const canvas = document.createElement('canvas')
    el.replaceChildren(canvas)
    chart = new Chart(canvas, {
      type: 'bar',
      data: { labels: ['A', 'B'], datasets: [{ data: [3, 5] }] },
    })
  })

  return () => {
    disposed = true
    chart?.destroy()
  }
})
</script>

<template>
  <button type="button" @click="toggleChart">切换图表</button>
  <div v-if="open" ref="host"></div>
</template>`,
        },
        bullets: [
          '构建期库（`shiki`、`marked`）放 `src/data/` 或 `.paths.ts`，浏览器工具放 `src/utils/`，切勿混写在同一模块以防触发 `BARE_SIDE_EFFECT_VENDOR` 告警。',
          '排查页面意外引入的 JS 体积，见 [部署与排查意外 JS](./recipe-deploy.html)。',
        ],
      },
    ],
  },
]
