import type { ApiPageDoc } from '../types.js'

export const diagnosticsAndCliApiPage: ApiPageDoc = {
  slug: 'diagnostics-and-cli',
  group: 'Vite 插件与工具链',
  title: '诊断、CLI 与扩展接口',
  summary:
    '控制诊断级别与门禁规则，使用 vue-static check / inspect 命令行或 vite-plugin-vue-static/tools 编程式接口做站点校验与体积分析，以及编写自定义内容扩展。',
  importHint: "import { checkSite, inspectSite } from 'vite-plugin-vue-static/tools'",
  items: [
    {
      id: 'diagnostics-rules',
      name: 'diagnostics.rules',
      badge: '质量门禁',
      summary:
        '按错误码精细覆盖策略与审计诊断的严重级别，优先级高于便捷开关 `strictProps` 和 `strictStatic`。',
      signature: {
        lang: 'ts',
        title: '类型签名与优先级',
        content: `type DiagnosticSeverity = 'error' | 'warn' | 'off'

interface VueStaticDiagnosticsOptions {
  rules?: Record<string, DiagnosticSeverity>
}

// 生效优先级（由高到低）：
// 1. diagnostics.rules[code]
// 2. strictProps / strictStatic 便捷开关
// 3. 规则默认级别`,
      },
      details: [
        "`diagnostics.rules[code]` 永远优先生效，可将 `strictProps: true` 或 `strictStatic` 对应的错误码在本地临时降为 `'warn'` 或 `'off'`。",
        '`LARGE_IMAGE_ASSET`、`LARGE_PAGE_SCRIPT`、`BROKEN_STATIC_LINK`、`MISSING_STATIC_ASSET`、`LARGE_INLINE_DATA` 和 `BARE_SIDE_EFFECT_VENDOR` 统一由 `diagnostics.rules` 控制。',
        "`MISSING_IMAGE_DIMENSIONS` 与 `OVERSIZED_IMAGE_DIMENSIONS`（宽高超 `4096 px`）默认为 `'off'`，仅在显式配置为 `'warn'` 或 `'error'` 时执行扫描。",
        "`UNKNOWN_DIAGNOSTIC_RULE`（默认 `'warn'`）校验键名拼写并给出最接近的建议；内容扩展可通过 `ContentExtension.diagnosticCodes` 注册自定义规则码。",
      ],
      examples: [
        {
          lang: 'ts',
          title: 'CI 严格拦截、本地开发宽松告警',
          content: `vueStatic({
  strictProps: true,
  strictStatic: ['blog/**'],
  diagnostics: {
    rules: {
      STRICT_STATIC_VIOLATION: process.env.CI ? 'error' : 'warn',
      MISSING_IMAGE_DIMENSIONS: 'warn',
      LARGE_IMAGE_ASSET: 'warn',
    },
  },
})`,
        },
      ],
      seeAlso: [
        { label: '指南 · 常见问题与报错速查', path: 'framework/docs/troubleshooting.html' },
        { label: '指南 · Oxlint 外部宏检查', path: 'framework/docs/oxlint.html' },
      ],
    },
    {
      id: 'cli-check',
      name: 'vue-static check',
      badge: 'CLI',
      summary: '离线静态校验站点 SFC 语法、编译宏约束、路由冲突、必填 Props、站内死链和静态门禁。',
      signature: {
        lang: 'bash',
        title: '命令用法',
        content: `vue-static check [--root <dir>] [--config <file>] [--full] [-w | --watch] [--timings] [--format json] [-h | --help]`,
      },
      details: [
        '默认快速模式检查 SFC 语法、双向模板/脚本绑定和路由冲突，并自动生成 `.vue-static/routes.d.ts`。',
        '传入 `--full` 开启全量内存模式，额外执行 `.paths.*` 与静态数据模块，检查必填 Props、静态链接/资源、图片体积和 `strictStatic`。',
        '传入 `-w` / `--watch` 开启防抖增量监听（`--full --watch` 同步监听受支持的图片扩展名）。',
        '传入 `--format json` 时所有插件与 Vite 日志自动重定向至 `stderr`，保证 `stdout` 输出纯净 JSON；未注册 `vueStatic()` 时报告 `MISSING_VUE_STATIC_PLUGIN`。',
      ],
      tables: [
        {
          headers: ['参数', '说明'],
          rows: [
            ['`--root <dir>`', '项目根目录（默认为当前工作目录）'],
            ['`--config <file>`', '显式指定 Vite 配置文件路径'],
            ['`--full`', '执行全量内存路由与数据校验（必填 Props、死链、资源、`strictStatic`）'],
            ['`-w, --watch`', '监听文件变化防抖重跑检查'],
            ['`--timings`', '打印各检查阶段耗时'],
            ['`--format json`', '以结构化 JSON 输出至 `stdout`（日志隔离至 `stderr`）'],
            ['`-h, --help`', '显示命令帮助信息'],
          ],
        },
      ],
      seeAlso: [
        {
          label: 'checkSite() 编程式接口',
          path: 'framework/api/diagnostics-and-cli.html#check-site',
        },
        {
          label: '指南 · 快速上手与 verify 命令',
          path: 'framework/docs/quick-start.html#daily-workflow',
        },
      ],
    },
    {
      id: 'cli-inspect',
      name: 'vue-static inspect',
      badge: 'CLI',
      summary: '输出全站页面体积、组件响应式档位（0 B 静态 / 0 B 擦除 / 信号内核）及擦除回退原因。',
      signature: {
        lang: 'bash',
        title: '命令用法',
        content: `vue-static inspect [--root <dir>] [--config <file>] [--verbose] [--timings] [--format json] [-h | --help]`,
      },
      details: [
        '与开发期 `/__vue-static/` 面板和 `inspectSite()` 共用同一份底层分析数据。',
        '默认输出精简视图（含字节数、档位和回退原因），传入 `--verbose` 附带完整源码、编译产物和每页依赖明细。',
      ],
      tables: [
        {
          headers: ['参数', '说明'],
          rows: [
            ['`--root <dir>`', '项目根目录（默认为当前工作目录）'],
            ['`--config <file>`', '显式指定 Vite 配置文件路径'],
            ['`--verbose`', '在 `--format json` 中附带完整源码、编译产物和每页 `usedFiles`'],
            ['`--timings`', '打印各分析阶段耗时'],
            ['`--format json`', '以结构化 JSON 输出至 `stdout`（日志隔离至 `stderr`）'],
            ['`-h, --help`', '显示命令帮助信息'],
          ],
        },
      ],
      seeAlso: [
        {
          label: 'inspectSite() 编程式接口',
          path: 'framework/api/diagnostics-and-cli.html#inspect-site',
        },
      ],
    },
    {
      id: 'check-site',
      name: 'checkSite(options?)',
      badge: '工具 API',
      summary: '`vue-static check` 的 Node.js 编程式接口，用于自定义 CI 脚本或测试断言。',
      signature: {
        lang: 'ts',
        title: '类型签名（vite-plugin-vue-static/tools）',
        content: `function checkSite(options?: CheckSiteOptions): Promise<CheckSiteResult>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 CheckSiteOptions 与 CheckSiteResult',
        content: `interface CheckSiteOptions {
  root?: string
  configFile?: string | false
  full?: boolean
  pluginOptions?: VueStaticPluginOptions
  timings?: boolean
}

interface CheckSiteResult {
  ok: boolean
  mode: 'fast' | 'full'
  filesChecked: number
  routesChecked: number
  errorCount: number
  warningCount: number
  durationMs: number
  diagnostics: CompileDiagnostic[]
  timings?: BuildTimingsSummary
}`,
      },
      details: [
        '推荐从 `vite-plugin-vue-static/tools` 导入（主入口继续重导出以保持便捷）。',
        '未注册 `vueStatic()` 时会报告 `MISSING_VUE_STATIC_PLUGIN`；显式传入 `configFile: false` 或 `pluginOptions` 可绕过配置文件加载。',
      ],
    },
    {
      id: 'inspect-site',
      name: 'inspectSite(options?)',
      badge: '工具 API',
      summary: '`vue-static inspect` 的编程式接口，返回每页体积、响应式档位与组件擦除诊断数据。',
      signature: {
        lang: 'ts',
        title: '类型签名（vite-plugin-vue-static/tools）',
        content: `function inspectSite(options?: InspectSiteOptions): Promise<SiteInspection>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 InspectSiteOptions 与 BuildTimingsSummary',
        content: `interface InspectSiteOptions {
  root?: string
  configFile?: string | false
  pluginOptions?: VueStaticPluginOptions
  timings?: boolean
  includeCode?: boolean
}

interface PhaseTiming {
  phase: string
  durationMs: number
  count?: number
  detail?: string
}

interface BuildTimingsSummary {
  phases: PhaseTiming[]
  totalMs: number
}`,
      },
      details: [
        '默认 `includeCode: false` 省略组件完整源码与产物字符串，保留字节数、档位、`components[].reasons` 和 `erasedBindings`。',
        '传入 `includeCode: true` 时返回完整源码、编译产物和每页 `usedFiles` 依赖清单。',
      ],
    },
    {
      id: 'content-extension',
      name: 'ContentExtension',
      badge: '扩展契约',
      summary:
        '向 `vueStatic({ extensions })` 注册自定义页面格式（如 Markdown、AsciiDoc）的统一接口契约。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `interface ContentExtension {
  name: string
  extensions: readonly string[]
  diagnosticCodes?: readonly string[]
  configure?(ctx: ContentExtensionConfigContext): void
  runWithContext?<T>(ctx: ContentExtensionConfigContext, fn: () => T): T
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
      details: [
        '官方 `@vue-static-template/markdown` 即基于此接口实现。',
        '`diagnosticCodes` 声明扩展产出的自定义诊断码，供 `diagnostics.rules` 拼写校验识别；`getCacheDirs(root)` 返回缓存目录供开发服务器与 `check --watch` 自动忽略。',
      ],
      seeAlso: [
        { label: '@vue-static-template/markdown API', path: 'framework/api/markdown.html' },
      ],
    },
  ],
}
