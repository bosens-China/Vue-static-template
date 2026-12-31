import type { DocEntry } from '../../doc-types.js'

export const navRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-nav',
    group: '实用 Recipes',
    title: '布局导航与当前页高亮',
    navTitle: '导航与高亮',
    summary:
      '用 usePage() 读取当前路径，用 href() 生成类型安全的站内链接，在构建期算出导航高亮，全程 0 B JS。',
    sections: [
      {
        id: 'recipe-overview',
        heading: '场景目标',
        paragraphs: [
          '页面路径在构建期已知，无需浏览器脚本比对 `location`。在 `layout.vue` 中组合 `usePage()` 与 `href()` 即可输出带当前态的静态导航（完整签名见 [路由与端点 API](../api/routing-and-endpoints.html)）。',
        ],
        table: {
          headers: ['需求', '推荐 API', '说明'],
          rows: [
            ['判断当前页', '`usePage().pathname`', '构建期折叠为字符串字面量，0 B JS'],
            [
              '生成站内链接',
              '`href(route, params?)`',
              '自动适配 `rootPrefix`、`cleanUrls` 与 Vite `base`',
            ],
            ['读取页面元信息', '`usePage().meta` / `.frontmatter`', '同样在构建期展开'],
          ],
        },
      },
      {
        id: 'recipe-layout-nav',
        heading: '顶栏与动态侧边栏示例',
        paragraphs: [
          '顶栏直接用 `page.pathname` 判断高亮，带 `[slug]` 参数的文档侧边栏则可配合 `page.params.slug` 和 `href()` 生成链接。',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/pages/layout.vue',
            content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()

const links = [
  { label: '首页', to: href('/'), active: page.pathname === '/' },
  { label: '博客', to: href('/blog/'), active: page.pathname.startsWith('/blog/') },
  { label: '关于', to: href('/about'), active: page.pathname === '/about' },
]
</script>

<template>
  <header>
    <nav aria-label="主导航">
      <a v-for="link in links" :key="link.to" :href="link.to" :class="{ active: link.active }">
        {{ link.label }}
      </a>
    </nav>
  </header>
  <slot />
</template>

<style scoped>
a.active {
  font-weight: 600;
}
</style>`,
          },
          {
            lang: 'vue',
            title: 'src/pages/docs/layout.vue',
            content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import { docArticles } from '@/data/docs'

const page = usePage()

const items = docArticles.map((article) => ({
  label: article.title,
  to: href('/docs/[slug]', { slug: article.slug }),
  active: page.params.slug === article.slug,
}))
</script>

<template>
  <aside>
    <a v-for="item in items" :key="item.to" :href="item.to" :class="{ active: item.active }">
      {{ item.label }}
    </a>
  </aside>
  <main><slot /></main>
</template>`,
          },
        ],
      },
      {
        id: 'recipe-nav-pitfalls',
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**不要在布局里读 `window.location`**：构建期即可确定路径，读取浏览器全局反而会多出无谓脚本。',
          '**`startsWith` 带上结尾斜杠**：使用 `/blog/` 可避免误命中 `/blog-archive`。',
          '**不要手拼 `.html` 路径**：统一交给 `href()`，由 `.vue-static/routes.d.ts` 保证拼写正确并兼容 `cleanUrls` 与子目录 `base`。',
        ],
      },
    ],
  },
]

