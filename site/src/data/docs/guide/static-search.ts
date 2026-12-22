import type { DocEntry } from '../../doc-types'

export const staticSearchDocs: DocEntry[] = [
  {
    slug: 'static-search',
    group: '实用 Recipes',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '静态搜索接入建议',
    summary:
      '根据站点规模选择两种零后端静态搜索方案：100 页以内用轻量静态 JSON 索引，100 页以上使用 Pagefind 构建后分片全文搜索和原生中文分词。',
    sections: [
      {
        id: 'choose-search-strategy',
        heading: '按站点规模选择搜索方案',
        paragraphs: [
          '静态站点搜索不需要在每页内联全文数据，也不必把搜索服务绑定进构建期插件。按页面数量和中文分词需求选择对应方案，首屏页面均可保持 **0 B 额外索引数据**。',
        ],
        table: {
          headers: ['对比维度', '方案一：轻量静态 JSON 索引', '方案二：Pagefind 构建后分片'],
          rows: [
            ['适用规模', '`< 100` 页博客、作品集或小型站点', '`100+` 页文档站、知识库或内容归档'],
            [
              '外部依赖',
              '零外部工具，仅用 `.ts` 端点或 `files`',
              '构建后执行 `npx pagefind --site dist`',
            ],
            ['中文分词', '子串和关键词匹配（够用且实现简单）', '内置中文分词、权重排序和片段高亮'],
            [
              '按需加载',
              '搜索框首次打开时 `fetch()` 单份 JSON',
              '按查询词动态加载分片索引，带宽开销极低',
            ],
            [
              '与构建插件耦合',
              '无额外插件，纯数据端点输出',
              '无构建期耦合，作为 `postbuild` 步骤运行',
            ],
          ],
        },
      },
      {
        id: 'lightweight-json-index',
        heading: '方案一：轻量静态 JSON 索引（< 100 页）',
        badge: '零外部工具',
        paragraphs: [
          '小型博客或文档站可以直接通过 `src/pages/search-index.json.ts` 文件端点（搭配 `@vue-static-template/markdown/content` 的 `getPages()`）或 `vueStatic({ files })` 在构建期产出精简 JSON 文件。',
          '客户端只在搜索弹窗首次打开时按需请求 `${page.rootPrefix}search-index.json`，避免把索引写进 HTML 或组件初始 props（内联超过 `16 KB` 会触发构建告警）。本站的命令搜索框即采用这一模式。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/search-index.json.ts：构建期产出静态 JSON 索引',
            content: `import { getPages } from '@vue-static-template/markdown/content'

interface PostFrontmatter {
  title?: string
  description?: string
  tags?: string[]
}

export default async function buildSearchIndex() {
  const pages = await getPages<PostFrontmatter>({ dir: 'posts' })
  const items = pages.map((entry) => ({
    title: entry.frontmatter.title ?? entry.route,
    description: entry.frontmatter.description ?? '',
    keywords: (entry.frontmatter.tags ?? []).join(' '),
    url: entry.route.endsWith('/') ? \`\${entry.route}index.html\` : \`\${entry.route}.html\`,
  }))

  return JSON.stringify(items)
}`,
          },
          {
            lang: 'ts',
            title: 'vite.config.ts：也可通过 files 虚拟文件映射输出',
            content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      files: async () => ({
        'search-index.json': JSON.stringify([
          { title: '快速上手', description: '5 分钟跑通站点', url: 'docs/quick-start.html' },
        ]),
      }),
    }),
  ],
})`,
          },
          {
            lang: 'vue',
            title: 'src/components/QuickSearch.vue：弹窗首次打开时按需 fetch()',
            content: `<script setup lang="ts">
import { computed, ref, usePage } from 'vite-plugin-vue-static'

interface SearchItem {
  title: string
  description: string
  keywords: string
  url: string
}

