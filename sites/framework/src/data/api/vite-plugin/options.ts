import type { ApiPageDoc } from '../types.js'

export const vitePluginOptionsApiPage: ApiPageDoc = {
  slug: 'vite-plugin',
  group: 'Vite 插件与工具链',
  title: 'vueStatic() 插件配置',
  summary:
    '官方 Vite 8 插件主入口（peerDependencies: vite >= 8.4.0），负责 src/pages/ 目录路由、嵌套 layout.vue、静态资源重写、分层哈希和按需拆包。',
  importHint: "import { vueStatic } from 'vite-plugin-vue-static'",
  items: [
    {
      id: 'vue-static',
      name: 'vueStatic(options?)',
      badge: 'Vite 8 插件',
      keywords: 'i18n locales htmlLangs hreflang',
      summary:
        '创建并注册 Vue Static Template 的 Vite 8 插件实例，直接复用 Rolldown、Oxc 和 Lightning CSS 主流程。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function vueStatic(options?: VueStaticPluginOptions): Plugin`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 VueStaticPluginOptions 完整接口',
        content: `export type AssetHashStrategy = 'external' | 'all' | 'none'
export type BundleStrategy = 'auto' | 'readable' | 'compact'

export interface VueStaticDiagnosticsOptions {
  rules?: Record<string, 'error' | 'warn' | 'off'>
}

export interface VueStaticMetaDefaults {
  lang?: string
  titleTemplate?: string | ((title: string) => string)
}

export interface VueStaticI18nOptions {
  defaultLocale: string
  locales: readonly string[]
  prefixDefaultLocale?: boolean
  htmlLangs?: Partial<Record<string, string>>
  hreflang?: boolean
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
  i18n?: VueStaticI18nOptions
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
      details: [
        '产物静态资源目录直接遵循 Vite 原生 `build.assetsDir`（默认 `\'assets\'`）：Layout A 的 CSS、JS、vendor、图片字体与 `<link rel="modulepreload">` 统一落入 `<assetsDir>/{css,js,images,fonts}/`，适合多子站隔离资源目录并拼装到同一 `dist/`。',
        "生产构建默认输出带内容哈希的压缩产物（`hash: 'all'`、`minifyHtml: true`、Vite 8 原生 `build.minify` 与 Lightning CSS `build.cssMinify: true`）。如需输出非压缩、可读文件名的产物，可设置 `build: { minify: false, cssMinify: false }` 并配合 `vueStatic({ hash: 'external' /* 或 'none' */, minifyHtml: false })`。",
        'CSS 输出直接遵循 Vite 原生 `build.cssCodeSplit` 和 `build.cssMinify`（默认开启 Lightning CSS 压缩）：多页站提取公共前缀为 `common-[hash].css` 加各页 `pages/<page>-[hash].css`，每页仅 1～2 个 `<link>`；设 `cssCodeSplit: false` 合并为唯一 `style-[hash].css`。',
        '未配置 Vite `base` 时自动按目录深度输出相对路径（`./`、`../`）；显式设置 `base` 后统一基于 `base` 解析。',
        '若页面使用了 `@vue-static-template/use` 的 `defineStore(..., { persist, htmlAttrs })`，插件会仅向用到的页面 `<head>` 自动注入首屏防闪烁同步脚本（未使用的页面保持 0 B）。',
      ],
      tables: [
        {
          heading: '基础与构建输出',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`pagesDir?`',
              "`string`（默认 `'src/pages'`）",
              '约定式页面根目录（单页站点放置 `src/pages/index.vue`）',
            ],
            [
              '`format?`',
              '`boolean | CodeFormatter`（默认 `true`）',
              '关闭对应压缩（`minifyHtml: false`、`build.minify: false` 或 `build.cssMinify: false`）时整理输出；设 `false` 关闭，或传回调接入 Oxfmt / Prettier',
            ],
            [
              '`minifyHtml?`',
              '`boolean`（默认 `true`）',
              '生产构建启用零依赖安全 HTML 压缩（保护 `<pre>`、`<code>`、`<textarea>`、`<script>`、`<style>` 与内联空白）；设为 `false` 输出排版可读 HTML，dev 始终可读',
            ],
            [
              '`bundleStrategy?`',
              "`'auto' | 'readable' | 'compact'`（默认 `'auto'`）",
              "`'auto'` 跟随 Vite `build.minify`：默认压缩时采用 `'compact'` 合并单页内亚 KB 胶水块，设为 `minify: false` 时切回 `'readable'` 1:1 可读分块",
            ],
            [
              '`hash?`',
              "`'all' | 'external' | 'none'`（默认 `'all'`）",
              "`'all'` 对全部 CSS、JS 与媒体加哈希；`'external'` 仅为 `common`、`style`、`vendor`、图片和字体加哈希而保持页面 CSS 与业务 JS 可读名；`'none'` 完全无哈希",
            ],
            [
              '`imageDimensions?`',
              '`boolean`（默认 `false`）',
              '自动读取本地静态图片（PNG、JPEG、GIF、WebP、AVIF 和 SVG）头信息并补齐整数 `width`/`height` 防 CLS',
            ],
          ],
        },
        {
          heading: '路由、SEO 与扩展',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`cleanUrls?`',
              '`boolean`（默认 `false`）',
              '设为 `true` 时，非 `index` 和非 `404` 页面输出为 `<route>/index.html`',
            ],
            [
              '`navigation?`',
              '`boolean`（默认多页开启、单页关闭）',
              '控制多页 `120 ms` `@view-transition` 样式与原生 Speculation Rules 预渲染注入',
            ],
            [
              '`site?`',
              '`string`',
              "站点公开源地址（如 `'https://example.com'`），用于计算 `usePage().url`",
            ],
            [
              '`metaDefaults?`',
              '`VueStaticMetaDefaults`',
              '全站默认 `<html lang>` 与 `titleTemplate`（支持 `"%s - My Site"` 或回调函数）',
            ],
            [
              '`i18n?`',
              '`VueStaticI18nOptions`',
              '启用构建期多语言路由（`defaultLocale`、`locales`、`prefixDefaultLocale`、`htmlLangs` 和 `hreflang`），自动注入 `<html lang>`、`<link rel="alternate" hreflang>` 并收窄 `.vue-static/routes.d.ts` 语言联合类型',
            ],
            [
              '`writeRoutesDts?`',
              '`boolean`（默认 `true`）',
              '生成 `.vue-static/routes.d.ts` 提供 `href()` 类型检查，并注入 `vite-plugin-vue-static/client` 引用',
            ],
            [
              '`files?`',
              '`StaticFilesMap | (() => StaticFilesMap | Promise<StaticFilesMap>)`',
              '注册虚拟静态文件（如 `robots.txt`、`rss.xml`、`llms.txt`、`search-index.json`）',
            ],
            [
              '`extensions?`',
              '`readonly ContentExtension[]`',
              '接入官方或自定义内容页面扩展（如 `@vue-static-template/markdown` 的 `markdown()`）',
            ],
          ],
        },
        {
          heading: '质量门禁与诊断',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`strictProps?`',
              '`boolean`（默认 `false`）',
              '将批量路由漏传必填 prop 的 `MISSING_REQUIRED_PROP` 告警升级为错误中止',
            ],
            [
              '`strictStatic?`',
              '`boolean | readonly string[]`（默认 `false`）',
              '全站或按 glob 路径拦截意外产出客户端脚本的页面（`STRICT_STATIC_VIOLATION`）',
            ],
            [
              '`diagnostics?`',
              '`{ rules?: Record<string, DiagnosticSeverity> }`',
              "按错误码覆写诊断级别（`'error' | 'warn' | 'off'`），优先级高于 `strictProps` 和 `strictStatic`",
            ],
            [
              '`largeImageThreshold?`',
              '`number`（默认 `500 * 1024`）',
              '触发 `LARGE_IMAGE_ASSET` 告警的图片体积阈值（默认 500 KB）',
            ],
            [
              '`largePageScriptThreshold?`',
              '`number`（默认 `48 * 1024`）',
              '触发 `LARGE_PAGE_SCRIPT` 告警的页面或组件脚本字节阈值（默认 48 KB）',
            ],
            [
              '`onDiagnostic?`',
              '`(diagnostic: CompileDiagnostic) => void`',
              '产出结构化编译或构建诊断时触发的统一回调',
            ],
          ],
        },
        {
          heading: '开发与构建分析',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`devtools?`',
              '`boolean`（默认 `true`）',
              '开发期在 `<base>__vue-static/` 提供编译与擦除诊断面板及 `/api/inspect.json`；生产 0 B 注入',
            ],
            [
              '`reportStatic?`',
              '`boolean`（默认 `false`）',
              '构建时打印每页客户端 JS 与共享信号内核的页面 → 布局 → 子组件归因链路',
            ],
            [
              '`timings?`',
              '`boolean`（默认 `false`）',
              '在 `vite build` 末段打印各阶段耗时拆解表（也支持环境变量 `VUE_STATIC_TIMINGS=1`）',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: 'vite.config.ts：默认生产配置（全量哈希 + 压缩）',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    UnoCSS(),
    vueStatic({
      pagesDir: 'src/pages',
      site: 'https://example.com',
      metaDefaults: {
        lang: 'zh-CN',
        titleTemplate: '%s · My Site',
      },
      strictProps: true,
    }),
  ],
})`,
        },
        {
          lang: 'ts',
          title: 'vite.config.ts：切换为非压缩 + 可读文件名（适合后端或 JSP 模板交付）',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    minify: false,
    cssMinify: false,
  },
  plugins: [
    vueStatic({
      hash: 'none', // 或 'external'（仅公共 CSS/vendor/媒体带哈希）
      minifyHtml: false,
    }),
  ],
})`,
        },
      ],
      seeAlso: [
        { label: '指南 · Vite 8 构建、分层哈希与静态资源', path: 'framework/docs/vite-build.html' },
        {
          label: '指南 · 代码格式化（接入 Oxfmt / Prettier）',
          path: 'framework/docs/formatting.html',
        },
        { label: '批量路由与静态端点 API', path: 'framework/api/routing-and-endpoints.html' },
        { label: '诊断策略与 CLI API', path: 'framework/api/diagnostics-and-cli.html' },
      ],
    },
  ],
}
