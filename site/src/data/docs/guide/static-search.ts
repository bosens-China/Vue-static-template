import type { DocEntry } from '../../doc-types'

export const staticSearchDocs: DocEntry[] = [
  {
    slug: 'static-search',
    group: '实用 Recipes',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '静态搜索接入建议',
    summary:
      '100 页以内用按需加载的静态 JSON 索引，100 页以上用 Pagefind 构建后分片全文搜索，首屏均保持 0 B 索引数据。',
    sections: [
      {
        id: 'choose-search-strategy',
        heading: '场景目标与选型',
        paragraphs: [
          '静态站搜索不需要把全文写进 HTML，也不必绑定构建期插件。按页面规模选择对应方案，只在用户首次打开搜索框时加载索引：',
        ],
        table: {
          headers: ['对比维度', '方案一：静态 JSON 索引', '方案二：Pagefind 分片索引'],
          rows: [
            ['适用规模', '`< 100` 页博客、作品集', '`100+` 页文档站、知识库'],
            ['依赖方式', '零外部依赖，仅用 `.ts` 端点', '构建后执行 `npx pagefind --site dist`'],
            ['中文分词', '子串与关键词匹配', '原生中文分词、权重排序与高亮片段'],
            ['加载时机', '首次点击搜索时 `fetch()` 单份 JSON', '按查询词动态加载分片索引'],
          ],
        },
      },
      {
        id: 'lightweight-json-index',
        heading: '方案一：静态 JSON 索引（< 100 页）',
        paragraphs: [
          '复用 `src/data/posts.ts` 输出精简的 `search-index.json`，避免与列表页过滤规则漂移；客户端在弹窗首次打开时再请求 `${page.rootPrefix}search-index.json`。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/search-index.json.ts',
            content: `import { posts } from '@/data/posts'

export default function buildSearchIndex() {
  const items = posts.map((entry) => ({
    title: entry.frontmatter.title ?? entry.route,
    description: entry.frontmatter.description ?? '',
    keywords: (entry.frontmatter.tags ?? []).join(' '),
    url: entry.route.endsWith('/') ? \`\${entry.route}index.html\` : \`\${entry.route}.html\`,
  }))

  return JSON.stringify(items)
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/QuickSearch.vue',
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
  window.location.href = \`\${rootPrefix}\${item.url.replace(/^\\//, '')}\`
}
</script>

<template>
  <button type="button" @click="openSearch">搜索</button>
  <div v-if="open" role="dialog" aria-label="站内搜索">
    <input v-model="query" type="search" placeholder="输入关键词" />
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
        heading: '方案二：Pagefind 分片全文搜索（100+ 页）',
        paragraphs: [
          '安装 `pagefind` 并在构建脚本末尾执行 `pagefind --site dist`，给正文 `<main>` 加上 `data-pagefind-body`（顶栏与页脚加 `data-pagefind-ignore`），客户端按需动态导入 `pagefind.js`。',
        ],
        codes: [
          {
            lang: 'json',
            title: 'package.json',
            content: `{
  "scripts": {
    "build": "vite build && pagefind --site dist"
  }
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/PagefindSearch.vue',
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
const pagefindUrl = \`\${page.rootPrefix}pagefind/pagefind.js\`
const query = ref('')
const results = ref<PagefindResultItem[]>([])
let client: PagefindApi | null = null

async function runSearch() {
  const keyword = query.value.trim()
  if (!keyword) {
    results.value = []
    return
  }
  if (!client) {
    client = (await import(/* @vite-ignore */ pagefindUrl)) as PagefindApi
    await client.init?.()
  }
  const response = await client.search(keyword)
  results.value = await Promise.all(response.results.slice(0, 8).map((r) => r.data()))
}
</script>

<template>
  <input v-model="query" type="search" placeholder="搜索全文" @input="runSearch" />
  <ul>
    <li v-for="item in results" :key="item.url">
      <a :href="item.url">{{ item.meta.title ?? item.url }}</a>
      <p v-html="item.excerpt"></p>
    </li>
  </ul>
</template>`,
          },
        ],
      },
      {
        id: 'search-best-practices',
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**不要写死根路径**：始终通过 `usePage().rootPrefix` 拼接索引地址，兼容子路径 `base` 部署。',
          '**保留 `/* @vite-ignore */`**：动态 `import(/* @vite-ignore */ pagefindUrl)` 防止 Vite 构建期解析尚不存在的 `pagefind.js`。',
          '**验证 Pagefind 请走构建产物**：`vite dev` 下不存在 `dist/pagefind/`，本地调试先执行 `pnpm build && pnpm preview`。',
        ],
      },
    ],
  },
]
