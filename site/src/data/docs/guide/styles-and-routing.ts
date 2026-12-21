import type { DocEntry } from '../../doc-types'

export const stylesAndRoutingDocs: DocEntry[] = [
  {
    slug: 'css-and-unocss',
    group: 'SFC 语法和组件',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    title: 'CSS、UnoCSS 和样式导入',
    summary:
      '掌握全局 CSS、层叠顺序、生产 CSS 合并策略（build.cssCodeSplit）、共享 CSS 副作用导入、CSS 相对 url() 重写、UnoCSS 扫描，以及 Lightning CSS 默认压缩。',
    sections: [
      {
        id: 'global-css-and-cascade',
        heading: '全局 CSS 和样式层叠顺序',
        paragraphs: [
          '插件将整套样式管线交给 Vite 8 原生生态处理。在 `index.html` 中通过 `<link rel="stylesheet">` 引入的全局样式会自动修正子页面路径，构建时全部 CSS 严格按固定 5 层顺序层叠：`index.html` 全局 CSS → UnoCSS → `transitions` → 外层到内层布局的共享与组件 CSS → 当前页共享 CSS、组件 CSS 与页面自身 CSS。',
        ],
        diagram: 'css-cascade',
        tip: {
          title: '全站共享 CSS 推荐放在根 layout.vue 导入',
          body: '将全站共享样式或组件库公共 Token 放在根 layout.vue 的 <script setup> 中做副作用导入，可确保它们稳定落在全站共同头部前缀里，自动进入 assets/css/common-[hash].css 跨页复用。',
        },
      },
      {
        id: 'shared-css-vs-style-import',
        heading: '共享 CSS 导入与 <style> 内 @import 的区别',
        paragraphs: ['引入外部样式表时，根据是否需要跨页去重或参与 `scoped` 隔离选择对应写法：'],
        cards: {
          columns: 2,
          items: [
            {
              icon: 'i-lucide-layers',
              title: '<script setup> 副作用 import',
              badge: '跨页共享 · 0 B JS',
              tone: 'primary',
              description:
                "写 `import '@/styles/prose.css'`（支持别名与 `node_modules`），按路径自动去重并按“外到内布局优先于当前页”的顺序并入站点 CSS 产物，保持 0 B JS。",
            },
            {
              icon: 'i-lucide-paintbrush',
              title: '<style> 内 @import',
              badge: '原地展开',
              tone: 'info',
              description:
                '遵循标准 CSS 与 Vite 语义，原地展开进当前组件样式块，适合参与 `scoped` 隔离或局部 `@layer` 的片段。',
            },
          ],
        },
        code: {
          lang: 'vue',
          title: '在根 layout.vue 副作用导入共享 CSS（稳定进入 common-[hash].css，0 B JS）',
          content: `<script setup lang="ts">
import '@/styles/prose.css'
</script>

<template>
  <article class="prose">
    <slot />
  </article>
</template>`,
        },
      },
      {
        id: 'unocss-scanning',
        heading: 'UnoCSS 原子样式自动扫描',
        paragraphs: [
          '启用 `unocss/vite` 后，插件会在构建期扫描全部用到的文本源码（`.vue`、`.ts`、`.js` 和 `.html`，含 `node_modules` 中的 `.vue` 源码包，自动跳过图片、字体等二进制文件）、静态展开后的 HTML 以及生成的业务 JS。',
          '生成的原子样式按层序直接并入站点 CSS（单页并入 `assets/css/pages/<page>.css`，多页作为共同前缀并入 `assets/css/common-[hash].css`，全站合并模式下并入 `assets/css/style-[hash].css`），免去额外阻塞请求。扫描前会自动跳过 `<pre>` 代码块正文，避免文档示例里的类名被误提取。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：配合 unocss/vite 使用',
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
        heading: '生产 CSS 合并策略、PostCSS 与 Lightning CSS',
        paragraphs: [
          '生产构建直接复用 Vite 原生 `build.cssCodeSplit` 控制 CSS 输出粒度。默认 `build.cssCodeSplit: true` 下：单页站点合并为 1 份 `assets/css/pages/<page>.css`（每页 1 个 `<link>`，零 CSS 不输出空文件）；多页站点按保序布局前缀分组提取各布局组的共同头部样式（如 UnoCSS、`transitions`、`shared` 与对应布局样式）合并为 `assets/css/common-[hash].css`、`assets/css/common-2-[hash].css` 等（独立无布局页直接输出单份 `pages/<page>.css`，不截断主布局公共底座），各页剩余样式按原层序合并为 `assets/css/pages/<page>.css`（批量路由 `[slug].vue` 共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式与多变体统一采用 `shared.css`、`shared-2.css` 和 `<page>-2.css` 确定性可读命名，零十六进制哈希），每页严格保持 1～2 个 `<link>`。',
          '设为 `build: { cssCodeSplit: false }` 时，全站合并为唯一 1 份 `assets/css/style-[hash].css`；若 `index.html` 含手写 Vite 原生全局 CSS，会自动隔离为 `assets/css/global-[hash].css` 避免撞车（注意此模式下非 scoped 页面样式会全站共享）。`vite dev` 支持分级缓存失效（改 `.vue`/`.css` 不重跑 `.paths.ts`）与纯 CSS 原地热更新（无 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]` 不变。',
          '合并前每个样式片段都会经 Vite 原生 `preprocessCSS` 走 PostCSS 插件（如 Autoprefixer），并按最终输出 CSS 的目录深度重写相对 `url(...)` 资源（超限图片与字体按哈希拷贝至 `assets/images/` 或 `assets/fonts/`）。全部 CSS 默认经 Vite 8 Lightning CSS 压缩（`build.cssMinify: true`）；设为 `false` 时会保留来源分段注释并展开可读。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：按需切换全站合并或展开可读 CSS',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // 默认 true（单页 1 份 / 多页 common + page）；设为 false 合并为唯一 style-[hash].css
    // cssCodeSplit: false,
    // 默认 true（Lightning CSS 压缩）；设为 false 保留来源分段注释并展开可读
    cssMinify: false,
  },
  plugins: [UnoCSS(), vueStatic()],
})`,
        },
      },
    ],
  },
  {
    slug: 'layouts-and-routing',
    group: '路由、构建和性能',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    title: '多页路由、嵌套布局和静态端点',
    summary:
      '放进 src/pages/ 即可自动生成页面：支持多层 layout.vue、(group)/ 分组、404.vue、批量 .paths、cleanUrls、.ts 文件端点和 files 虚拟文件。',
    sections: [
      {
        id: 'file-based-routing',
        heading: '按目录自动生成路由和 (group)/ 分组',
        paragraphs: [
          '插件会扫描 `src/pages/` 下的所有 `.vue` 文件，并按目录结构生成静态 HTML。',
          '需要按业务目录归类营销页或活动页，又不想让文件夹名出现在 URL 中时，给目录名加上圆括号（如 `(marketing)/`）即可。括号目录不会进入输出路径，里面的 `layout.vue` 仍只对这组页面生效。',
          '首页固定为 `src/pages/index.vue`，自定义 404 页面固定为 `src/pages/404.vue`。',
        ],
        table: {
          headers: ['源文件路径', '默认输出 HTML', 'cleanUrls: true 输出', '标准化路由'],
          rows: [
            ['src/pages/index.vue', 'dist/index.html', 'dist/index.html', '/'],
            ['src/pages/404.vue', 'dist/404.html', 'dist/404.html', '/404'],
            [
              'src/pages/(marketing)/about.vue',
              'dist/about.html',
              'dist/about/index.html',
              '/about',
            ],
            [
              'src/pages/docs/[slug].vue 与 .paths.ts',
              'dist/docs/<slug>.html',
              'dist/docs/<slug>/index.html',
              '/docs/<slug>',
            ],
          ],
        },
      },
      {
        id: 'nested-layouts',
        heading: '多层嵌套 layout.vue 和页面上下文',
        paragraphs: [
          '在任意目录放置 `layout.vue`，它会从外到内自动包裹该目录下的所有子页面。推荐直接调用 `usePage()` 和类型安全的 `href()` 获取当前路径与站内链接（零 prop 透传，也无需手动拼接 `rootPrefix` 和 `.html`）；原有注入的 `currentPath`、`pageTitle` 和 `rootPrefix` 仍继续兼容。',
        ],
        diagram: 'nested-layouts',
        code: {
          lang: 'vue',
          title: 'src/pages/layout.vue（推荐：usePage + href）',
          content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()
const isDocs = page.pathname.startsWith('/docs/')
const homeHref = href('/')
const docsHref = href('/docs/[slug]', { slug: 'introduction' })
</script>

<template>
  <header class="border-b border-border">
    <nav class="max-w-7xl mx-auto px-6 h-14 flex items-center gap-6">
      <a :href="homeHref">首页</a>
      <a :href="docsHref" :class="{ 'text-primary font-semibold': isDocs }">文档</a>
    </nav>
  </header>
  <slot />
</template>`,
        },
      },
      {
        id: 'batch-paths',
        heading: '批量静态页面（[param].vue 和 .paths）',
        paragraphs: [
          '博客文章、文档详情和商品落地页通常共用同一套模板。把页面命名为 `[slug].vue`，再在同目录放一个 `[slug].paths.ts`、`.paths.js` 或 `.paths.json`，插件会按返回的数组批量生成静态页。',
          '路径文件只在 Node.js 构建和开发期执行，不会进入浏览器脚本或 `vendor/`。你可以在里面直接读磁盘、解析 Markdown 或导入本地 `.ts` 工具模块。',
        ],
        code: {
          lang: 'ts',
          title: 'src/pages/docs/[slug].paths.ts',
          content: `import fs from 'node:fs'
import path from 'node:path'
import { marked } from 'marked'

export default async function loadDocPaths() {
  const docsDir = path.resolve(import.meta.dirname, '../../content/docs')
  const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md'))

  return Promise.all(
    files.map(async (file) => {
      const slug = file.replace(/\\.md$/, '')
      const raw = fs.readFileSync(path.join(docsDir, file), 'utf-8')
      const html = await marked.parse(raw)
      return {
        params: { slug },
        props: { html },
        meta: { title: \`\${slug} · 文档\` },
      }
    }),
  )
}`,
        },
        tip: {
          title: '批量页自动去重',
          body: '同一个 [slug].vue 批量生成的多个页面会自动共享 assets/css/pages/<batchSlug>.css（如 pages/docs-slug.css），存在静态 v-if 剪枝差异的页面自动消歧输出独立变体；若各页交互入口一致，JS 也会去重为单个文件。',
        },
      },
      {
        id: 'clean-urls-and-static-files',
        heading: 'cleanUrls、.ts 文件端点和 files 虚拟文件',
        paragraphs: [
          '如果托管平台偏好无 `.html` 后缀的链接，可开启 `cleanUrls: true`（输出 `<route>/index.html`）。生成 `robots.txt`、`rss.xml`、`llms.txt` 等非 HTML 文件时按需选择三种方式：',
        ],
        cards: {
          columns: 3,
          items: [
            {
              icon: 'i-lucide-folder-open',
              title: 'public/ 静态目录',
              badge: '固定文件',
              tone: 'neutral',
              description: '直接放入 Vite 原生 `public/` 目录，构建时原样复制至产物根目录。',
            },
            {
              icon: 'i-lucide-file-code',
              title: '.ts 文件端点',
              badge: '单文件生成',
              tone: 'info',
              description: '在 `src/pages/` 下建如 `rss.xml.ts`，默认导出字符串或 `Uint8Array`。',
            },
            {
              icon: 'i-lucide-layers',
              title: 'files 虚拟文件映射',
              badge: '批量生成',
              tone: 'primary',
              description:
                '在 `src/pages/llms.ts` 或 `vueStatic({ files })` 中一次返回多个 `{ [path]: content }`。',
            },
          ],
        },
        codes: [
          {
            lang: 'ts',
            title: '方式一：src/pages/rss.xml.ts（文件端点）',
            content: `export default async function () {
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"></rss>'
}`,
          },
          {
            lang: 'ts',
            title: '方式二：vite.config.ts 配置 cleanUrls 和 files 虚拟文件',
            content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    UnoCSS(),
    vueStatic({
      cleanUrls: true,
      files: async () => ({
        'robots.txt': 'User-agent: *\\nAllow: /\\n',
        'assets/search-index.json': JSON.stringify([]),
      }),
    }),
  ],
})`,
          },
        ],
      },
      {
        id: 'use-page-href-and-markdown',
        heading: 'usePage()、href()、definePaths() 和 Markdown 页面',
        paragraphs: [
          '在页面或 `layout.vue` 中优先调用编译期宏 `const page = usePage()`（不可解构 `usePage()`）读取 `pathname`、`route`、`params`、`rootPrefix`、`base`、`site`、`url`、`meta` 和 `frontmatter`（纯静态页保持 0 B JS）；站内跳转统一使用 `href(route, params?)` 自动适配页面深度、`cleanUrls` 和显式 `base`，配合 `tsconfig.json` 的 `.vue-static/**/*.d.ts` 获得路由路径和参数类型检查。在交互组件的事件处理函数里引用非页面静态文件（如 `llms.txt`、`search-index.json`）时，先提取 `const rootPrefix = page.rootPrefix`，避免序列化整个 `page` 对象造成跨页重复变体。',
          "编写 `[slug].paths.ts` 时推荐用 `definePaths()` 包装默认导出（也可显式传 `<Props, Params>` 泛型），在模板内用 `href('/docs/[slug]', { slug })` 代替手动拼接 `./${slug}.html`。如需在 `src/pages/` 下直接编写 `.md` 页面，可按需安装可选官方包 `@vue-static-template/markdown`，通过 `vueStatic({ extensions: [markdown()] })` 接入，并使用 `@vue-static-template/markdown/content` 的 `getPages()` 在构建期查询文章元信息。",
        ],
        codes: [
          {
            lang: 'ts',
            title: 'vite.config.ts：启用 SEO 默认项与官方 Markdown 扩展',
            content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { markdown } from '@vue-static-template/markdown'

export default defineConfig({
  plugins: [
    vueStatic({
      site: 'https://example.com',
      metaDefaults: { lang: 'zh-CN', titleTemplate: '%s - My Blog' },
      extensions: [markdown()],
    }),
  ],
})`,
          },
        ],
      },
    ],
  },
]
