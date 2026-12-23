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
        id: 'recipe-build-vs-browser',
        heading: '构建期 vs 浏览器环境分工速查表',
        paragraphs: [
          '写页面和组件前，先对照下面 6 类高频场景确定代码该留在构建期还是交给浏览器，避免把 `localStorage`、`window` 写进静态常量，或把构建期大依赖拖进 `vendor/`：',
        ],
        table: {
          headers: ['场景', '运行阶段', '推荐写法', '产物特征'],
          rows: [
            [
              '1. 静态数据与构建期聚合',
              '构建期（Node.js）',
              '放入 `src/data/*.ts`（支持顶层 `await` 与纯函数）并静态 `import`',
              '编译期直接展开为 HTML，0 B JS',
            ],
            [
              '2. 点击与表单交互回调',
              '浏览器（交互触发）',
              '在 `<script setup>` 写具名函数并绑定 `@click="handleAction"`',
              '仅在事件触发时运行，保留原函数名',
            ],
            [
              '3. 原生 DOM 挂载与测量',
              '浏览器（页面加载 / 交互）',
              "用 `useTemplateRef<T>('el')` 获取元素后再调 `focus()`、`showModal()` 等",
              '编译为精准 `querySelector` 引用',
            ],
            [
              '4. 浏览器专属第三方库',
              '浏览器（按需懒加载）',
              "在事件函数或顶层函数里动态 `await import('chart.js/auto')`",
              'Rolldown 自动拆入 `vendor/`，未触发零下载',
            ],
            [
              '5. 持久化与宿主状态复用',
              '浏览器（组合式函数）',
              '抽成 `src/composables/useXxx.ts` 封装 `localStorage`、`matchMedia` 或 `window`',
              '拆至 `composables/*.js` 并自动按需共享轻信号内核',
            ],
            [
              '6. 首屏静态占位 + 客户端接管',
              '构建期占位 → 浏览器更新',
              "先写 `const theme = ref('light')`，再在顶层读浏览器环境并赋值 `theme.value = ...`",
              '首屏输出默认 HTML，加载后无缝更新 DOM',
            ],
          ],
        },
        tip: {
          title: '不要把浏览器全局直接赋给顶层普通 const 并放进模板',
          body: "写 `const theme = localStorage.getItem('theme')` 再在模板写 `{{ theme }}` 时，该变量会被降级到浏览器运行时，模板静态求值会报 `STATIC_EVAL_ERROR` 并提示改用 `const theme = ref('default')` + 顶层赋值或 `useXxx()` 组合式函数。",
        },
      },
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
          '如果请求会随用户输入或筛选条件频繁触发，建议使用 `@vue-static-template/use` 的 `useAsyncAction(async ({ signal }, ...args) => ...)`：它统一托管 `pending`、`error` 和 `data`（均为 `ShallowRef`），并在每次重新调用 `execute()`、执行 `reset()`、清理侦听器或销毁作用域时自动中止上一次的 `AbortSignal` 并丢弃过期结果。完整参数与选项见 API 参考 `@vue-static-template/use`（`/api/use.html`）。',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/components/LatestPosts.vue（基础状态机写法）',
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
          {
            lang: 'vue',
            title: 'src/components/SearchPosts.vue（使用 useAsyncAction 自动取消过期请求）',
            content: `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import { useAsyncAction } from '@vue-static-template/use'

interface PostItem {
  title: string
  url: string
}

const page = usePage()
const {
  data: items,
  error,
  pending,
  execute,
} = useAsyncAction(
  async ({ signal }, keyword: string) => {
    const res = await fetch(page.rootPrefix + 'search-index.json', { signal })
    if (!res.ok) throw new Error(String(res.status))
    const list = (await res.json()) as PostItem[]
    const q = keyword.trim().toLowerCase()
    return q
      ? list.filter((item) => item.title.toLowerCase().includes(q)).slice(0, 5)
      : list.slice(0, 5)
  },
  { initialData: [] as PostItem[] },
)

function handleSearch(event: Event) {
  const input = event.target as HTMLInputElement
  execute(input.value)
}

execute('')
</script>

<template>
  <input type="search" placeholder="筛选文章" @input="handleSearch($event)" />
  <p v-if="pending">加载中⋯⋯</p>
  <p v-else-if="error">加载失败，请稍后重试。</p>
  <ul v-else-if="items">
    <li v-for="item in items" :key="item.url">
      <a :href="item.url">{{ item.title }}</a>
    </li>
  </ul>
</template>`,
          },
        ],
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
