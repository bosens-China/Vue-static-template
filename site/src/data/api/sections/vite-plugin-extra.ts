import type { DocSection } from '../../doc-types'

export const vitePluginExtraSections: DocSection[] = [
  {
    id: 'plugin-helpers',
    heading: 'definePaths()、checkSite()、typecheckSite()、inspectSite() 和 ContentExtension',
    badge: '类型安全路由和检查',
    signature: {
      lang: 'ts',
      title: 'vite-plugin-vue-static 新增导出',
      content: `export interface TypedDynamicPagePathEntry<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
> {
  params: Params
  props: Props
  meta?: PageMeta
}

export function definePaths<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
>(paths: PagePathsLoader<Props, Params>): PagePathsLoader<Props, Params>

export interface PhaseTiming {
  phase: string
  durationMs: number
  count?: number
  detail?: string
}

export interface BuildTimingsSummary {
  phases: PhaseTiming[]
  totalMs: number
}

export interface CheckSiteOptions {
  root?: string
  configFile?: string | false
  full?: boolean
  pluginOptions?: VueStaticPluginOptions
  timings?: boolean
}

export interface CheckSiteResult {
  ok: boolean
  mode: 'fast' | 'full'
  filesChecked: number
  routesChecked: number
  errorCount: number
  warningCount: number
  durationMs: number
  diagnostics: CompileDiagnostic[]
  timings?: BuildTimingsSummary
}

export function checkSite(options?: CheckSiteOptions): Promise<CheckSiteResult>

export interface TypecheckSiteOptions {
  root?: string
  configFile?: string | false
  pluginOptions?: VueStaticPluginOptions
}

export interface TypecheckSiteResult {
  ok: boolean
  filesChecked: number
  vueFilesChecked: number
  errorCount: number
  durationMs: number
  diagnostics: CompileDiagnostic[]
}

export function typecheckSite(options?: TypecheckSiteOptions): Promise<TypecheckSiteResult>

export interface InspectSiteOptions {
  root?: string
  configFile?: string | false
  pluginOptions?: VueStaticPluginOptions
  timings?: boolean
  includeCode?: boolean
}

export function inspectSite(options?: InspectSiteOptions): Promise<SiteInspection>

export interface ContentExtension {
  name: string
  extensions: readonly string[]
  diagnosticCodes?: readonly string[]
  configure?(ctx: ContentExtensionConfigContext): void
  inspectPage?(ctx: {
    filePath: string
    source: string
    root: string
    pagesRoot: string
  }): ContentPageInspection
  transformPage(
    ctx: ContentTransformContext,
  ): Promise<ContentTransformResult> | ContentTransformResult
  getCacheDirs?(root: string): readonly string[]
}`,
    },
    paragraphs: [
      '`definePaths<Props, Params>()` 为 `[param].paths.ts` 提供类型安全包装，`Props` 泛型约束为 `extends object`，可直接传入普通 TS `interface` 并与对应 `[param].vue` 共享，兼顾 `tsc`/Volar 和 `strictProps` 校验。',
      '`checkSite()`、`inspectSite()` 与（已弃用的）`typecheckSite()` 推荐从独立子入口 `vite-plugin-vue-static/tools` 导入（主入口继续兼容重导出，避免把 Node 工具面与 `.vue` 运行时宏混在一起）。`checkSite()` 支持快速模式（SFC 语法、宏约束、路由冲突）和 `full: true` 全量内存模式（额外执行 `.paths.*` 与静态数据模块，检查必填 Props、静态链接/资源和 `strictStatic`），传入 `timings: true` 时在返回值中附带 `timings` 阶段耗时。CLI 额外支持 `-w` / `--watch` 防抖增量重跑和 `--timings`（同时兼容 `--format json`）。',
      '`inspectSite()` 是 `vue-static inspect` CLI 的编程式接口，同样接受 `timings: true`（打印或附带 `timings` 阶段耗时）和 `includeCode?: boolean`。默认 `includeCode: false` 保持精简输出，省略 `components[].source/html/js/css`、`pages[].usedFiles` 和 `pages[].runtimeAttributions[].reasons`（保留字节数、档位、`components[].reasons` 和 `erasedBindings`）；传入 `includeCode: true` 或 CLI `--verbose` 时返回完整源码、编译产物与每页依赖明细。`vite build` 可通过 `vueStatic({ timings: true })` 或 `VUE_STATIC_TIMINGS=1` 开启阶段耗时表。',
      '`typecheckSite()`（及 `vue-static typecheck` CLI）现已标记 `@deprecated`，保留作兼容回退；推荐在 `tsconfig.json` 中配置 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 并运行原生 TypeScript 7.1 `tsc --noEmit --runExternalCode`（零 `vue`/Volar 依赖，同步支持编辑器实时诊断与补全）。`checkSite()`、`typecheckSite()` 和 `inspectSite()` 在未注册 `vueStatic()` 插件时均会报告 `MISSING_VUE_STATIC_PLUGIN`（编程式调用显式传入 `configFile: false` 或 `pluginOptions` 除外）。',
      '`ContentExtension` 是扩展内容页面格式的统一契约；官方 `@vue-static-template/markdown` 即通过此接口接入。可选的 `diagnosticCodes` 用于声明扩展产出的诊断码以便 `diagnostics.rules` 校验识别，`getCacheDirs(root)` 返回扩展写入的缓存目录列表以供 `check --watch` 与开发监听自动忽略。',
    ],
    code: {
      lang: 'ts',
      title: '示例：使用 definePaths() 编写类型安全的批量路由',
      content: `import { definePaths } from 'vite-plugin-vue-static'
import type { ArticleProps } from '@/data/types'

export default definePaths<ArticleProps, { slug: string }>(async () => {
  return [
    {
      params: { slug: 'hello' },
      props: { title: '你好世界', body: '内容' },
      meta: { description: '第一篇文章' },
    },
  ]
})`,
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
      body: 'HTML 和业务 JS 默认使用零依赖内置轻量排版器（format: true）。如需自定义产物格式化风格，可在 format 回调中调用 oxfmt 的 format(`output.${parser}`, code, options)（详见文档指南“代码格式化”一章）。',
    },
  },
]