const page = usePage()
const rootPrefix = page.rootPrefix
const indexUrl = \`\${rootPrefix}search-index.json\`
const open = ref(false)
const query = ref('')
const loaded = ref(false)
const items = ref<SearchItem[]>([])

const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return items.value.slice(0, 8)
  return items.value.filter((item) =>
    \`\${item.title} \${item.description} \${item.keywords}\`.toLowerCase().includes(q),
  )
})

async function openSearch() {
  open.value = true
  if (loaded.value) return
  const res = await fetch(indexUrl)
  if (res.ok) {
    items.value = (await res.json()) as SearchItem[]
    loaded.value = true
  }
}

function closeSearch() {
  open.value = false
}

function selectResult(item: SearchItem) {
  const target = item.url.replace(/^\\//, '')
  window.location.href = \`\${rootPrefix}\${target}\`
}
</script>

<template>
  <button type="button" @click="openSearch">搜索</button>
  <div v-if="open" role="dialog" aria-label="站内搜索">
    <input v-model="query" type="search" placeholder="输入关键词⋯⋯" />
    <button type="button" @click="closeSearch">关闭</button>
    <ul>
      <li v-for="item in results" :key="item.url">
        <button type="button" @click="selectResult(item)">{{ item.title }}</button>
      </li>
    </ul>
  </div>
</template>`,
          },
        ],
      },
      {
        id: 'pagefind-sharded-search',
        heading: '方案二：Pagefind 构建后分片全文搜索（100+ 页）',
        badge: '原生中文分词',
        paragraphs: [
          '当站点超过 `100` 页或需要正文级全文检索时，推荐使用 **Pagefind**。它直接扫描构建输出的 `dist/` HTML，在本地生成按词切分的静态索引分片，无需在 `vite.config.ts` 中接入任何构建期插件。',
          '把 `npx pagefind --site dist` 配进 `package.json` 的 `build` 脚本（或 `postbuild` 钩子）即可；Pagefind 会自动识别中文字符并生成支持中文检索的索引分片。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '安装 Pagefind（或直接使用 npx）并加入构建脚本',
            content: `pnpm add -D pagefind
# 构建完成后生成 dist/pagefind/ 分片索引
npx pagefind --site dist`,
          },
          {
            lang: 'json',
            title: 'package.json：构建后自动生成索引',
            content: `{
  "scripts": {
    "build": "vite build && pagefind --site dist"
  }
}`,
          },
          {
            lang: 'vue',
            title: 'src/pages/layout.vue：用 data-pagefind-* 标注正文和忽略区域',
            content: `<template>
  <header data-pagefind-ignore>
    <!-- 顶栏导航、搜索按钮等不参与正文索引 -->
    <slot name="header" />
  </header>

  <main data-pagefind-body>
    <!-- 仅索引页面正文内容 -->
    <slot />
  </main>

  <footer data-pagefind-ignore>
    <p>站点页脚</p>
  </footer>
</template>`,
          },
          {
            lang: 'vue',
            title: 'src/components/PagefindSearch.vue：客户端按需动态导入 pagefind.js',
            content: `<script setup lang="ts">
import { ref, usePage } from 'vite-plugin-vue-static'

interface PagefindResultItem {
  url: string
  meta: { title?: string }
  excerpt: string
}

interface PagefindApi {
  init?: () => Promise<void>
  search: (query: string) => Promise<{
    results: Array<{ data: () => Promise<PagefindResultItem> }>
  }>
}

const page = usePage()
const rootPrefix = page.rootPrefix
const pagefindUrl = \`\${rootPrefix}pagefind/pagefind.js\`
const query = ref('')
const results = ref<PagefindResultItem[]>([])
let pagefindClient: PagefindApi | null = null

async function ensurePagefind(): Promise<PagefindApi> {
  if (pagefindClient) return pagefindClient
  const mod = (await import(/* @vite-ignore */ pagefindUrl)) as PagefindApi
  await mod.init?.()
  pagefindClient = mod
  return mod
}

async function runSearch() {
  const keyword = query.value.trim()
  if (!keyword) {
    results.value = []
    return
  }
  const client = await ensurePagefind()
  const response = await client.search(keyword)
  const top = response.results.slice(0, 8)
  results.value = await Promise.all(top.map((item) => item.data()))
}
</script>

<template>
  <input
    v-model="query"
    type="search"
    placeholder="搜索全文⋯⋯"
    @input="runSearch"
  />
  <ul>
    <li v-for="item in results" :key="item.url">
      <a :href="item.url">{{ item.meta.title ?? item.url }}</a>
      <p v-html="item.excerpt"></p>
    </li>
  </ul>
</template>`,
          },
        ],
        tip: {
          title: 'vite dev 预览和子路径部署注意事项',
          body: 'Pagefind 索引在 vite build 后生成，因此 vite dev 期间不存在 pagefind/pagefind.js；验证搜索功能时请先执行 pnpm build 再运行 pnpm preview。部署在子路径（如 /docs/）时，使用 page.rootPrefix 拼接 pagefind/pagefind.js 可自动适配相对路径与 Vite base。',
        },
      },
      {
        id: 'search-best-practices',
        heading: '接入时的实用细节',
        paragraphs: ['无论采用哪种方案，提前处理以下三点可以避免常见问题：'],
        bullets: [
          '**不要写死 `/search-index.json` 或 `/pagefind/pagefind.js`**：始终通过 `usePage()` 的 `page.rootPrefix` 拼接非页面静态资源地址，保证本地双击打开和子路径 `base` 部署都能正常请求。',
          '**标注 `/* @vite-ignore */`**：动态 `import(/* @vite-ignore */ pagefindUrl)` 可避免 Vite 构建期尝试解析尚未生成的 `pagefind/pagefind.js`。',
          '**控制索引体积和触发时机**：JSON 索引尽量只保留 `title`、`description`、`keywords` 和 `url`；正文全文搜索交给 Pagefind 分片。两者都在用户点击搜索时再加载，首屏页面保持 **0 B 搜索脚本负担**。',
        ],
      },
    ],
  },
]
