import type { DocEntry } from '../../doc-types'

export const buildAndPerfDocs: DocEntry[] = [
  {
    slug: 'vite-build',
    group: '核心指南',
    title: 'Vite 8 构建、产物结构与静态端点',
    navTitle: 'Vite 8 构建产物',
    summary:
      '理解 Layout A 产物分层、哈希与排版心智模型、Vite 8 原生配置加载与 files() 端点，以及构建期体积门禁。',
    sections: [
      {
        id: 'layout-a-output',
        heading: 'Layout A 产物目录结构',
        paragraphs: [
          '插件仅维护 **Vite 8.4+** 主线，直接复用 Rolldown `codeSplitting`、Oxc `parseSync`/`minify`、Environment API 单实例 `ModuleRunner` 与 Lightning CSS。',
          '生产构建输出规整的 Layout A 结构：HTML 留在对应路由路径，样式、脚本与静态资源统一归入 Vite 原生 `build.assetsDir`（默认 `assets/`，多子站可设为如 `framework/assets` 实现产物目录隔离），双击本地打开或部署至子路径（通过 `base`）均可直接运行。',
        ],
        code: {
          lang: 'text',
          title: 'dist/ 产物分层（默认全量哈希 + 压缩）',
          content: `dist/
├── index.html                        # 纯静态页零 <script>、零水合注释（默认安全压缩 HTML）
├── docs/
│   └── introduction.html
├── llms.txt                          # 通过 files() 产出的虚拟文件
└── assets/
    ├── css/
    │   ├── common-[hash].css         # 多页共享布局公共前缀
    │   └── pages/docs-slug-[hash].css # 页面/批量路由剩余样式
    ├── js/
    │   ├── pages/                    # 页面入口脚本（纯静态页不生成）
    │   ├── chunks/                   # compact 下的跨页共享块（minify: false 时拆为 components/、composables/、utils/）
    │   └── vendor/                   # 压缩带哈希的第三方浏览器依赖
    └── images/                       # 按内容哈希去重的静态资源`,
        },
      },
      {
        id: 'hash-and-bundling',
        heading: '哈希、压缩与可读输出',
        paragraphs: [
          '生产构建默认开箱即用：**全量内容哈希 + 全量压缩（HTML、CSS、JS）**，便于 CDN 强缓存并减小体积。如需交付给后端或 JSP 模板直接阅读维护，可随时关闭压缩并切换为可读文件名。完整参数表见 [vueStatic() API](../api/vite-plugin.html#vue-static)。',
        ],
        table: {
          headers: ['维度', '默认行为', '何时调整'],
          rows: [
            [
              '`build.assetsDir`',
              "Vite 原生配置（默认 `'assets'`）：Layout A 的 CSS、JS、图片、字体和 `modulepreload` 统一输出至该目录下",
              "多子站合并部署到同一 `dist/` 时（如 `'framework/assets'`、`'lulu/assets'`）隔离静态资源并跨语言复用",
            ],
            [
              '`hash`',
              "`'all'`：全部生成的 CSS、JS 与媒体文件均带内容哈希，利于全站强缓存",
              "仅公共/第三方带哈希而业务文件可读设 `'external'`；完全无哈希设 `'none'`",
            ],
            [
              '`build.cssCodeSplit` / `build.cssMinify`',
              '`true` / `true`：按布局提取 `common-[hash].css` + `pages/<page>-[hash].css` 并经 Lightning CSS 压缩',
              '需要唯一 `style-[hash].css` 设 `cssCodeSplit: false`；需要展开可读 CSS 设 `cssMinify: false`',
            ],
            [
              '`build.minify` / `bundleStrategy`',
              "遵循 Vite 8 原生压缩 + `bundleStrategy: 'auto'`（自动采用 `'compact'` 合并单页亚 KB 胶水块）",
              "需要非压缩可读 JS 与 1:1 业务分块时设 Vite `build: { minify: false }`（自动切回 `'readable'`）",
            ],
            [
              '`minifyHtml` / `format`',
              '生产构建默认 `minifyHtml: true` 安全压缩 HTML（保护 `<pre>`、`<code>` 与 `<script>`）；dev 始终可读',
              '需要缩进可读的 HTML 时设 `minifyHtml: false`（由 `format: true` 或自定义回调排版）',
            ],
          ],
        },
        bullets: [
          '多页站点（`routes.length > 1`）默认开启 `navigation`，自动注入 `120 ms` `@view-transition` 与 `Speculation Rules`；单页站点自动关闭。',
          '访问开发期内置面板 `/__vue-static/` 可查看每页 JS 体积与响应式档位；设置 `VUE_STATIC_TIMINGS=1` 可打印各构建阶段耗时。',
        ],
      },
      {
        id: 'script-css-and-static-assets',
        heading: '静态资源导入',
        paragraphs: [
          '`<script setup lang="ts">` 原生支持导入图片、字体及 `?raw`、`?url`、`?inline` 后缀，遵循 Vite `assetsInlineLimit` 与内容哈希去重；纯静态页面仍保持 **0 B JS**。',
          '若需使用 `?worker`、`.wasm?init` 或 `virtual:*` 等运行时特性，请移入独立 `.ts` 模块交由 Vite 8 打包。图片处理与防 CLS 详见 [图片处理、防 CLS 和按需转码](./recipe-images.html)。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/about.vue',
          content: `<script setup lang="ts">
import '@/styles/prose.css'
import heroImg from '@/assets/hero.png'
import manualUrl from '@/docs/manual.pdf?url'
import demoCode from '@/components/Demo.vue?raw'
</script>

<template>
  <article>
    <img :src="heroImg" alt="Hero" />
    <a :href="manualUrl">下载 PDF</a>
    <pre><code>{{ demoCode }}</code></pre>
  </article>
</template>`,
        },
      },
      {
        id: 'vite8-config-loader-and-files',
        heading: 'Vite 8 原生配置加载与 files() 静态端点',
        paragraphs: [
          "Vite 8 在 Node.js 22+ 下默认原生加载 `vite.config.ts`（`configLoader: native`）：导入本地 `.ts` 需显式写出 `.ts` 后缀，导入 JSON 需附带 `with { type: 'json' }`。",
          '全站级静态端点（如 `llms.txt`、`rss.xml`、`robots.txt` 与搜索索引 JSON）推荐统一在 `vueStatic({ files })` 中生成，开发期自动按扩展名设置 `Content-Type`，零客户端脚本泄漏。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import siteMeta from './src/data/site-meta.json' with { type: 'json' }
import { buildLlmsTxt, buildSearchIndexJson } from './src/data/static-endpoints.ts'

export default defineConfig({
  plugins: [
    vueStatic({
      files: () => ({
        'llms.txt': buildLlmsTxt(siteMeta),
        'assets/search-index.json': buildSearchIndexJson(),
      }),
    }),
  ],
})`,
        },
      },
      {
        id: 'build-diagnostics-and-gates',
        heading: '构建期体检与静态门禁',
        paragraphs: [
          '`vite build` 末段会通过 Oxc AST 自动扫描产物风险并输出可定位到源文件的告警。你也可以通过 `diagnostics.rules` 或 `strictStatic` 把关键项升级为 CI 错误门禁（详情见 [诊断与 CLI API](../api/diagnostics-and-cli.html)）：',
        ],
        table: {
          headers: ['检查项', '默认阈值 / 行为', '建议处理方式'],
          rows: [
            [
              '内联常量与 init 传参',
              '单文件超过 `16 KB` 告警',
              '迁移为独立 JSON 端点并按需 `fetch()`',
            ],
            [
              '页面脚本体积（`LARGE_PAGE_SCRIPT`）',
              '页面入口、本地工具闭包或单组件脚本超过 `48 KB` 告警（`largePageScriptThreshold` 可调）',
              '避免在 `computed`/回调中引用大静态数据，改为按需 `fetch()` 静态 JSON',
            ],
            [
              '大图资源（`LARGE_IMAGE_ASSET`）',
              '产物与 `public/` 图片超过 `500 KB` 告警（`largeImageThreshold` 可调）',
              '压缩图片或转码为 WebP / AVIF',
            ],
            [
              '裸副作用 `vendor` 导入',
              '检测到构建期包混入浏览器模块图时告警',
              '拆分构建期与浏览器工具至独立 `.ts` 文件',
            ],
            [
              '`strictStatic` / `reportStatic`',
              '指定路径产出 `<script>` 时触发 `[STRICT_STATIC_VIOLATION]`',
              '纯静态落地页与文档页启用门禁并追踪来源归因',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'best-practices',
    group: '核心指南',
    title: '动静拆分和多页性能',
    navTitle: '动静拆分与性能',
    summary:
      '保持外壳纯静态、缩小交互孤岛、避免客户端 prop 序列化膨胀，并合理拆分构建期与浏览器工具模块。',
    sections: [
      {
        id: 'static-dynamic-splitting',
        heading: '把状态留在叶子交互组件',
        paragraphs: [
          '静态出包最核心的习惯只有一条：**不要把响应式状态放进大布局或整页模板里**。让导航骨架、文章正文和展示卡片保持纯静态（0 B JS），只把真正响应交互的小控件拆成独立子组件。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/pricing.vue',
          content: `<script setup lang="ts">
import BillingToggle from '@/components/BillingToggle.vue'
import PricingCard from '@/components/PricingCard.vue'

const plans = [
  { name: '个人版', price: '免费' },
  { name: '团队版', price: '按需定制' },
]
</script>

<template>
  <main>
    <header>
      <h1>方案对比</h1>
      <!-- 仅此组件产出轻量 ESM，其余内容全部为 0 B 静态 HTML -->
      <BillingToggle />
    </header>
    <PricingCard v-for="plan in plans" :title="plan.name" :price="plan.price" />
  </main>
</template>`,
        },
      },
      {
        id: 'avoid-runtime-prop-bloat',
        heading: '避免运行期 prop 序列化膨胀',
        paragraphs: [
          '如果交互组件在事件回调或 `computed` 中直接引用大体积 props（例如完整源码字符串或高亮 HTML 数组），编译器必须把这些数据序列化进客户端 JS。',
          '更稳妥的做法是从已渲染的 DOM 读取所需内容（例如复制代码块时读取 `pre code` 的 `textContent`），或将大体积列表放到静态 JSON 中按需请求。',
        ],
        code: {
          lang: 'vue',
          title: '推荐：在 .vue 组件中从已渲染 DOM 读取复制文本，避免序列化 code prop',
          content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'

const panelHost = useTemplateRef<HTMLElement>('panelHost')

async function copyCode() {
  const text = panelHost.value?.querySelector('pre code')?.textContent ?? ''
  if (text) await navigator.clipboard.writeText(text)
}
</script>

<template>
  <div ref="panelHost">
    <pre><code>...</code></pre>
    <button type="button" @click="copyCode">复制</button>
  </div>
</template>`,
        },
      },
      {
        id: 'split-node-and-browser-utils',
        heading: '拆分构建期与浏览器工具模块',
        paragraphs: [
          '不要在同一个 `.ts` 文件里同时导出依赖 `shiki`、`marked`、`node:fs` 的构建期函数与浏览器工具函数。打包器出于副作用保守原则，可能保留裸副作用导入并将构建期依赖带入 `assets/js/vendor/`。',
          '构建期解析与高亮逻辑统一留在 `.paths.ts` 或独立的构建专用模块（如 `src/data/highlight.ts`），浏览器侧工具只导入零 Node 依赖的模块。',
        ],
      },
      {
        id: 'mpa-navigation-performance',
        heading: '原生多页切换优化',
        paragraphs: ['本项目不引入前端局部 DOM 替换脚本，而是依靠现代浏览器原生机制压缩切页延迟：'],
        bullets: [
          '**自动 `modulepreload`**：构建期沿 `pages` → `components` → `vendor` 依赖链自动注入 `<link rel="modulepreload">`，并发拉取避免串行瀑布。',
          '**分层 `Speculation Rules`**：普通站内链接悬停预热；连续阅读「下一篇」加 `data-prerender="eager"`，高频导航加 `data-prefetch="eager"`，重交互页加 `data-no-prerender`。',
          '**`120 ms` 原生视图过渡**：多页站自动将 `@view-transition` 合入公共 CSS，配合两层 CSS 合并（`common-[hash].css` + `pages/<page>-[hash].css`），每页仅 1～2 个阻塞样式请求。',
          '**大体积搜索走异步 JSON**：超过 16 KB 的检索索引通过 `files()` 输出独立 JSON，在搜索弹窗打开时按需 `fetch()`；超过 100 页站点推荐使用 Pagefind（见 [静态搜索接入建议](./static-search.html)）。',
        ],
      },
      {
        id: 'zero-runtime-checklist',
        heading: '发版前 3 项自查',
        paragraphs: ['运行 `pnpm build` 后，检查以下三处即可确认没有混入多余运行时：'],
        bullets: [
          '纯展示页面 HTML 底部不含 `<script>`，也不含 `<!--[-->` 水合注释。',
          '默认压缩（`compact`）下 `assets/js/chunks/`，以及 `readable` 模式下 `assets/js/components/` 中没有生成卡片、徽章、布局外壳等纯静态组件脚本。',
          '`assets/js/vendor/` 只包含浏览器真实依赖，不含 `shiki`、`marked` 等构建期库。',
        ],
      },
    ],
  },
]
