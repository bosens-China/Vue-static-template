import type { DocEntry } from '../doc-types'
import { vitePluginExtraSections } from './sections/vite-plugin-extra.js'

export const vitePluginApiDoc: DocEntry = {
  slug: 'vite-plugin',
  group: '日常开发核心',
  badgeClass:
    'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  title: 'vite-plugin-vue-static',
  summary:
    '官方 Vite 8 插件，负责 src/pages/ 路由、嵌套 layout.vue、批量 .paths.{ts,js,json}、全局 CSS、共享样式与静态资源导入、CSS url() 重写、UnoCSS 和第三方 npm 拆包。支持 bundleStrategy（auto/readable/compact）自动碎块合并、minifyHtml 安全 HTML 压缩、Lightning CSS 压缩与分层哈希，并导出轻响应式原语、编译期宏、.ts 静态端点和 files 虚拟文件能力。',
  sections: [
    {
      id: 'plugin-options',
      heading: 'vueStatic(options?)',
      badge: 'Vite 8 Plugin',
      signature: {
        lang: 'ts',
        title: 'vite-plugin-vue-static',
        content: `export function vueStatic(options?: VueStaticPluginOptions): Plugin

export type AssetHashStrategy = 'external' | 'all' | 'none'
export type BundleStrategy = 'auto' | 'readable' | 'compact'

export type StaticFileValue =
  | string
  | Uint8Array
  | { content: string | Uint8Array; contentType?: string }

export type StaticFilesMap = Record<string, StaticFileValue>

export interface VueStaticDiagnosticsOptions {
  rules?: Record<string, DiagnosticSeverity>
}

export interface VueStaticMetaDefaults {
  lang?: string
  titleTemplate?: string | ((title: string) => string)
}

export interface VueStaticPluginOptions {
  pagesDir?: string
  format?: FormatOption
  minifyHtml?: boolean
  bundleStrategy?: BundleStrategy
  hash?: AssetHashStrategy
  navigation?: boolean
  cleanUrls?: boolean
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  site?: string
  metaDefaults?: VueStaticMetaDefaults
  writeRoutesDts?: boolean
  extensions?: readonly ContentExtension[]
  strictProps?: boolean
  strictStatic?: boolean | readonly string[]
  reportStatic?: boolean
  diagnostics?: VueStaticDiagnosticsOptions
  imageDimensions?: boolean
  largeImageThreshold?: number
  largePageScriptThreshold?: number
  devtools?: boolean
  onDiagnostic?: (diagnostic: CompileDiagnostic) => void
  timings?: boolean
}`,
      },
      paragraphs: [
        '推荐使用具名导入 `import { vueStatic } from \'vite-plugin-vue-static\'` 和配置类型 `VueStaticPluginOptions`。插件仅维护 Vite 8 主线（`peerDependencies: { "vite": "^8.4.0" }`），构建期直接接入 Vite 8（Rolldown、Oxc 和 Lightning CSS）主流程。',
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
            'minifyHtml?',
            'boolean（默认 false）',
            '设为 true 时，生产构建改用内置零依赖安全 HTML 压缩器（基于 htmlparser2 折叠块级空白并原样保护 <pre>、<code>、<textarea>、<script>、<style>、SVG <text> 与内联间距，并压缩 speculationrules JSON）；dev 服务器始终保持未压缩可读',
          ],
          [
            'bundleStrategy?',
            "'auto' | 'readable' | 'compact'（默认 'auto'）",
            "'auto' 跟随 Vite build.minify 自动切换：默认未压缩时采用 'readable' 保留独立可读分块，开启 build.minify: true 时自动切换为 'compact'，允许 Rolldown 将单页内的亚 KB 组件胶水合并进页面入口（仍保持纯静态页 0 B JS 与跨页公共块去重）；显式传 'readable' 或 'compact' 可覆盖默认行为",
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
          ['site?', 'string', "站点公开源地址（如 'https://example.com'），用于计算 usePage().url"],
          [
            'metaDefaults?',
            'VueStaticMetaDefaults',
            '全站默认 SEO 配置（lang 与 titleTemplate，如 "%s - My Blog" 或回调函数）',
          ],
          [
            'writeRoutesDts?',
            'boolean（默认 true）',
            '自动生成 <root>/.vue-static/routes.d.ts，为 href() 提供路由和参数类型检查，并在顶部自动注入 /// <reference types="vite-plugin-vue-static/client" /> 消除 TS 7.1 下 CSS 副作用导入的 TS2882 报错',
          ],
          [
            'extensions?',
            'readonly ContentExtension[]',
            '接入官方或自定义内容页面扩展（如 @vue-static-template/markdown 的 markdown()）',
          ],
          [
            'strictProps?',
            'boolean（默认 false）',
            '设为 true 时，批量路由 .paths.* 漏传 defineProps 必填字段由 [MISSING_REQUIRED_PROP] 告警升级为直接报错中止（0、false、"" 和 null 视为已有效传参）；若 diagnostics.rules 为同一错误码指定了级别，以 rules 为准',
          ],
          [
            'strictStatic?',
            'boolean | readonly string[]（默认 false）',
            '设为 true 或路径 glob 列表（如 ["blog/**", "about.html"]）时，匹配页面若产出编译客户端 JS 或页面正文可执行 <script> 即触发 [STRICT_STATIC_VIOLATION] 报错拦截（自动忽略 speculationrules 等非执行脚本及 index.html 壳层手写内联脚本，且与 vue-static check --full 口径一致）；diagnostics.rules.STRICT_STATIC_VIOLATION 优先于该开关',
          ],
          [
            'reportStatic?',
            'boolean（默认 false）',
            '构建时打印每页客户端 JS 与共享 reactivity 内核的页面 -> layout.vue -> 子组件归因链路',
          ],
          [
            'diagnostics?',
            'VueStaticDiagnosticsOptions',
            "按错误码覆写策略与审计诊断级别（'error' | 'warn' | 'off'）；rules[code] 的优先级高于 strictProps 和 strictStatic，详见「诊断策略、verify 工作流和 CLI」",
          ],
          [
            'imageDimensions?',
            'boolean（默认 false）',
            '开启后通过零依赖纯 JS 图片头解析（PNG、JPEG/EXIF、GIF、WebP、AVIF 和 SVG）为 .vue 静态 <img> 与 Markdown 本地图片自动补齐整数 width 和 height，避免布局抖动（CLS）',
          ],
          [
            'largeImageThreshold?',
            'number（默认 500 * 1024）',
            '触发 [LARGE_IMAGE_ASSET] 告警的图片字节阈值（默认 500 KB）',
          ],
          [
            'largePageScriptThreshold?',
            'number（默认 48 * 1024）',
            '页面入口脚本、本地 utils/composables 闭包或单个组件脚本触发 [LARGE_PAGE_SCRIPT] 告警的字节阈值（默认 48 KB）',
          ],
          [
            'devtools?',
            'boolean（默认 true）',
            '开发期在 <base>__vue-static/ 提供编译与擦除诊断面板及 /api/inspect.json；生产构建 0 B 注入',
          ],
          [
            'timings?',
            'boolean（默认 false）',
            '在 vite build 末段打印各构建阶段耗时拆解表；也可通过环境变量 VUE_STATIC_TIMINGS=1 开启',
          ],
          [
            'onDiagnostic?',
            '(diagnostic: CompileDiagnostic) => void',
            '每当产出结构化编译或构建诊断时触发的统一回调',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：完整的 vite.config.ts 配置（含 Vite 8 native configLoader 与 files()）',
        content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
// Vite 8 configLoader: native 要求本地 .ts 写显式扩展名，JSON 带 with { type: 'json' }
import siteMeta from './src/data/site-meta.json' with { type: 'json' }
import { buildRssXml, buildSearchIndex } from './src/data/endpoints.ts'

export default defineConfig({
  // 语法兼容目标、CSS 合并策略与压缩选项均直接走 Vite 8 原生配置
  build: {
    // target: 'es2020',
    // cssCodeSplit: false,
    // cssMinify: false,
    // minify: true,
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      pagesDir: 'src/pages',
      format: true,
      minifyHtml: false, // 生产紧凑交付可设为 true
      bundleStrategy: 'auto', // 默认 'auto'（build.minify: true 时自动 'compact'），可显式设 'readable' | 'compact'
      hash: 'external',
      cleanUrls: false,
      files: async () => ({
        'robots.txt': 'User-agent: *\\nAllow: /\\n',
        'rss.xml': buildRssXml(siteMeta),
        'assets/search-index.json': JSON.stringify(await buildSearchIndex()),
      }),
    }),
  ],
})`,
      },
      tip: {
        title: '注意事项',
        body: '未显式设置 Vite base 时，插件按页面目录深度自动生成相对路径（./ 和 ../）；显式配置 base 后统一切换为基于 base 的路径。index.html 中的 <link rel="icon">、全局 <link rel="stylesheet"> 以及 CSS 内的相对 url(...) 都会自动修正。当页面使用 @vue-static-template/use 的 defineStore(..., { persist: \'local\' | \'session\', htmlAttrs }) 时，插件还会在开发与构建期自动向对应页面 <head> 注入防闪烁同步脚本（未使用的页面保持 0 B）。',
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
    ...vitePluginExtraSections,
  ],
}
