import type { DocEntry } from '../../doc-types'

export const buildAndPerfDocs: DocEntry[] = [
  {
    slug: 'vite-build',
    group: '路由、构建和性能',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    title: 'Vite 8 构建、静态资源和内容库',
    summary:
      '掌握相对路径和 base、多页渐进过渡、分层内容哈希、vendor 拆包、静态资源导入（?raw、?url 和 ?inline），以及在 .paths.ts 中自由搭配 Node.js 内容库。',
    sections: [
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
          '多页站点（`routes.length > 1`）默认开启 `navigation`。构建时会自动生成共享的 `assets/css/transitions-[hash].css` 并注入 `Speculation Rules`，兼顾严格 CSP，也不会在每个 HTML 里重复内联 `<style>`。',
          '单页站点会自动关闭 `navigation`，零额外开销；多页站点也可以传入 `navigation: false` 显式关闭。',
        ],
      },
      {
        id: 'hash-and-bundling',
        heading: '分层哈希、vendor 拆包和 build.target',
        paragraphs: [
          '全部业务 JS 和第三方依赖统一交给 Vite 8（Rolldown 和 Oxc）主流程处理。浏览器实际用到的 npm 包（如 `lodash-es` 和 `@floating-ui/dom`）会自动 Tree-shaking、压缩并拆入 `assets/js/vendor/<pkg>-[hash].js`。',
          '业务脚本留在 `assets/js/pages/`、`assets/js/components/`、`assets/js/composables/` 和 `assets/js/utils/`，默认保持排版可读（`build.minify: false`）。浏览器语法兼容目标直接复用 Vite 原生 `build.target`（默认 `baseline-widely-available`），用户接入的其他 Vite 插件（如 Babel 或 `define`）也会直接生效。',
          '关于产物排版和源码格式化的详细配置，请阅读“代码格式化”一章。',
        ],
        table: {
          headers: [
            'hash 选项',
            '非用户产物（vendor、UnoCSS、transitions、图片和字体）',
            '用户业务产物（pages、components、shared、composables 和 utils）',
          ],
          rows: [
            [
              "'external'（默认）",
              '带内容哈希，利于 CDN 强缓存',
              '保持清晰无哈希文件名，便于审查和二次交付',
            ],
            [
              "'all'",
              '带内容哈希',
              '同样带内容哈希（业务 JS 保持可读；CSS 默认经 Lightning CSS 压缩）',
            ],
            ["'none'", '不带哈希', '不带哈希'],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts：配置 build.target 和分层哈希',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // 需要兼容更旧浏览器时，直接设置 Vite 原生 build.target 即可
    target: 'es2020',
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      hash: 'external', // 可选 'all' | 'none'
    }),
  ],
})`,
        },
        tip: {
          title: '构建期依赖不会泄漏',
          body: '只有真正留在浏览器交互脚本里的 npm 导入才会进入 assets/js/vendor/；.paths.ts 和静态数据模块里的 Node.js 依赖不会出现在浏览器产物中。',
        },
      },
      {
        id: 'script-css-and-static-assets',
        heading: '静态资源导入（?raw、?url 和 ?inline）',
        paragraphs: [
          '`<script setup lang="ts">` 支持导入图片、字体等静态资源，以及 Vite 常用的 `?raw`、`?url` 和 `?inline` 后缀。生产构建遵循 Vite `assetsInlineLimit`，按 Layout A 输出带哈希且按字节内容去重的静态资源，并依页面深度生成相对路径或 `base` 路径；纯静态页面仍保持 **0 B JS**。',
          '跨页共享的外部 CSS 同样可在 `<script setup lang="ts">` 中直接写副作用导入 `import \'@/styles/prose.css\'`（详解见“CSS、UnoCSS 和样式导入”一章）。若需使用 `?worker`、`.wasm?init` 或 `virtual:*` 等浏览器运行时特性，请将其放入独立的 `.ts` 工具模块再由组件导入，交由 Vite 8（Rolldown）原生打包。',
        ],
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
        id: 'compile-time-shiki-markdown',
        heading: '在 .paths.ts 中搭配 Shiki 和 Markdown 库',
        paragraphs: [
          '`vite-plugin-vue-static` 专注将 Vue 3 SFC 编译为静态 HTML、CSS 和 JS，不绑定特定的 Markdown 或代码高亮依赖。',
          '需要在构建期渲染技术文档或高亮代码块时，可以直接安装你偏好的 Node.js 库（如 `shiki`、`marked`、`markdown-it` 或 `gray-matter`），在 `.paths.ts` 或静态数据模块中调用并把结果通过 props 传入页面。',
          '所有解析与高亮都在 Node.js 构建期完成，不会进入浏览器脚本或 `assets/js/vendor/`，保持浏览器端 **0 B 运行时**。',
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
    group: '路由、构建和性能',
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
                '多页站自动输出 `transitions-[hash].css`，给顶栏或侧边栏设 `view-transition-name` 即可平滑衔接。',
            },
            {
              icon: 'i-lucide-gauge',
              title: 'HTTP/2 独立小文件缓存',
              badge: '不强行合并',
              tone: 'neutral',
              description:
                '小组件 CSS 保持拆分并按连接并发复用，单页修改不会导致全站 CSS 缓存同时失效。',
            },
          ],
        },
        tip: {
          title: '大体积客户端数据走异步 JSON 静态端点',
          body: '全局搜索索引、全量检索表等超过 16 KB 的数据集不要直接作为客户端 JS 常量或布局 props 内联打包（vite build 会在终端自动提示具体变量与体积来源）。推荐通过 src/pages/search-index.json.ts 或插件 files 选项输出独立 JSON 静态文件，交互触发时再异步 fetch() 加载。',
        },
      },
    ],
  },
]
