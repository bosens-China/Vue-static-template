import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const navRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-nav',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '布局导航与当前页高亮',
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