export const blogRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-blog',
    group: '实用 Recipes',
    title: '博客目录、上下篇与分页',
    navTitle: '博客目录与分页',
    summary:
      '用一份 src/data/posts.ts 排序文章，搭配 usePage().headings 与 [page] 批量路由实现 0 B JS 博客导航。',
    sections: [
      {
        id: 'recipe-blog-overview',
        heading: '场景目标',
        paragraphs: [
          '集中在一个数据模块里查询并排序文章，同时驱动文章目录、上一篇/下一篇和分页列表，避免多处重复调用 `getPages()`（完整 API 见 [Markdown 扩展](../api/markdown.html)）。',
        ],
        table: {
          headers: ['需求', '推荐 API', '说明'],
          rows: [
            ['文章目录', '`usePage().headings`', '当前 `.md` 页构建期提取 `depth`、`text`、`id`'],
            ['上一篇/下一篇', '`getPages()` + 下标', '在 `posts` 排序列表中取前后项'],
            ['分页列表', '`[page].vue` + `.paths.ts`', '按 `PAGE_SIZE` 切片静态输出'],
          ],
        },
      },
      {
        id: 'recipe-posts-data',
        heading: '1. 统一文章数据模块',
        paragraphs: [
          '在 `src/data/posts.ts` 集中导出排序后的文章列表与路由类型，如需校验坏数据见 [Frontmatter 校验](./recipe-frontmatter.html)。',
        ],
        code: {
          lang: 'ts',
          title: 'src/data/posts.ts',
          content: `import { getPages } from '@vue-static-template/markdown/content'

export interface PostFrontmatter {
  title: string
  date: string
  description?: string
  tags?: string[]
}

const pages = await getPages<PostFrontmatter>('./blog/**/*.md')

export const posts = pages
  .filter((entry) => entry.slug !== 'index')
  .sort((a, b) => b.frontmatter.date.localeCompare(a.frontmatter.date))

export const PAGE_SIZE = 10
export type PostRoute = (typeof posts)[number]['route']`,
        },
      },
      {
        id: 'recipe-toc-and-pager',
        heading: '2. 布局渲染目录与上下篇',
        paragraphs: [
          '`headings` 与 `posts` 均可在构建期展开成纯 HTML，整个博客阅读框架保持 **0 B JS**。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/blog/layout.vue',
          content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import { posts } from '@/data/posts'

const page = usePage()
const toc = page.headings.filter((h) => h.depth >= 2 && h.depth <= 3)
const index = posts.findIndex((post) => post.route === page.pathname)
const newer = index > 0 ? posts[index - 1] : undefined
const older = index >= 0 ? posts[index + 1] : undefined
</script>

<template>
  <article><slot /></article>
  <nav v-if="toc.length > 0" aria-label="本文目录">
    <a v-for="h in toc" :key="h.id" :href="'#' + h.id">{{ h.text }}</a>
  </nav>
  <nav aria-label="文章导航">
    <a v-if="newer" :href="href(newer.route)" rel="prev">← {{ newer.frontmatter.title }}</a>
    <a v-if="older" :href="href(older.route)" rel="next">{{ older.frontmatter.title }} →</a>
  </nav>
</template>`,
        },
      },
      {
        id: 'recipe-pagination',
        heading: '3. 分页批量路由',
        paragraphs: [
          '把 `posts` 按 `PAGE_SIZE` 切片作为 `.paths.ts` 的静态 `props`；对应模板 `[page].vue` 只接收当前页精简字段即可。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/blog/page/[page].paths.ts',
            content: `import { definePaths } from 'vite-plugin-vue-static'
import { PAGE_SIZE, posts, type PostRoute } from '@/data/posts'

interface Props {
  items: Array<{ route: PostRoute; title: string; date: string }>
  current: number
  total: number
}

export default definePaths<Props, { page: string }>(() => {
  const total = Math.max(1, Math.ceil(posts.length / PAGE_SIZE))
  return Array.from({ length: total }, (_, i) => ({
    params: { page: String(i + 1) },
    props: {
      items: posts.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE).map((p) => ({
        route: p.route,
        title: p.frontmatter.title,
        date: p.frontmatter.date,
      })),
      current: i + 1,
      total,
    },
    meta: { title: '文章列表，第 ' + (i + 1) + ' 页' },
  }))
})`,
          },
          {
            lang: 'vue',
            title: 'src/pages/blog/page/[page].vue',
            content: `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
import type { PostRoute } from '@/data/posts'

const { items, current, total } = defineProps<{
  items: Array<{ route: PostRoute; title: string; date: string }>
  current: number
  total: number
}>()

const prevHref = current > 1 ? href('/blog/page/[page]', { page: String(current - 1) }) : ''
const nextHref = current < total ? href('/blog/page/[page]', { page: String(current + 1) }) : ''
</script>

<template>
  <ul>
    <li v-for="item in items" :key="item.route">
      <a :href="href(item.route)">{{ item.title }}</a>
      <time>{{ item.date }}</time>
    </li>
  </ul>
  <nav aria-label="分页">
    <a v-if="prevHref" :href="prevHref" rel="prev">上一页</a>
    <span>{{ current }} / {{ total }}</span>
    <a v-if="nextHref" :href="nextHref" rel="next">下一页</a>
  </nav>
</template>`,
          },
        ],
      },
      {
        id: 'recipe-blog-pitfalls',
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**只传列表页必需字段**：分页 `props` 仅保留 `route`、`title`、`date`，不要塞入整篇正文或完整 frontmatter，以免超过 16 KB 内联告警。',
          '**路径对不上时先核对 `page.pathname`**：自定义目录结构后，临时打印 `{{ page.pathname }}` 与 `posts` 中的 `route` 比对。',
          '**单一数据源**：分类、RSS 与搜索端点也应直接复用 `src/data/posts.ts`，避免过滤规则漂移。',
        ],
      },
    ],
  },
]
