import type { DocEntry } from '../../doc-types'

export const buildAndPerfDocs: DocEntry[] = [
  {
    slug: 'vite-build',
    group: '开发指南',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    title: 'Vite 8 构建、静态资源和内容库',
    summary:
      '掌握相对路径和 base、多页渐进过渡、分层内容哈希、vendor 拆包、bundleStrategy（auto/readable/compact）与 minifyHtml 生产压缩、Vite 8 native configLoader + files() 静态端点、静态资源导入（?raw、?url 和 ?inline），以及在 .paths.ts 中自由搭配 Node.js 内容库。',
    sections: [
      {
        id: 'vite8-native-pipeline',
        heading: 'Vite 8.4+ 版本策略与原生能力',
        paragraphs: [
          '`vite-plugin-vue-static` 仅维护 **Vite 8** 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等后续 8.x 版本），不保留面向旧版 Vite 的兼容兜底代码。',
          '对齐 Vite 8.4+ 基线后，插件直接复用 6 项原生能力，避免在 JS 层重复解析模块图或重复启停编译服务：',
        ],
        table: {
          headers: ['Vite 8 原生能力', '实际承担的构建环节'],
          rows: [
            [
              'Rolldown `output.codeSplitting.groups` 和 `OutputChunk.imports`',
              '拆分 `vendor` 并在 `generateBundle` 零二次解析生成 `<link rel="modulepreload">` 与裸副作用 `vendor` 预筛选',
            ],
            [
              'Vite 顶层原生 Oxc `parseSync` 和 `minify`',
              '无 reviver 快速解析 AST 与 `res.module` / `res.errors` 元数据，并压缩第三方 `vendor` 产物',
            ],
            [
              'Rolldown 原生 Hook Filters',
              '`load` 和 `transform` 通过 `filter: { id }` 在 Rust 侧短路过滤无关模块',
            ],
            [
              '`OutputChunk.viteMetadata.importedCss`',
              '收集外部 `.ts` 模块和第三方 `vendor` 导入的 CSS 并按需并入对应页面',
            ],
            [
              'Environment API 单实例 `ModuleRunner`',
              '开发和构建期复用 `RunnableDevEnvironment.runner.import`，共享加载 `.paths.ts`、`.ts` 静态端点和静态数据模块',
            ],
            [
              '`preprocessCSS` 和 Lightning CSS',
              '统一复用 `build.cssMinify`、`build.cssTarget` 和 `css.lightningcss`',
            ],
          ],
        },
      },
      {
        id: 'paths-and-base',
        heading: '相对路径和 Vite base',
        paragraphs: [
          '默认构建会按页面目录深度自动计算相对路径：首页使用 `./assets/...`，子目录 `docs/syntax.html` 使用 `../assets/...`。构建产物本地双击打开或部署到任意子目录都能直接运行。',
          "如果在 `vite.config.ts` 中显式配置了 `base`（例如 `'/Vue-static-template/'`），全部资源链接和 `rootPrefix` 会统一切换为基于 `base` 的路径。",
        ],
      },
      {
        id: 'page-transitions',
        heading: '多页渐进过渡（navigation）',
        paragraphs: [
          '多页站点（`routes.length > 1`）默认开启 `navigation`。构建时会自动生成 `120 ms` 的 `@view-transition` 样式并合入站点外部 CSS（如多页 `common-[hash].css` 或全站 `style-[hash].css`），同时注入 `Speculation Rules`，兼顾严格 CSP，也不会在每个 HTML 里重复内联 `<style>`。',
          '单页站点会自动关闭 `navigation`，零额外开销；多页站点也可以传入 `navigation: false` 显式关闭。',
        ],
      },
      {
        id: 'hash-and-bundling',
        heading: '分层哈希、vendor 拆包和 build.target',
        paragraphs: [
          '全部业务 JS 和第三方依赖统一交给 Vite 8（Rolldown 和 Oxc）主流程处理。浏览器实际用到的 npm 包（如 `lodash-es` 和 `@floating-ui/dom`）会自动 Tree-shaking、压缩并拆入 `assets/js/vendor/<pkg>-[hash].js`。',
          "业务脚本（含组件初始 props）留在 `assets/js/pages/`、`assets/js/components/`、`assets/js/composables/` 和 `assets/js/utils/`，默认 `bundleStrategy: 'auto'` 会随 `build.minify` 自动切换：默认未压缩（`build.minify: false`）下保持 `'readable'` 分文件展开可读；开启 `build: { minify: true }` 时自动切换为 `'compact'`，让 Rolldown 将单页内的亚 KB 组件胶水合并至页面入口（同时保留纯静态页 0 B JS 与跨页公共块去重），也可显式传入 `'readable'` 或 `'compact'` 覆盖，再配合 `minifyHtml: true`（基于 `htmlparser2` 安全压缩空白并原样保护 `<pre>`/`<code>`/`<textarea>`/`<script>`/`<style>` 及内联间距）进一步压减请求数与体积。默认 `hash: 'external'` 和 `hash: 'none'` 下，业务 CSS 与 JS 文件名全程零十六进制哈希：跨页共享页面样式依次命名为 `shared.css`、`shared-2.css`，同名组件优先按相对目录前缀消歧（如 `order-card.js` 与 `user-card.js`），多变体使用确定性顺序编号（`<comp>-2.js`、`<page>-2.css`），方便直接接入 JSP 或传统后端模板。浏览器语法兼容目标同样复用 Vite 原生 `build.target`（默认 `baseline-widely-available`）。",
          '`vite dev` 开发服务器支持分级缓存失效、纯 CSS 热更新、结构化 `checkSfc()` 错误遮罩层和可视化诊断面板：修改 `.vue` 或 `.css` 时保留路由表缓存，不重跑 `.paths.ts`；当仅样式内容变化时原地刷新 `<link rel="stylesheet">`，不触发 `full-reload`（生产构建 0 B 注入）。访问 `/__vue-static/`（或读取 `/__vue-static/api/inspect.json`）可查看各页面的编译状态、0 B 擦除档或运行时档判定结果以及回退原因。想排查构建耗时瓶颈时，可传入 `vueStatic({ timings: true })` 或设置 `VUE_STATIC_TIMINGS=1` 打印各阶段耗时表（`vue-static check --timings` 和 `vue-static inspect --timings` 同样支持）。',
        ],
        table: {
          headers: [
            'hash 选项',
            '跨页公共与外部产物（common、style、vendor、全局 CSS、图片和字体）',
            '页面级入口与业务 JS（pages/<page>.css 与 js/{pages,components,composables,utils}/）',
          ],
          rows: [
            [
              "'external'（默认）",
              '带内容哈希，利于 CDN 强缓存',
              '保持确定性可读名（`shared.css`、`shared-2.css`、`<dir>-<comp>.js`、`<comp>-2.js`，零十六进制哈希，便于 JSP/后端对接；单页如需 CSS 强缓存可设 `all` 或 `build.cssCodeSplit: false`）',
            ],
            [
              "'all'",
              '带内容哈希',
              '全部带内容哈希（业务 JS 默认可读，可配 `build.minify: true` 压缩）',
            ],
            ["'none'", '不带哈希', '不带哈希'],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts：生产紧凑打包（compact + minifyHtml）与分层哈希',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    target: 'es2020',
    // minify: true, // 生产压缩整份业务 JS
    // cssCodeSplit: false,
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      hash: 'external', // 可选 'all' | 'none'
      bundleStrategy: 'auto', // 默认 'auto'（build.minify: true 时自动切换为 'compact'）；可显式设 'readable' | 'compact'
      minifyHtml: true, // 默认 false；生产安全压缩 HTML（dev 仍保持可读）
    }),
  ],
})`,
        },
        tip: {
          title: '构建期依赖与浏览器工具分模块存放',
          body: '不要在同一个 .ts 文件中同时导出依赖 marked、shiki 等构建期包的函数与浏览器运行期函数，否则打包器会因副作用保守原则保留裸副作用导入并将构建期包拖进 assets/js/vendor/。请将两类函数拆至独立 .ts 文件，vite build 末段也会自动检测并告警此类裸副作用 vendor 导入。',
        },
      },
      {
        id: 'script-css-and-static-assets',
        heading: '静态资源导入（?raw、?url 和 ?inline）',
        paragraphs: [
          '`<script setup lang="ts">` 支持导入图片、字体等静态资源，以及 Vite 常用的 `?raw`、`?url` 和 `?inline` 后缀。生产构建遵循 Vite `assetsInlineLimit`，按 Layout A 输出带哈希且按字节内容去重的静态资源，并依页面深度生成相对路径或 `base` 路径；纯静态页面仍保持 **0 B JS**。',
          '跨页共享的外部 CSS 同样可在 `<script setup lang="ts">` 中直接写副作用导入 `import \'@/styles/prose.css\'`（详解见“CSS、UnoCSS 和样式导入”一章）。若需使用 `?worker`、`.wasm?init` 或 `virtual:*` 等浏览器运行时特性，请将其放入独立的 `.ts` 工具模块再由组件导入，交由 Vite 8（Rolldown）原生打包。',
        ],
        tip: {
          title: '静态资源体积告警与零 CLS 尺寸补齐',
          body: '构建期若检测到超过 500 KB 的图片资源，终端会输出 [LARGE_IMAGE_ASSET] 告警（largeImageThreshold 可调）。开启 imageDimensions: true 可零依赖自动为本地静态 <img> 补齐整数 width/height；如需 WebP/AVIF 转码或 responsive srcset，见 Recipes「图片处理、防 CLS 和按需转码」。',
        },
        code: {
          lang: 'vue',
          title: '在 <script setup> 中导入图片、Data URI、URL 和源码文本（0 B JS）',
          content: `<script setup lang="ts">
import '@/styles/prose.css'
import heroImg from '@/assets/hero.png'
import iconDataUri from '@/assets/icon.svg?inline'
import manualUrl from '@/docs/manual.pdf?url'
import demoCode from '@/components/Demo.vue?raw'
</script>

<template>
  <article class="prose">
    <img :src="heroImg" alt="Hero" />
    <img :src="iconDataUri" alt="Icon" />
    <a :href="manualUrl">下载 PDF</a>
    <pre><code>{{ demoCode }}</code></pre>
  </article>
</template>`,
        },
      },
      {
        id: 'vite8-config-loader-and-files',
        heading: 'Vite 8 原生配置加载（configLoader: native）与 files() 静态端点',
        paragraphs: [
          "Vite 8 在 Node.js 22+ 下默认通过原生 ESM/TS 加载 `vite.config.ts`（`configLoader: native`）。当配置文件直接导入仓库内的本地 `.ts` 模块或 `.json` 数据（例如用于生成 `search-index.json`、`rss.xml` 或 `llms.txt` 的构建脚本）时，请遵循原生 ESM 语法约定：本地 `.ts` 导入显式写出 `.ts` 后缀，JSON 导入添加 `with { type: 'json' }` 断言，并在 `tsconfig.json` 中配合 `noEmit: true` 开启 `allowImportingTsExtensions: true` 与 `resolveJsonModule: true`。",
          '对于全站级纯静态数据端点（如 `assets/search-index.json`、`rss.xml`、`robots.txt`、`llms.txt`），推荐统一放在 `vueStatic({ files })` 回调中集中产出：构建时自动写入 `dist/`，开发期自动按文件扩展名设置 `Content-Type`，零额外客户端脚本泄漏。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：对齐 Vite 8 native configLoader 并用 files() 生成静态端点',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
// Vite 8 configLoader: native 约定：本地 .ts 显式带后缀，JSON 带 import attributes
import siteMeta from './src/data/site-meta.json' with { type: 'json' }
import { buildRssXml, buildSearchIndexJson } from './src/data/static-endpoints.ts'

export default defineConfig({
  plugins: [
    vueStatic({
      files: () => ({
        'rss.xml': buildRssXml(siteMeta),
        'assets/search-index.json': buildSearchIndexJson(),
      }),
    }),
  ],
})`,
        },
      },
      {
        id: 'compile-time-shiki-markdown',
        heading: '在 .paths.ts 中搭配 Shiki 和 Markdown 库',
        paragraphs: [
          '`vite-plugin-vue-static` 专注将 Vue 3 SFC 编译为静态 HTML、CSS 和 JS，不绑定特定的 Markdown 或代码高亮依赖。',
          '需要在构建期渲染技术文档或高亮代码块时，可以直接安装你偏好的 Node.js 库（如 `shiki`、`marked`、`markdown-it` 或 `gray-matter`），在 `.paths.ts` 或静态数据模块中调用并把结果通过 props 传入页面。',
          '所有解析与高亮都在 Node.js 构建期完成，不会进入浏览器脚本或 `assets/js/vendor/`，保持浏览器端 **0 B 运行时**。注意将依赖 `shiki` 或 `marked` 的构建期函数单独放在构建专用 `.ts` 文件中，不要与浏览器侧工具函数混写在同一模块里，避免触发裸副作用 `vendor` 导入告警。',
        ],
        code: {
          lang: 'ts',
          title: '在 .paths.ts 中直接调用 shiki 和 marked（0 B 浏览器泄漏）',
          content: `// 按需在项目内安装：pnpm add -D shiki marked
import { marked } from 'marked'
import { codeToHtml } from 'shiki'

const snippetHtml = await codeToHtml('const count = ref(0)', {
  lang: 'ts',
  themes: { light: 'github-light', dark: 'github-dark' },
  defaultColor: false,
})

const html = await marked.parse(markdownText)`,
        },
      },
    ],
  },
  {
    slug: 'best-practices',
    group: '开发指南',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: '动静拆分和多页性能',
    summary:
      '把页面拆成“静态外壳加轻量交互孤岛”，再配合自动预加载和浏览器原生预渲染，让多页静态站切页保持流畅。',
    sections: [
      {
        id: 'static-dynamic-splitting',
        heading: '把静态外壳和交互孤岛分开',
        paragraphs: [
          '想把静态出包的性能优势用足，最核心的习惯只有一条：**不要把状态放进大布局里**。把展示骨架保持纯静态（0 B JS），只把真正响应点击的小部件拆成叶子组件，弹窗与折叠优先交给原生 HTML5。',
        ],
        diagram: 'islands-architecture',
        code: {
          lang: 'vue',
          title: '推荐：0 B JS 静态页面中只嵌入一个小交互组件',
          content: `<script setup lang="ts">
import BillingToggle from '@/components/BillingToggle.vue'
import PricingCard from '@/components/PricingCard.vue'

const plans = [
  { name: '个人版', price: '免费', features: ['纯静态构建', 'UnoCSS 集成'] },
  { name: '团队版', price: '按需定制', features: ['多页嵌套布局', '自定义 files 端点'] },
]
</script>

<template>
  <main class="max-w-5xl mx-auto px-6 py-12 space-y-8">
    <header class="flex items-center justify-between">
      <h1 class="text-3xl font-bold">方案对比</h1>
      <!-- 只有这个小开关产出轻量 ESM，页面其余部分 0 B JS -->
      <BillingToggle />
    </header>
    <div class="grid md:grid-cols-2 gap-6">
      <PricingCard v-for="plan in plans" :title="plan.name" :price="plan.price" :items="plan.features" />
    </div>
  </main>
</template>`,
        },
      },
      {
        id: 'zero-runtime-checklist',
        heading: '发版前的 3 项零运行时自查',
        paragraphs: [
          '打包完成后，花 10 秒检查 `dist/` 目录中的三处关键位置，即可确认没有混入多余代码：',
        ],
        cards: {
          columns: 3,
          items: [
            {
              icon: 'i-lucide-file-code-2',
              title: '查纯展示 HTML',
              badge: '0 个 script',
              tone: 'primary',
              description:
                '打开纯文档或纯着陆页 HTML，底部不应有 `<script>`，也不应出现 `<!--[-->` 水合注释。',
            },
            {
              icon: 'i-lucide-component',
              title: '查 components/ 目录',
              badge: '无多余 JS',
              tone: 'info',
              description:
                '卡片、徽章、提示框等纯展示组件在 `assets/js/components/` 中不应生成 `.js`。',
            },
            {
              icon: 'i-lucide-package',
              title: '查 vendor/ 拆包',
              badge: '零构建泄漏',
              tone: 'warning',
              description:
                '`assets/js/vendor/` 只含浏览器真实依赖，不应混入 `shiki`、`marked` 或构建期工具。',
            },
          ],
        },
      },
      {
        id: 'mpa-navigation-performance',
        heading: '不用 SPA 路由，多页切换如何保持流畅',
        paragraphs: [
          '本项目不引入前端局部 DOM 替换脚本（避免脚本重复初始化和滚动位置错乱），而是直接配合现代浏览器原生能力压缩多页切页延迟：',
        ],
        cards: {
          columns: 2,
          items: [
            {
              icon: 'i-lucide-zap',
              title: '自动注入 modulepreload',
              badge: '拍平串行瀑布',
              tone: 'primary',
              description:
                '构建期追踪 `pages` → `components` → `vendor` 依赖链，在 `<head>` 自动补齐 `<link rel="modulepreload">` 并发下载。',
            },
            {
              icon: 'i-lucide-rocket',
              title: '分层 Speculation Rules',
              badge: '按成本预热',
              tone: 'info',
              description:
                '普通链接悬停预渲染；下一篇加 `data-prerender="eager"`，高频导航加 `data-prefetch="eager"`，重交互页加 `data-no-prerender`。',
            },
            {
              icon: 'i-lucide-sparkles',
              title: '120 ms 原生视图过渡',
              badge: '零动画脚本',
              tone: 'neutral',
              description:
                '多页站自动将 `@view-transition` 规则合入 `common-[hash].css`，给顶栏或侧边栏设 `view-transition-name` 即可平滑衔接。',
            },
            {
              icon: 'i-lucide-gauge',
              title: '底座与页面两层 CSS 合并',
              badge: '每页 1～2 个 link',
              tone: 'neutral',
              description:
                '多页站提取共同前缀为强缓存 `common-[hash].css`，各页剩余样式合并为 `pages/<page>.css`，大幅减少阻塞请求且互不污染缓存。',
            },
          ],
        },
        tip: {
          title: '大体积数据和静态搜索走异步 JSON 或 Pagefind',
          body: '业务 JS（含组件初始 props）默认因 build.minify: false 保持展开可读，需要压缩整份业务 JS 可配置 build: { minify: true }。超过 16 KB 的检索数据推荐通过 src/pages/search-index.json.ts 或 files 输出独立 JSON 按需 fetch()；超过 100 页的站点推荐使用 Pagefind 分片全文搜索（详见“静态搜索接入建议”一章）。',
        },
      },
    ],
  },
]
