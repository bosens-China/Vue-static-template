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
          '插件将整套样式管线交给 Vite 8 原生生态处理。在 `index.html` 中通过 `<link rel="stylesheet">` 引入的全局样式会自动修正子页面路径，构建时全部 CSS 按固定 5 层顺序层叠加载：',
        ],
        diagram: 'css-cascade',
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
                "写 `import '@/styles/prose.css'`（支持别名与 `node_modules`），按路径去重产出单份 `assets/css/shared/*.css` 并自动注入 `<link>`。",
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
          '在任意目录放置 `layout.vue`，它会从外到内自动包裹该目录下的所有子页面，并向每层注入静态 props，在构建期零 JS 计算导航高亮和相对路径。',
        ],
        diagram: 'nested-layouts',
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
    ],
  },
]
