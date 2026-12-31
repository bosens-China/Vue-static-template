import type { DocEntry } from '../../doc-types'

export const oxlintDocs: DocEntry[] = [
  {
    slug: 'oxlint',
    group: '架构与进阶',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: 'Oxlint 与 SFC 检查',
    summary:
      '用 Rust 原生 Oxlint（搭配 vite-plugin-vue-static/oxlint）完成极速脚本检查，用 vue-static check 负责完整的 .vue 模板双向校验。',
    sections: [
      {
        id: 'oxlint-and-check',
        heading: '最小 .oxlintrc.json 配置与外部宏防护',
        paragraphs: [
          '在项目根目录创建 `.oxlintrc.json`，开启 `typescript` 和 `vue` 插件，并通过 `jsPlugins` 引入内置规则 `vite-plugin-vue-static/oxlint`，拦截普通 `.ts` / `.js` 模块误导入编译期专用宏（如 `usePage`、`href`、`definePageMeta`）。',
          '`.vue` 模板与脚本双向校验（未声明标识符、未导入组件、`useTemplateRef` 核对、必填 Props、死链与 `strictStatic`）统一由 `vue-static check --full` 承载，无需重型 ESLint 模板解析器。',
        ],
        codes: [
          {
            lang: 'json',
            title: '.oxlintrc.json',
            content: `{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "vue"],
  "categories": { "correctness": "error" },
  "env": { "builtin": true, "browser": true },
  "ignorePatterns": ["dist/**", "node_modules/**", ".vue-static/**"],
  "rules": {
    "typescript/no-explicit-any": "error",
    "no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }]
  },
  "overrides": [
    {
      "files": ["src/**/*.{ts,mts,js,mjs}"],
      "jsPlugins": [{ "name": "vue-static", "specifier": "vite-plugin-vue-static/oxlint" }],
      "rules": { "vue-static/no-external-compile-macro": "error" }
    }
  ]
}`,
          },
          {
            lang: 'bash',
            title: 'commands',
            content: `pnpm add -D oxlint
pnpm exec oxlint .
pnpm exec vue-static check --full`,
          },
        ],
        tip: {
          variant: 'default',
          title: '三层静态校验分工',
          body: '日常运行 `pnpm verify` 即可串起 `vue-static check --full`（模板与路由）、`tsc --noEmit --runExternalCode`（类型）和 `oxlint .`（JS/TS 语法与外部编译宏防护）。详见 [诊断与 CLI API](../api/diagnostics-and-cli.html)。',
        },
      },
    ],
  },
]
