import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const blogRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-blog',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '博客目录、上一篇/下一篇与分页',
    summary:
      '用 usePage().headings 在布局里渲染文章目录，用 getPages() 在数据模块中排序文章，一份数据同时驱动上下篇导航和 [page] 分页。',
    sections: [
      {
        id: 'recipe-blog-overview',
        heading: '一份文章数据驱动所有页面',
        paragraphs: [
          '博客类需求的共同点是：先在构建期把文章元信息查出来排好序，再让各处按需取用。推荐只维护一个 `src/data/posts.ts`，目录、上下篇、列表页和分页都从它出发，不要在多个组件里各自调用 `getPages()`。',
        ],
        table: {
          headers: ['需求', '推荐 API', '数据来源'],
          rows: [
            [
              '文章目录（TOC）',
              '`usePage().headings`',
              '当前 `.md` 页，构建期提取 `depth`、`text` 和 `id`',
            ],
            ['上一篇/下一篇', '`getPages()` 加数组下标', '`src/data/posts.ts` 排序后的列表'],
            ['列表页与分页', '`[page].vue` 加 `.paths.ts`', '同一份 `posts` 切片'],
          ],
        },
      },
      {
        id: 'recipe-posts-data',
        heading: '1. 文章数据模块',
        paragraphs: [],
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
        tip: {
          title: '想要在这里就拦住坏数据？',
          body: '在 `markdown({ validateFrontmatter })` 里统一校验后，`getPages()` 与页面渲染拿到的是同一份数据，类型可直接用 Zod 或 Valibot 推导（详见 [Frontmatter 校验](./recipe-frontmatter.html)）。',
          variant: 'default',
        },
      },
      {
        id: 'recipe-toc',
        heading: '2. 文章目录：usePage().headings',
        badge: '0 B JS',
        paragraphs: [
          '`headings` 是 `{ depth, text, id }` 的只读数组，没有标题的页面为 `[]`。在 `src/pages/blog/layout.vue` 里过滤出你要展示的层级即可，整段目录在构建期展开为普通 `<a href="#id">`，页面不增加任何 JS。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/blog/layout.vue（目录部分）',
          content: `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'

const page = usePage()
const toc = page.headings.filter((heading) => heading.depth >= 2 && heading.depth <= 3)
</script>

<template>
  <article>
    <slot />
  </article>
  <nav v-if="toc.length > 0" aria-label="本文目录">
    <a
      v-for="heading in toc"
      :key="heading.id"
      :href="'#' + heading.id"
      :data-depth="heading.depth"
    >
      {{ heading.text }}
    </a>
  </nav>
</template>`,
        },
      },
      {
        id: 'recipe-prev-next',
        heading: '3. 上一篇/下一篇',
        paragraphs: [
          '在同一个布局里用当前路径在 `posts` 中找下标，前后各取一项。`entry.route` 已带 `HrefStaticRoutePattern` 类型，可以直接交给 `href()`。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/blog/layout.vue（上下篇部分）',
          content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import { posts } from '@/data/posts'

const page = usePage()
const index = posts.findIndex((post) => post.route === page.pathname)
const newer = index > 0 ? posts[index - 1] : undefined
const older = index >= 0 ? posts[index + 1] : undefined
</script>

<template>
  <nav aria-label="文章导航">
    <a v-if="newer" :href="href(newer.route)" rel="prev">← {{ newer.frontmatter.title }}</a>
    <a v-if="older" :href="href(older.route)" rel="next">{{ older.frontmatter.title }} →</a>
  </nav>
</template>`,
        },
        tip: {
          title: '路径对不上时先打印',
          body: '.md 页面的 page.pathname 与 getPages() 返回的 route 使用同一套路由形态。若你自定义了目录结构后找不到下标，先在布局里临时输出 {{ page.pathname }} 对照 posts 中的 route。',
        },
      },
      {
        id: 'recipe-pagination',
        heading: '4. 分页：[page].vue 加 .paths.ts',
        paragraphs: [
          '分页就是批量路由：把 `posts` 按 `PAGE_SIZE` 切片，每一页作为一条 `{ params, props }`。列表组件只接收当前页的文章，页数和相邻页链接都是静态 props。',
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
  return Array.from({ length: total }, (_, i) => {
    const slice = posts.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE)
    return {
      params: { page: String(i + 1) },
      props: {
        items: slice.map((post) => ({
          route: post.route,
          title: post.frontmatter.title,
          date: post.frontmatter.date,
        })),
        current: i + 1,
        total,
      },
      meta: { title: '文章列表，第 ' + (i + 1) + ' 页' },
    }
  })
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
        tip: {
          title: '给 props 瘦身',
          body: '组件初始 props 超过 16 KB 会触发构建告警。分页 props 只放列表页需要的 route、title 和 date，不要把整份 frontmatter 或 excerpt 带进去。',
        },
      },
    ],
  },
]
