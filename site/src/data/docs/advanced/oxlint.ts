import type { DocEntry } from '../../doc-types'

export const oxlintDocs: DocEntry[] = [
  {
    slug: 'oxlint',
    group: '架构与进阶',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: 'Oxlint 与 SFC 检查',
    summary:
      '采用 Rust 原生 Oxlint（搭配 vite-plugin-vue-static/oxlint）处理极速 JS / TS / Vue 脚本校验，由 vue-static check 负责完整的 .vue 模板与脚本双向静态校验。',
    sections: [
      {
        id: 'oxlint-and-check',
        heading: '毫秒级双层检查：Oxlint + vue-static check',
        badge: '推荐',
        paragraphs: [
          '框架采用与 Vite 8 / Oxc 同源的 Rust 原生 **Oxlint** 替代传统 ESLint，毫秒级完成全仓 JS、TS 与 `.vue` `<script>` 校验；完整的 `.vue` `<template>` ↔ `<script setup>` 双向检查（未声明标识符、未导入组件、`usePage()` 合法字段、`useTemplateRef` 核对、未使用导入、必填 Props、死链与 `strictStatic`）统一由 `vue-static check --full` 承载。',
          '如需在 Oxlint 中同时拦截非 `.vue` 模块误导入编译期专用宏（如 `usePage`、`href`），可直接通过 `jsPlugins` 引入 `vite-plugin-vue-static/oxlint`，零额外依赖包。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '安装 Oxlint 与 Oxfmt',
            content: 'pnpm add -D oxlint oxfmt',
          },
          {
            lang: 'json',
            title: '.oxlintrc.json（推荐配置）',
            content: `{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "vue"],
  "categories": {
    "correctness": "error"
  },
  "env": {
    "builtin": true,
    "browser": true
  },
  "ignorePatterns": ["dist/**", "node_modules/**", ".vue-static/**"],
  "rules": {
    "typescript/no-explicit-any": "error",
    "no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }]
  },
  "overrides": [
    {
      "files": ["src/**/*.{ts,mts,js,mjs}"],
      "jsPlugins": [
        {
          "name": "vue-static",
          "specifier": "vite-plugin-vue-static/oxlint"
        }
      ],
      "rules": {
        "vue-static/no-external-compile-macro": "error"
      }
    }
  ]
}`,
          },
        ],
        tip: {
          title: '和 vue-static check / typecheck 配合使用',
          body: '日常开发与 CI 按职责分层运行 vue-static check --full（模板双向校验与死链）、vue-static typecheck（.ts 与 .vue 模板 TS 类型检查）和 oxlint .（JS/TS/Script 语法与外部编译宏防护），也可运行 vue-static check --full --typecheck 一次串联模板与类型检查。',
        },
      },
      {
        id: 'oxfmt-config',
        heading: '配套 Rust 格式化：Oxfmt',
        paragraphs: [
          '仓库同步使用 Rust 原生 **Oxfmt** 替代 Prettier，支持 `.ts`、`.js`、`.vue`、`.css`、`.html`、`.json` 与 `.md`，数百个文件仅需十几毫秒完成校验与排版。',
        ],
        code: {
          lang: 'json',
          title: '.oxfmtrc.json',
          content: `{
  "$schema": "./node_modules/oxfmt/configuration_schema.json",
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "sortPackageJson": false
}`,
        },
      },
    ],
  },
]
