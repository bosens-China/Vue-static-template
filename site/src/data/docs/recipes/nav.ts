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
      '用 usePage() 读取当前路径，用 href() 生成类型安全的站内链接，在 layout.vue 中构建期算出高亮状态，导航栏保持 0 B JS。',
    sections: [
      {
        id: 'recipe-overview',
        heading: '推荐写法一览',
        paragraphs: [
          '导航高亮是纯构建期问题：页面路径在编译时已知，不需要浏览器脚本去比对 `location`。只用 `usePage()` 加 `href()` 两个 API 就够了，其余写法（手拼 `/docs/xxx.html`、读取 `window.location`、`onMounted` 里加 class）都不需要。',
        ],
        table: {
          headers: ['要解决的问题', '推荐 API', '为什么'],
          rows: [
            ['当前页是哪一页', '`usePage().pathname`', '构建期展开为字符串字面量，0 B JS'],
            [
              '生成站内链接',
              '`href(route, params?)`',
              '自动适配 `rootPrefix`、`cleanUrls` 和 Vite `base`，并由 `routes.d.ts` 检查拼写',
            ],
            ['拿到页面标题或 frontmatter', '`usePage().meta` / `.frontmatter`', '同样在构建期折叠'],
          ],
        },
      },
      {
        id: 'recipe-layout-nav',
        heading: '在 layout.vue 中写顶栏导航',
        badge: '0 B JS',
        paragraphs: [
          '把导航项声明为一个顶层常量数组，`active` 直接由 `page.pathname` 算出，模板里用 `v-for` 渲染。数据全部可静态求值，所以整个顶栏会被展开成普通 HTML。',
        ],
        code: {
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
      <a
        v-for="link in links"
        :key="link.to"
        :href="link.to"
        :class="{ active: link.active }"
      >
        {{ link.label }}
      </a>
    </nav>
  </header>
  <slot />
</template>

<style scoped>
a.active {
  font-weight: 600;
  text-decoration: underline;
}
</style>`,
        },
      },
      {
        id: 'recipe-nested-nav',
        heading: '带动态参数的侧边栏',
        paragraphs: [
          '文档站这类带 `[slug]` 的批量路由，用 `href()` 的第二个参数传入动态段即可。高亮判断同样用 `page.pathname` 拼出目标路径，或直接读取 `page.params.slug`。',
        ],
        code: {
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
        tip: {
          title: '为什么不手拼路径',
          body: '手写 "/docs/" 加 slug 加 ".html" 会在 cleanUrls、子目录 base 或嵌套深度变化时失效，拼错也没有提示。href() 的路由名和参数类型来自 .vue-static/routes.d.ts，运行 vue-static check 或 vite dev 后就能得到编辑器补全与类型检查。',
        },
      },
      {
        id: 'recipe-nav-pitfalls',
        heading: '常见坑',
        paragraphs: [],
        bullets: [
          '**不要在布局里读 `window.location`**：布局在构建期展开，浏览器端并不存在对应的运行时代码；用它判断会让页面平白多出 JS。',
          '**`startsWith` 要带结尾斜杠**：`/blog/` 能避免误命中 `/blog-archive`。',
          '**自动注入的 `currentPath` 仍然可用**：旧布局里 `defineProps<{ currentPath?: string }>()` 不必改，新代码统一用 `usePage()` 即可。',
        ],
      },
    ],
  },
]
