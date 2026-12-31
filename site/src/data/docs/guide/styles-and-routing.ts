import type { DocEntry } from '../../doc-types'

export const stylesAndRoutingDocs: DocEntry[] = [
  {
    slug: 'css-and-unocss',
    group: '开发指南',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    title: 'CSS、UnoCSS 和样式导入',
    summary:
      '掌握样式层叠顺序、scoped CSS、共享 CSS 副作用导入、相对 url() 资源重写、UnoCSS 自动扫描与 Lightning CSS 生产压缩。',
    sections: [
      {
        id: 'global-css-and-cascade',
        heading: '全局 CSS 与层叠顺序',
        paragraphs: [
          '样式管线直接交给 Vite 8 原生处理。在 `index.html` 中通过 `<link rel="stylesheet">` 引入的全局样式会自动按页面深度重写相对路径。',
          '构建时全部 CSS 按固定 5 层顺序输出，确保全局基础与页面覆写互不打架：',
        ],
        table: {
          headers: ['层级', '来源', '说明'],
          rows: [
            ['1', '`index.html` 全局 CSS', '公共变量、字体声明与样式重置'],
            ['2', 'UnoCSS 原子样式', '启用 `unocss/vite` 后自动扫描并入'],
            ['3', '`transitions` 过渡样式', '多页站自动生成 `120 ms` `@view-transition`'],
            ['4', '布局共享与组件 CSS', '从外层到内层 `layout.vue` 收集的共享样式'],
            ['5', '当前页样式', '当前页共享 CSS、子组件 CSS 与页面自身样式'],
          ],
        },
        tip: {
          title: '全站共享 CSS 建议在根 layout.vue 导入',
          body: '将全站样式或组件库 Token 放在根 layout.vue 的 <script setup> 中做副作用导入，会稳定进入共同头部前缀 assets/css/common-[hash].css 跨页复用。',
        },
      },
      {
        id: 'shared-css-vs-style-import',
        heading: '共享 CSS 导入与 scoped @import',
        paragraphs: [
          '只支持现代原生 `<style>` 与 `<style scoped>`，不支持 SCSS、Less 等预处理器。引入外部 CSS 文件时，按复用范围选择对应写法：',
        ],
        table: {
          headers: ['写法', '作用域与行为', '产物特征'],
          rows: [
            [
              "`import '@/styles/prose.css'`",
              '写在 `<script setup>` 中，支持别名与 npm 包',
              '按路径跨页去重，保持 0 B JS',
            ],
            [
              "`@import './local.css'`",
              '写在 `<style>` 或 `<style scoped>` 中',
              '遵循标准 CSS 与 Vite 语义原地展开，参与局部隔离',
            ],
          ],
        },
        code: {
          lang: 'vue',
          title: 'src/pages/layout.vue',
          content: `<script setup lang="ts">
import '@/styles/tokens.css'
</script>

<template>
  <main class="page-shell">
    <slot />
  </main>
</template>

<style scoped>
.page-shell {
  background: url('../assets/bg-grid.svg') repeat;
}
</style>`,
        },
        bullets: [
          'CSS 中的相对 `url(...)`（图片、字体等）会在构建期自动按内容哈希去重，并重写为相对于当前 CSS 输出文件的路径。',
          '`<style>` 内禁止使用 Vue 运行时 `v-bind()`；动态样式请改用 `:style="{ \'--accent\': accent }"` 搭配 `var(--accent)`。',
        ],
      },
      {
        id: 'unocss-scanning',
        heading: 'UnoCSS 自动扫描',
        paragraphs: [
          '启用 `unocss/vite` 后，插件会在构建期自动扫描全部用到的 `.vue`、`.ts`、`.js` 与 `.html`（含 `node_modules` 中的 `.vue` 源码包，自动跳过图片和字体），同时扫描展开后的静态 HTML 与生成的业务 JS。',
          '生成的原子样式直接按层序并入站点 CSS，不会产生额外请求；扫描前会自动跳过 `<pre>` 代码块正文，避免文档示例里的类名被误提取。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [UnoCSS(), vueStatic()],
})`,
        },
      },
      {
        id: 'postcss-and-lightningcss',
        heading: '合并策略与 Lightning CSS 压缩',
        paragraphs: [
          '生产构建复用 Vite 原生 `build.cssCodeSplit` 控制拆分粒度，并在合并前通过 `preprocessCSS` 执行 PostCSS 与路径重写。全部 CSS 默认经 Lightning CSS 压缩（`build.cssMinify: true`）。',
        ],
        bullets: [
          '**默认拆分（`build.cssCodeSplit: true`）**：单页合并为 1 份 `assets/css/pages/<page>.css`；多页按布局前缀提取公共底座 `common-[hash].css`（次级布局组为 `common-2-[hash].css`），各页剩余样式合并为 `pages/<page>.css`，每页严格 1～2 个 `<link>`。',
          '**全站合并（`build.cssCodeSplit: false`）**：全站合并为唯一 1 份 `assets/css/style-[hash].css`；若 `index.html` 含手写全局 CSS，则隔离为 `assets/css/global-[hash].css`。',
          '**开发与调试**：设为 `build: { cssMinify: false }` 可展开 CSS 并保留来源注释；`vite dev` 支持纯 CSS 原地热更新，不触发整页重载。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // cssCodeSplit: false,
    cssMinify: false,
  },
  plugins: [vueStatic()],
})`,
        },
      },
    ],
  },
  {
    slug: 'layouts-and-routing',
    group: '开发指南',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    title: '多页路由、嵌套布局和 i18n',
    summary:
      '基于 src/pages/ 目录自动生成静态页面，支持路由分组 (group)/、多层 layout.vue、批量 .paths.ts、href() 与内置 i18n 多语言路由。',
    sections: [
      {
        id: 'file-based-routing',
        heading: '文件路由与 (group)/ 分组',
        paragraphs: [
          '放进 `src/pages/` 的 `.vue` 文件会自动映射为静态 HTML 路由，无需 `App.vue` 或路由表。首页固定为 `index.vue`，错误页固定为 `404.vue`。',
          '圆括号目录（如 `(marketing)/` 或 `(portal)/`）不会出现在最终 URL 中，但它里面的 `layout.vue` 仍只作用于该组页面，适合给同一站点的不同区域挂载完全独立的布局外壳。',
        ],
        code: {
          lang: 'text',
          title: 'src/pages/ 目录结构示例',
          content: `src/pages/
├── (portal)/
│   ├── layout.vue            # 仅包裹门户首页与 404
│   ├── index.vue             # -> /index.html
│   └── 404.vue               # -> /404.html
├── (framework)/
│   ├── layout.vue            # 框架子站独立外壳
│   └── docs/
│       ├── layout.vue        # 嵌套文档侧边栏
│       ├── [slug].vue        # -> /docs/<slug>.html
│       └── [slug].paths.ts   # 构建期批量数据
└── rss.xml.ts                # -> /rss.xml`,
        },
        table: {
          headers: ['源文件', '默认输出', 'cleanUrls 输出'],
          rows: [
            ['`index.vue`', '`index.html`', '`index.html`'],
            ['`(marketing)/about.vue`', '`about.html`', '`about/index.html`'],
            ['`docs/[slug].vue` + `.paths.ts`', '`docs/<slug>.html`', '`docs/<slug>/index.html`'],
          ],
        },
      },
      {
        id: 'nested-layouts',
        heading: '多层嵌套 layout.vue',
        paragraphs: [
          '任意目录下的 `layout.vue` 会从外到内自动包裹子页面，每层通过 `<slot />` 承接下层内容。',
          '布局内推荐直接调用 [usePage()](../api/page-macros.html#use-page) 读取当前路径和语言，用 [href()](../api/page-macros.html#href) 生成类型安全的站内链接，无需手写 `rootPrefix` 或 `.html` 后缀。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/docs/layout.vue',
          content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()
const isIntro = page.params.slug === 'introduction'
const introHref = href('/docs/[slug]', { slug: 'introduction' })
</script>

<template>
  <div class="docs-shell">
    <nav class="docs-sider">
      <a :href="introHref" :aria-current="isIntro ? 'page' : undefined">介绍</a>
    </nav>
    <main class="docs-body">
      <slot />
    </main>
  </div>
</template>`,
        },
      },
      {
        id: 'batch-paths',
        heading: '批量路由（[param].vue 和 .paths.ts）',
        paragraphs: [
          '文章、文档和详情页共用同一套模板时，创建 `[slug].vue` 并搭配同级 `[slug].paths.ts`（或 `.paths.js`、`.paths.json`），使用 [definePaths()](../api/routing-and-endpoints.html#define-paths) 返回页面列表。',
          '`.paths.ts` 仅在 Node.js 构建与开发期执行，不会进入浏览器产物。批量生成的页面自动共享 `assets/css/pages/<batchSlug>.css`；若交互入口一致，JS 也会自动去重。',
        ],
        code: {
          lang: 'ts',
          title: 'src/pages/docs/[slug].paths.ts',
          content: `import { definePaths } from 'vite-plugin-vue-static'

export default definePaths(async ({ locale }) => {
  const isEn = locale === 'en'
  return [
    {
      params: { slug: 'introduction' },
      props: { title: isEn ? 'Introduction' : '介绍' },
      meta: { title: isEn ? 'Introduction' : '介绍' },
    },
  ]
})`,
        },
      },
      {
        id: 'use-page-href-and-i18n',
        heading: '内置 i18n 多语言路由',
        paragraphs: [
          '在插件配置中传入 `i18n` 即可为 `src/pages/` 自动生成多语言路由（默认语言无前缀，其余语言输出至 `/<locale>/`），并自动注入 `<html lang>`、`hreflang` 与 `page.alternates`。',
          "单页可通过 `definePageMeta({ locales: ['zh'] })` 或 `locales: false` 控制仅生成指定语言；`href()` 会自动保留当前语言前缀，遇到未翻译页面时安全回退至可用语言。",
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      site: 'https://example.com',
      i18n: {
        defaultLocale: 'zh',
        locales: ['zh', 'en'],
        htmlLangs: { zh: 'zh-CN', en: 'en-US' },
      },
    }),
  ],
})`,
        },
        bullets: [
          '不要直接解构 `usePage()`；若事件回调只需要根路径前缀，请先提取 `const rootPrefix = page.rootPrefix`，避免序列化整个上下文对象。',
          '如需直接用 `.md` 作为页面源文件，可安装 [@vue-static-template/markdown](../api/markdown.html) 并配置 `extensions: [markdown()]`。',
        ],
      },
      {
        id: 'clean-urls-and-static-files',
        heading: 'cleanUrls 与非 HTML 文件输出',
        paragraphs: [
          '托管平台偏好无 `.html` 后缀链接时开启 `cleanUrls: true`（输出 `<route>/index.html`）。生成 `robots.txt`、`rss.xml`、`llms.txt` 等非 HTML 文件有三种标准入口：',
        ],
        table: {
          headers: ['方式', '适用场景', '示例'],
          rows: [
            ['`public/` 目录', '无需加工的固定静态文件', '`public/favicon.svg` 原样复制'],
            ['`.ts` 文件端点', '单个动态生成的文件', '`src/pages/rss.xml.ts` 默认导出字符串'],
            [
              '`vueStatic({ files })`',
              '一次批量产出多个虚拟文件',
              '`llms.txt`、`assets/search-index.json`',
            ],
          ],
        },
      },
    ],
  },
]
