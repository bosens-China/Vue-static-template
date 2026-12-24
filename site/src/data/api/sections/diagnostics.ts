import type { DocEntry } from '../../doc-types.js'

export const apiDiagnosticsDoc: DocEntry = {
  slug: 'diagnostics',
  group: '进阶按需',
  badgeClass:
    'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  title: '诊断策略、verify 工作流和 CLI',
  summary:
    '说明 diagnostics.rules 与 strictProps、strictStatic 的优先级，vue-static check、inspect 与脚手架 verify 脚本的分工，以及 Oxlint 的外部宏检查。',
  sections: [
    {
      id: 'diagnostics-precedence',
      heading: 'diagnostics.rules 的优先级',
      badge: '进阶按需',
      signature: {
        lang: 'ts',
        title: '诊断策略的三层优先级',
        content: `type DiagnosticSeverity = 'error' | 'warn' | 'off'

interface VueStaticDiagnosticsOptions {
  rules?: Record<string, DiagnosticSeverity>
}

// 优先级由高到低：
// 1. diagnostics.rules[code]            显式按错误码覆盖
// 2. strictProps / strictStatic         便捷开关
// 3. 诊断自带的默认级别`,
      },
      paragraphs: [
        '`strictProps: true` 与 `strictStatic` 是便捷开关，分别把 `MISSING_REQUIRED_PROP` 和 `STRICT_STATIC_VIOLATION` 升级为错误。当 `diagnostics.rules` 里为同一错误码给出了级别，**`diagnostics.rules` 永远优先**，包括把它设为 `warn` 或 `off`。',
        '`LARGE_IMAGE_ASSET`、`LARGE_PAGE_SCRIPT`、`BROKEN_STATIC_LINK`、`MISSING_STATIC_ASSET`、`LARGE_INLINE_DATA` 和 `BARE_SIDE_EFFECT_VENDOR` 没有便捷开关，只受 `diagnostics.rules` 与默认级别控制。',
        "`MISSING_IMAGE_DIMENSIONS` 与 `OVERSIZED_IMAGE_DIMENSIONS`（检测宽或高超过 `4096 px` 的本地图片）为**默认关闭（`'off'`）的可选规则**，仅在 `diagnostics.rules` 中显式设为 `'warn'` 或 `'error'` 时才会执行扫描，零默认构建开销。",
        "`UNKNOWN_DIAGNOSTIC_RULE`（默认 `'warn'`）在 `checkSite()` 和 `vite build` 中校验 `diagnostics.rules` 的键名：拼写接近内置错误码（如 `STRICT_STATIC_VIOLATON`）时给出最接近的修正建议，可通过 `UNKNOWN_DIAGNOSTIC_RULE: 'error'` 升级为错误；若站点注册了 `extensions`（自定义 `ContentExtension`），非内置拼写错误的自定义规则码会自动放行，避免误报。",
        "`MISSING_VUE_STATIC_PLUGIN`（默认 `'error'`）会在项目缺少 Vite 配置或未注册 `vueStatic()` 时直接中止 `vue-static check`、`typecheck` 和 `inspect`（运行 `check --typecheck` 时仅输出 1 条诊断不重复报错；编程式接口传入 `configFile: false` 或 `pluginOptions` 可按需绕过）。",
      ],
      table: {
        headers: ['配置组合', '`MISSING_REQUIRED_PROP` 的最终级别'],
        rows: [
          ['无配置', '`warn`（默认）'],
          ['`strictProps: true`', '`error`'],
          [
            '`strictProps: true` 且 `rules: { MISSING_REQUIRED_PROP: "warn" }`',
            '`warn`（`rules` 优先）',
          ],
          ['`strictProps: true` 且 `rules: { MISSING_REQUIRED_PROP: "off" }`', '`off`（不再检查）'],
        ],
      },
      code: {
        lang: 'ts',
        title: 'vite.config.ts：CI 严格、本地宽松',
        content: `vueStatic({
  strictProps: true,
  strictStatic: ['blog/**'],
  diagnostics: {
    rules: {
      // 本地调试时临时放宽，不必改动上面的开关
      STRICT_STATIC_VIOLATION: process.env.CI ? 'error' : 'warn',
      LARGE_IMAGE_ASSET: 'warn',
    },
  },
})`,
      },
    },
    {
      id: 'verify-workflow',
      heading: 'verify 工作流：dev、verify、build',
      badge: '脚手架内置',
      paragraphs: [
        '脚手架项目的 `package.json` 提供 3 条日常命令：`dev` 开发，`verify` 提交前验收，`build` 出包。`verify` 按顺序执行 `check`、`typecheck`、`lint` 和 `build`，其中 `check` 会先生成 `.vue-static/routes.d.ts`，让后面的 `typecheck` 能识别 `href()` 的路由类型。',
      ],
      table: {
        headers: ['命令', '作用', '什么时候跑'],
        rows: [
          [
            '`pnpm dev`',
            '开发服务器，热更新，内置结构化 `checkSfc()` 错误遮罩层与 `/__vue-static/` 编译面板',
            '日常开发',
          ],
          ['`pnpm verify`', '`check` → `typecheck` → `lint` → `build` 全链路', '提交前和 CI'],
          ['`pnpm build`', '仅生产出包（加 `VUE_STATIC_TIMINGS=1` 打印阶段耗时）', '部署'],
          [
            '`vue-static check [--full] [-w|--watch] [--timings] [--typecheck] [--format json]`',
            'SFC 语法、简写规范与（`--full`）批量路由、链接、资源和单页 `strictStatic` 检查；`-w` 监听文件防抖重跑，`--timings` 打印阶段耗时',
            '需要单独诊断或监听校验时',
          ],
          [
            '`tsc --noEmit --runExternalCode`',
            '通过 TypeScript 7.1 Content Mapper（`tsconfig.json` 配置 `contentMappers`）零 `vue`/Volar 原生检查 `.ts` 与 `.vue` 模板并支持编辑器 IntelliSense',
            '推荐类型检查与 CI 门禁',
          ],
          [
            '`vue-static typecheck [--format json]`',
            '已弃用兼容回退：通过影子 `.ts` 检查 `.vue` 模板（推荐改用原生 `tsc --noEmit --runExternalCode`）',
            '兼容旧版工作流',
          ],
          [
            '`vue-static inspect [--verbose] [--timings] [--format json]`',
            '页面体积、响应式档位和擦除原因；JSON 默认精简输出（省略源码、编译产物、usedFiles 和每页重复 reasons），`--verbose` 输出完整字段，`--timings` 附带阶段耗时表',
            '排查页面意外产出 JS',
          ],
        ],
      },
    },
    {
      id: 'oxlint-and-check',
      heading: 'Oxlint 与 vue-static check 协同',
      paragraphs: [
        '`.vue` 模板与脚本的双向静态诊断统一由 `@vue-static-template/core` 的 `checkSfc()` 与 `vue-static check` 承载（单一事实来源）；通用 JS、TS 和 `.vue` 脚本校验交给 Rust 原生 **Oxlint**，并在 `.oxlintrc.json` 中通过 `jsPlugins` 接入 `vite-plugin-vue-static/oxlint` 拦截非 `.vue` 模块误导入编译期专用宏。',
      ],
    },
  ],
}
