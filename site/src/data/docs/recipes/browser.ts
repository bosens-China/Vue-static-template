import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const browserRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-browser-libs',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '远程 API 和第三方浏览器库',
    summary:
      '先问「这份数据每个访客都一样吗」：一样就在构建期抓取，0 B JS；不一样再在浏览器 fetch。第三方库按交互动态 import()，并把构建期库与浏览器库分模块存放。',
    sections: [
      {
        id: 'recipe-remote-decision',
        heading: '远程数据：构建期优先',
        paragraphs: [
          '这个框架没有 `onMounted`，也不做水合。能在构建期拿到的数据就在构建期拿到：`src/data/*.ts` 或 `.paths.ts` 支持顶层 `await`，结果直接展开进 HTML，页面不增加任何脚本。只有「每个访客看到的内容不同」或「需要实时刷新」时才让浏览器去请求。',
        ],
        table: {
          headers: ['数据特征', '推荐做法', '产物'],
          rows: [
            [
              '所有访客一致，发版时更新即可（Star 数、发行说明）',
              '`src/data/*.ts` 顶层 `await fetch()`',
              '静态 HTML，0 B JS',
            ],
            [
              '可缓存的公共数据，需要比发版更新',
              '浏览器 `fetch()` 静态 JSON 或公共 API',
              '一个轻量页面脚本',
            ],
            ['与登录用户相关', '浏览器 `fetch()` 并带凭证', '需自备后端与鉴权'],
          ],
        },
      },
      {
        id: 'recipe-remote-build',
        heading: '做法一：构建期抓取',
        paragraphs: [],
        code: {
          lang: 'ts',
          title: 'src/data/release.ts',
          content: `interface Release {
  tag_name: string
  html_url: string
}

const res = await fetch('https://api.github.com/repos/vuejs/core/releases/latest')
if (!res.ok) {
  throw new Error('获取发行版失败：' + res.status)
}

export const latest = (await res.json()) as Release`,
        },
        tip: {
          title: '构建期失败要显式',
          body: '构建期请求失败时直接抛错，比悄悄输出空数据更容易被 CI 发现。需要容错时，请在这里给出明确的兜底值并写清原因。',
          variant: 'default',
        },
      },
      {
        id: 'recipe-remote-browser',
        heading: '做法二：浏览器端请求',
        paragraphs: [
          '页面加载时直接调用一次异步函数即可（组件顶层脚本在页面加载时运行）。把「状态」「数据」「错误」放进同一个状态机，模板里分支渲染，避免出现多个互相矛盾的布尔值。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/LatestPosts.vue',
          content: `<script setup lang="ts">
import { ref, usePage } from 'vite-plugin-vue-static'

interface PostItem {
  title: string
  url: string
}

const page = usePage()
const state = ref<'loading' | 'ready' | 'error'>('loading')
const items = ref<PostItem[]>([])

async function load() {
  try {
    const res = await fetch(page.rootPrefix + 'search-index.json')
    if (!res.ok) throw new Error(String(res.status))
    items.value = ((await res.json()) as PostItem[]).slice(0, 5)
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}

load()
</script>

<template>
  <p v-if="state === 'loading'">加载中⋯⋯</p>
  <p v-else-if="state === 'error'">加载失败，请刷新重试。</p>
  <ul v-else>
    <li v-for="item in items" :key="item.url">
      <a :href="item.url">{{ item.title }}</a>
    </li>
  </ul>
</template>`,
        },
      },
      {
        id: 'recipe-third-party',
        heading: '第三方浏览器库：按交互加载',
        paragraphs: [
          '浏览器用到的 npm 包会被 Rolldown 拆到 `assets/js/vendor/`。想让没有用到它的访客零成本，就把 `import()` 放进事件处理函数里，用户点击或元素进入视口时才下载。库需要挂载点时用 `useTemplateRef`。',
          '这个框架没有 `onUnmounted`：多页站点切换页面即销毁整个文档，一般不需要清理。需要在同一页内反复开关时，在你的关闭函数里调用库自己的 `destroy()` 或 `dispose()`。',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ChartBox.vue',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'

const host = useTemplateRef<HTMLDivElement>('host')
const loaded = ref(false)

async function showChart() {
  const { Chart } = await import('chart.js/auto')
  if (!host.value) return
  const canvas = document.createElement('canvas')
  host.value.replaceChildren(canvas)
  new Chart(canvas, {
    type: 'bar',
    data: { labels: ['A', 'B', 'C'], datasets: [{ data: [3, 5, 2] }] },
  })
  loaded.value = true
}
</script>

<template>
  <button type="button" :disabled="loaded" @click="showChart">显示图表</button>
  <div ref="host"></div>
</template>`,
        },
      },
      {
        id: 'recipe-split-modules',
        heading: '构建期库和浏览器库分模块存放',
        paragraphs: [
          '同一个 `.ts` 模块里既导入 `shiki`、`marked` 这类构建期包、又导出浏览器用的函数，打包器出于副作用保守原则可能把构建期包带进 `vendor/`。规则很简单：**构建期工具放 `src/data/` 或 `.paths.ts`，浏览器工具放 `src/composables/` 或 `src/utils/`，互不导入**。构建末段会对残留的裸副作用 `vendor` 导入给出附源路径的告警，按提示拆分即可。',
        ],
        bullets: [
          '在页面里看见意外的 `vendor/*.js`：先看终端的 `BARE_SIDE_EFFECT_VENDOR` 告警指向的源文件。',
          '想确认哪个页面为什么带了 JS：见「子目录部署与排查意外 JS」。',
        ],
      },
    ],
  },
]
