import type { DocEntry } from '../doc-types'

export const vitePluginApiDoc: DocEntry = {
  slug: 'vite-plugin',
  group: 'Vite 插件 API',
  badgeClass:
    'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  title: 'vite-plugin-vue-static',
  summary:
    '官方 Vite 8 插件，负责 src/pages/ 路由、嵌套 layout.vue、批量 .paths.{ts,js,json}、全局 CSS、共享样式与静态资源导入、CSS url() 重写、UnoCSS 和第三方 npm 拆包。默认开启 Lightning CSS 压缩和分层哈希，并导出全部轻响应式原语、编译期宏、.ts 静态文件端点和 files 虚拟文件能力。',
  sections: [
    {
      id: 'plugin-options',
      heading: 'vueStatic(options?)',
      badge: 'Vite 8 Plugin',
      signature: {
        lang: 'ts',
        title: 'vite-plugin-vue-static',
        content: `export function vueStatic(options?: VueStaticPluginOptions): Plugin
export default vueStatic

export type AssetHashStrategy = 'external' | 'all' | 'none'

export type StaticFileValue =
  | string
  | Uint8Array
  | { content: string | Uint8Array; contentType?: string }

export type StaticFilesMap = Record<string, StaticFileValue>

export interface VueStaticPluginOptions {
  pagesDir?: string
  format?: FormatOption
  hash?: AssetHashStrategy
  navigation?: boolean
  cleanUrls?: boolean
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  strictProps?: boolean
  strictStatic?: boolean | string[]
  reportStatic?: boolean
}`,
      },
      paragraphs: [
        '插件同时提供具名导出 `vueStatic` 和默认导出，仅维护 Vite 8 主线（`peerDependencies: { "vite": "^8.4.0" }`），构建期直接接入 Vite 8（Rolldown、Oxc 和 Lightning CSS）主流程。',
        '业务 JS 和第三方依赖统一遵循 Vite 的 `build.target`（默认 `baseline-widely-available`）、`build.minify`、`resolve.alias`、PostCSS 和任意用户插件。HTML 和业务 JS（含组件初始 props）默认保持轻量排版可读（`format: true`、`build.minify: false`），如需压缩整份业务 JS 可配置 Vite 原生 `build: { minify: true }`。',
        '生产构建 CSS 遵循 Vite 原生 `build.cssCodeSplit` 与 `build.cssMinify`，并在 PostCSS 阶段按最终输出深度自动重写 `<style>` 与外部 CSS 中的相对 `url(...)`。默认 `cssCodeSplit: true` 下，单页站点合并为 1 份 `assets/css/pages/<page>.css`（零 CSS 不产出空文件）；多页站点按保序布局前缀分组提取各布局组的共同头部样式（如 UnoCSS、`transitions`、`shared` 与对应布局样式）合并为 `assets/css/common-[hash].css`、`assets/css/common-2-[hash].css` 等（独立无布局页直接输出单份 `pages/<page>.css`，不截断主布局公共底座），各页剩余样式按原层序合并为 `assets/css/pages/<page>.css`（批量路由共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式与多变体统一采用 `shared.css`、`shared-2.css` 和 `<page>-2.css` 等确定性可读命名，零十六进制哈希），每页严格保持 1～2 个 `<link>`。',
        '设为 `build: { cssCodeSplit: false }` 时，全站合并为唯一 1 份 `assets/css/style-[hash].css`（若 `index.html` 含手写 Vite 原生全局 CSS，自动隔离为 `assets/css/global-[hash].css` 避免撞车；此时非 scoped 页面样式会全站共享）。全部 CSS 默认经 Vite 8 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 可保留来源分段注释并展开可读。`vite dev` 支持分级缓存失效（改 `.vue`/`.css` 不重跑 `.paths.ts`）和纯 CSS 原地热更新（无 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]` 不变。',
      ],
      table: {
        headers: ['配置项', '类型和默认值', '说明'],
        rows: [
          [
            'pagesDir?',
            "string（默认 'src/pages'）",
            '规范页面目录（单页项目放置 src/pages/index.vue）',
          ],
          [
            'format?',
            'boolean | CodeFormatter（默认 true）',
            '默认用内置轻量排版器整理 HTML、业务 JS（以及 build.cssMinify: false 时带来源分段注释的 CSS）；设为 false 关闭，或传回调接入 Prettier 和 Oxfmt',
          ],
          [
            'hash?',
            "'external' | 'all' | 'none'（默认 'external'）",
            "'external' 为跨页公共底座 assets/css/common-[hash].css、全站合并 assets/css/style-[hash].css、vendor JS、全局 CSS、图片和字体加哈希，页面级入口 pages/<page>.css 与业务 JS 保持固定可读名（单页站点如需 CSS 强缓存可开启 'all' 或 build.cssCodeSplit: false）；'all' 全量加哈希；'none' 关闭哈希",
          ],
          [
            'navigation?',
            'boolean（默认多页自动开启，单页关闭）',
            '控制是否生成 120 ms @view-transition 过渡样式（合入站点外部 CSS）并注入 Speculation Rules；显式传 true 或 false 可覆盖自动判断',
          ],
          [
            'cleanUrls?',
            'boolean（默认 false）',
            '设为 true 时，非 index 和非 404 页面输出为 <route>/index.html',
          ],
          [
            'files?',
            'StaticFilesMap | (() => StaticFilesMap | Promise<StaticFilesMap>)',
            '按 { [outputPath]: content } 注册虚拟静态文件（如 llms.txt、单篇 .md、搜索索引 JSON），构建时写入 dist/，开发期自动推断 Content-Type',
          ],
          [
            'strictProps?',
            'boolean（默认 false）',
            '设为 true 时，批量路由 .paths.* 漏传 defineProps 必填字段由 [MISSING_REQUIRED_PROP] 告警升级为直接报错中止（0、false、"" 和 null 视为已有效传参）',
          ],
          [
            'strictStatic?',
            'boolean | string[]（默认 false）',
            '设为 true 或路径 glob 列表（如 ["blog/**", "about.html"]）时，匹配页面若产出任何可执行客户端 <script> 即触发 [STRICT_STATIC_VIOLATION] 报错拦截（自动忽略 speculationrules 等非执行脚本）',
          ],
          [
            'reportStatic?',
            'boolean（默认 false）',
            '构建时打印每页客户端 JS 与共享 reactivity 内核的页面 -> layout.vue -> 子组件归因链路',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：完整的 vite.config.ts 配置',
        content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  // 语法兼容目标、CSS 合并策略与压缩选项均直接走 Vite 8 原生配置
  build: {
    // target: 'es2020',
    // cssCodeSplit: false, // 默认 true（单页 1 份 / 多页 common + page）；false 合并为单份 style-[hash].css
    // cssMinify: false, // 默认 true（Lightning CSS 压缩）；false 保留来源分段注释并展开可读
    // minify: true, // 业务 JS 默认保持展开可读；需要压缩整份业务 JS 时设为 true
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      pagesDir: 'src/pages',
      format: true,
      hash: 'external',
      cleanUrls: false,
      files: async () => ({
        'robots.txt': 'User-agent: *\\nAllow: /\\n',
        'assets/search-index.json': JSON.stringify([]),
      }),
    }),
  ],
})`,
      },
      tip: {
        title: '注意事项',
        body: '未显式设置 Vite base 时，插件按页面目录深度自动生成相对路径（./ 和 ../）；显式配置 base 后统一切换为基于 base 的路径。index.html 中的 <link rel="icon">、全局 <link rel="stylesheet"> 以及 CSS 内的相对 url(...) 都会自动修正。',
      },
    },
    {
      id: 'batch-paths-contract',
      heading: '批量路由 .paths.{ts,js,json} 和静态文件端点',
      badge: 'Node.js 构建与开发',
      signature: {
        lang: 'ts',
        title: 'DynamicPagePathEntry 和 StaticFilesMap',
        content: `export interface DynamicPagePathEntry {
  params: Record<string, string>
  props?: Record<string, unknown>
  meta?: PageMeta
}

export type StaticFileValue =
  | string
  | Uint8Array
  | { content: string | Uint8Array; contentType?: string }

export type StaticFilesMap = Record<string, StaticFileValue>`,
      },
      paragraphs: [
        '当页面路径或文件名包含 `[param]`（如 `src/pages/docs/[slug].vue`）时，插件会在构建和开发期自动加载同目录的 `.paths.{ts,js,json}`。',
        '脚本模块需默认导出同步或异步函数，`.json` 文件直接导出数组，两者统一返回 `DynamicPagePathEntry[]`。',
        '静态 `.ts` 数据模块、`.paths.ts` 和 `src/pages/` 下的 `.ts` 文件端点都通过 Vite 8 原生单实例 `ModuleRunner`（`RunnableDevEnvironment.runner.import`）在 Node.js 中执行。执行过程不落盘临时文件，支持链式本地 `.ts` 导入、自定义 `resolve.alias`，并保留准确的 `import.meta.dirname` 和 `import.meta.url`。你可以在其中自由调用 `shiki`、`marked` 等任意 Node.js 内容库，且不会泄漏至浏览器产物。',
      ],
      table: {
        headers: ['方式或字段', '所属场景', '说明'],
        rows: [
          [
            'params',
            'DynamicPagePathEntry',
            '必填；与文件名中 [param] 对应的键值映射，用于拼接输出路径',
          ],
          ['props?', 'DynamicPagePathEntry', '传递给当前实例页面的静态 props'],
          [
            'meta?',
            'DynamicPagePathEntry',
            '覆盖页面内 definePageMeta 的标题、描述和自定义 <meta>',
          ],
          [
            'src/pages/rss.xml.ts',
            '单文件 .ts 端点',
            '默认导出 string、Uint8Array、{ content, contentType? } 或返回它们的函数，输出为 dist/rss.xml',
          ],
          [
            'src/pages/llms.ts',
            '多文件 .ts 端点',
            '默认导出 StaticFilesMap（或返回它的函数），一次产出多个静态文件；无默认导出的同目录辅助 .ts 模块会自动跳过',
          ],
          [
            'vueStatic({ files })',
            '插件虚拟文件选项',
            '在 vite.config.ts 中直接传入 StaticFilesMap 对象或回调，适合从配置或共享脚本动态生成文件',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：在 .paths.ts 中返回批量路由条目',
        content: `import type { DynamicPagePathEntry } from 'vite-plugin-vue-static'
import { docArticles } from '@/data/docs'

export default function loadDocPaths(): DynamicPagePathEntry[] {
  return docArticles.map((article) => ({
    params: { slug: article.slug },
    props: { article },
    meta: { title: \`\${article.title} · 文档\`, description: article.summary },
  }))
}`,
      },
    },
    {
      id: 'vite8-native-capabilities',
      heading: 'Vite 8 版本策略与原生能力清单',
      badge: 'vite >= 8.4.0',
      paragraphs: [
        '`vite-plugin-vue-static` 仅维护 **Vite 8** 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等后续 8.x 版本），不堆叠旧版兼容兜底逻辑。',
        '插件直接复用以下 6 项 Vite 8（Rolldown、Oxc 和 Lightning CSS）原生能力，减少重复解析并保持构建管线简洁：',
      ],
      table: {
        headers: ['Vite 8 原生能力', '插件内用途与收益'],
        rows: [
          [
            'Rolldown `output.codeSplitting.groups` 和 `OutputChunk.imports`',
            '拆分第三方 `vendor` 并在 `generateBundle` 零二次解析生成 `<link rel="modulepreload">` 与裸副作用 `vendor` 预筛选',
          ],
          [
            'Vite 顶层原生 Oxc `parseSync` 和 `minify`',
            '无 reviver 快速获取 AST 与 `res.module` / `res.errors` 元数据，并直接压缩第三方 `vendor` 产物',
          ],
          [
            'Rolldown 原生 Hook Filters',
            '在 `load` 和 `transform` 上通过 `filter: { id }` 于 Rust 侧短路过滤，跳过无关模块的 JS 回调开销',
          ],
          [
            '`OutputChunk.viteMetadata.importedCss`',
            '自动收集外部 `.ts` 模块和第三方 `vendor` 导入的 CSS，并按页面依赖补齐样式表',
          ],
          [
            'Environment API 单实例 `ModuleRunner`',
            '开发和构建期复用 `RunnableDevEnvironment.runner.import`，统一加载 `.paths.ts`、`.ts` 静态端点和静态数据模块',
          ],
          [
            '`preprocessCSS` 和 Lightning CSS',
            '原生复用 PostCSS 管线以及 `build.cssMinify`、`build.cssTarget` 和 `css.lightningcss` 配置',
          ],
        ],
      },
      tip: {
        title: '产物格式化：默认轻量排版，可按需接入 Oxfmt',
        body: 'HTML 和业务 JS 默认使用零依赖内置轻量排版器（format: true）。如需 Prettier 兼容风格且接近 30 倍提速的产物格式化，可在 format 回调中调用 oxfmt 的 format(`output.${parser}`, code, options)（详见文档指南“代码格式化”一章）。',
      },
    },
  ],
}
