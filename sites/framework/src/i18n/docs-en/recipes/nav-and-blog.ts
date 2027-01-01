import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const navRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-nav',
    ...enDocMeta['recipe-nav']!,
    sections: [
      {
        id: 'recipe-overview',
        heading: 'Goal',
        paragraphs: [
          'Page routes are known at build time, so no browser script needs to inspect `location`. Combine `usePage()` and `href()` in `layout.vue` to emit active navigation states with 0 B JS (see [Routing & Endpoints API](../api/routing-and-endpoints.html)).',
        ],
        table: {
          headers: ['Need', 'Recommended API', 'Notes'],
          rows: [
            [
              'Detect active page',
              '`usePage().pathname`',
              'Folded into a string literal at build time (0 B JS)',
            ],
            [
              'Generate internal links',
              '`href(route, params?)`',
              'Adapts to `rootPrefix`, `cleanUrls`, and Vite `base` automatically',
            ],
            ['Read page metadata', '`usePage().meta` / `.frontmatter`', 'Expanded at build time'],
          ],
        },
      },
      {
        id: 'recipe-layout-nav',
        heading: 'Header Nav & Dynamic Sidebar Examples',
        paragraphs: [
          'Compare `page.pathname` for top navigation items, and use `page.params.slug` with `href()` for parameterized `[slug]` sidebars.',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/pages/layout.vue',
            content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()

const links = [
  { label: 'Home', to: href('/'), active: page.pathname === '/' },
  { label: 'Blog', to: href('/blog/'), active: page.pathname.startsWith('/blog/') },
  { label: 'About', to: href('/about'), active: page.pathname === '/about' },
]
</script>

<template>
  <header>
    <nav aria-label="Main navigation">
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
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Do not read `window.location` in layouts**: Paths are known at build time; reading browser globals forces unnecessary client JS.',
          '**Include trailing slashes in `startsWith`**: Match `/blog/` instead of `/blog` so `/blog-archive` is not highlighted by mistake.',
          '**Never hand-concatenate `.html` paths**: Always call `href()` so `.vue-static/routes.d.ts` checks routes and handles `cleanUrls` and subpath `base`.',
        ],
      },
    ],
  },
]

export const blogRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-blog',
    ...enDocMeta['recipe-blog']!,
    sections: [
      {
        id: 'recipe-blog-overview',
        heading: 'Goal',
        paragraphs: [
          'Query and sort posts once in a single data module, then reuse it for article TOCs, previous/next links, and paginated archives without duplicating `getPages()` calls (see [Markdown Extension](../api/markdown.html)).',
        ],
        table: {
          headers: ['Need', 'Recommended API', 'Notes'],
          rows: [
            [
              'Article TOC',
              '`usePage().headings`',
              'Build-time `depth`, `text`, and `id` from current `.md`',
            ],
            [
              'Prev / Next links',
              '`getPages()` + index',
              'Look up adjacent entries in sorted `posts`',
            ],
            [
              'Paginated lists',
              '`[page].vue` + `.paths.ts`',
              'Slice `posts` by `PAGE_SIZE` into static pages',
            ],
          ],
        },
      },
      {
        id: 'recipe-posts-data',
        heading: '1. Centralize Post Queries',
        paragraphs: [
          'Export the sorted post list and route type from `src/data/posts.ts`. To validate frontmatter at parse time, see [Frontmatter Validation](./recipe-frontmatter.html).',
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
        heading: '2. Render TOC & Prev/Next in layout.vue',
        paragraphs: [
          'Both `headings` and `posts` expand at build time, keeping the entire blog reading shell at **0 B JS**.',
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
  <nav v-if="toc.length > 0" aria-label="Table of contents">
    <a v-for="h in toc" :key="h.id" :href="'#' + h.id">{{ h.text }}</a>
  </nav>
  <nav aria-label="Post navigation">
    <a v-if="newer" :href="href(newer.route)" rel="prev">← {{ newer.frontmatter.title }}</a>
    <a v-if="older" :href="href(older.route)" rel="next">{{ older.frontmatter.title }} →</a>
  </nav>
</template>`,
        },
      },
      {
        id: 'recipe-pagination',
        heading: '3. Paginated Batch Routes',
        paragraphs: [
          'Slice `posts` by `PAGE_SIZE` inside `.paths.ts` and pass only the minimal summary fields needed by `[page].vue`.',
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
    meta: { title: 'Posts, Page ' + (i + 1) },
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
  <nav aria-label="Pagination">
    <a v-if="prevHref" :href="prevHref" rel="prev">Previous</a>
    <span>{{ current }} / {{ total }}</span>
    <a v-if="nextHref" :href="nextHref" rel="next">Next</a>
  </nav>
</template>`,
          },
        ],
      },
      {
        id: 'recipe-blog-pitfalls',
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Pass only list fields**: Keep pagination `props` to `route`, `title`, and `date`—never pass full article bodies or complete frontmatter objects, which can trigger the 16 KB inline warning.',
          '**Check `page.pathname` on mismatch**: With custom directories, print `{{ page.pathname }}` temporarily and compare it with `route` values in `posts`.',
          '**Single source of truth**: Reuse `src/data/posts.ts` in category, RSS, and search endpoints so filtering never drifts.',
        ],
      },
    ],
  },
]
