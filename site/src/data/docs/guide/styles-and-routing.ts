import type { DocEntry } from '../../doc-types'

export const stylesAndRoutingDocs: DocEntry[] = [
  {
    slug: 'css-and-unocss',
    group: 'SFC 语法和组件',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    title: 'CSS、UnoCSS 和样式导入',
    summary:
      '掌握全局 CSS、共享 CSS 副作用导入与 <style> @import 的分工、CSS 相对 url() 重写、UnoCSS 自动扫描，以及 Vite 8 Lightning CSS 默认压缩。',
    sections: [
      {
        id: 'global-css-and-cascade',
        heading: '全局 CSS 和样式层叠顺序',
        paragraphs: [
          '插件将整套样式管线交给 Vite 8 原生生态处理。在 `index.html` 中通过 `<link rel="stylesheet" href="./src/global.css">` 引入的全局样式（如 Tailwind CSS v4 或自定义主题变量），会经 Vite 编译并在各子页面自动修正相对路径。',
          '构建时样式按固定顺序层叠加载，避免不同层级之间互相覆盖：',
        ],
        bullets: [
          '**1. 全局样式**：`index.html` 引入的公共样式表和 CSS 变量。',
          '**2. UnoCSS 原子样式**：启用 `unocss/vite` 时生成的共享 `assets/css/uno-[hash].css`。',
          '**3. 页面过渡样式**：多页站点自动生成的 `assets/css/transitions-[hash].css`。',
          '**4. 共享外部 CSS**：`<script setup lang="ts">` 中副作用导入的 `assets/css/shared/*.css`（外层布局优先于内层布局和页面）。',
          '**5. 组件和页面样式**：依次产出 `assets/css/components/*.css` 和 `assets/css/pages/<page>.css`。',
        ],
      },
      {
        id: 'shared-css-vs-style-import',
        heading: '共享 CSS 导入与 <style> 内 @import 的区别',
        paragraphs: [
          '多路由或多组件共用的独立外部 CSS（例如排版样式 `prose.css` 或第三方样式表），推荐直接在 `<script setup lang="ts">` 中写副作用导入 `import \'@/styles/prose.css\'`（支持相对路径、`@/` 别名和 `node_modules` 包，自动识别 `package.json` 的 `"style"` 条件）。编译器按规范文件路径自动去重，只产出单份 `assets/css/shared/prose.css` 并按需注入 `<link>`，纯静态页面依然保持 **0 B JS**。',
          '写在 `<style>` 或 `<style scoped>` 内的 `@import` 则遵循标准 CSS 和 Vite 语义，原地展开进当前组件样式块，适合需要参与 `scoped` 隔离或局部 `@layer` 的片段。',
        ],
        code: {
          lang: 'vue',
          title: '跨页共享外部 CSS（输出单份 shared/prose.css，0 B JS）',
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
          '最终只输出单份带内容哈希的 `assets/css/uno-[hash].css`，方便多页共享和浏览器强缓存。扫描前会自动跳过 `<pre>` 代码块正文，避免文档示例里的类名被误提取。',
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
        heading: 'PostCSS、CSS url() 资源重写和 Lightning CSS 压缩',
        paragraphs: [
          '组件内的 `<style>`、`<style scoped>` 以及副作用导入的共享 CSS，都会经 Vite 原生 `preprocessCSS` 走完你配置的 PostCSS 插件（如 Autoprefixer），并自动重写相对路径的 `url(...)` 背景图和字体引用（包含 `@import` 嵌套引入的样式表）。',
          '被 CSS 引用的本地静态资源遵循 Vite `build.assetsInlineLimit`，超限资源按内容哈希去重拷贝至 `assets/images/` 或 `assets/fonts/`，并按 CSS 文件输出层级自动计算相对路径。',
          '全部 CSS 产物默认开启 Vite 8 原生 Lightning CSS 压缩（`build.cssMinify: true`）。如果交付场景需要展开可读的 CSS，在 `vite.config.ts` 中将 `build.cssMinify` 设为 `false` 即可。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：按需切换展开可读 CSS',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // 默认 true（Lightning CSS 压缩全部 CSS）；设为 false 输出展开可读 CSS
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
        heading: '多层嵌套 layout.vue 和内置 Props',
        paragraphs: [
          '在任意目录放置 `layout.vue`，它会从外到内自动包裹该目录下的所有子页面。例如，全站顶栏放在 `src/pages/layout.vue`，文档侧边栏放在 `src/pages/docs/layout.vue`。',
          '编译器会自动向每一层 `layout.vue` 注入 `currentPath`、`pageTitle` 和 `rootPrefix` 三个静态 props。你在构建期就能零 JS 计算导航高亮、面包屑和跨目录深度的相对链接。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/layout.vue',
          content: `<script setup lang="ts">
const { currentPath = '/', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const isDocs = currentPath.startsWith('/docs/')
const homeHref = \`\${rootPrefix}index.html\`
const docsHref = \`\${rootPrefix}docs/introduction.html\`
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
          body: '同一个 [slug].vue 批量生成的多个页面会自动共用一份 assets/css/components/<dir>-<param>.css；若各页交互入口一致，JS 也会去重为单个文件。',
        },
      },
      {
        id: 'clean-urls-and-static-files',
        heading: 'cleanUrls、.ts 文件端点和 files 虚拟文件',
        paragraphs: [
          '如果托管平台偏好无 `.html` 后缀的链接，可以开启 `cleanUrls: true`。开启后，除 `index.vue` 和 `404.vue` 外的页面都会输出为 `<route>/index.html`，相对路径和 `rootPrefix` 自动同步调整。',
          '对于 `robots.txt`、`rss.xml`、`sitemap.xml`、`llms.txt` 或搜索索引 JSON 等非 HTML 文件，可以按场景选择 3 种方式：',
        ],
        bullets: [
          '**固定静态文件**：直接放入 Vite 原生 `public/` 目录，构建时原样复制。',
          '**单个动态文件**：在 `src/pages/` 下建 `.ts` 端点（例如 `src/pages/rss.xml.ts`），默认导出字符串或 `Uint8Array`。',
          '**一次生成多个文件**：在 `src/pages/llms.ts` 默认导出 `{ [path]: content }` 对象，或在插件的 `files` 选项里注册虚拟文件映射。',
        ],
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
    ],
  },
]
