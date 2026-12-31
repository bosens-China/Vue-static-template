import type { DocEntry } from '../../doc-types'

export const typescriptDocs: DocEntry[] = [
  {
    slug: 'typescript',
    group: '架构与进阶',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    title: 'TypeScript 和编辑器支持',
    summary:
      '通过 TypeScript 7.1 Content Mapper 与 client.d.ts，零 vue 依赖实现 .vue 模板、外部组件库和 href() 路由的原生类型检查。',
    sections: [
      {
        id: 'tsconfig',
        heading: '配置模板（TypeScript 7.1 Content Mapper）',
        paragraphs: [
          '在 `src/env.d.ts` 加入一行客户端类型引用，并在 `tsconfig.json` 顶层声明 `contentMappers` 与 `.vue-static/**/*.d.ts`。无需安装 `vue` 或 Volar，原生 `tsc` 即可检查 `.vue` `<script setup>`、`<template>` 表达式、泛型组件与 `href()` 路由。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/env.d.ts',
            content: '/// <reference types="vite-plugin-vue-static/client" />',
          },
          {
            lang: 'json',
            title: 'tsconfig.json',
            content: `{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "paths": { "@/*": ["./src/*"] },
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "allowImportingTsExtensions": true,
    "isolatedModules": true
  },
  "contentMappers": [{ "package": "vite-plugin-vue-static" }],
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", ".vue-static/**/*.d.ts"]
}`,
          },
        ],
        tip: {
          variant: 'default',
          title: '脱离 Vite 时的类型入口',
          body: '仅安装 `@vue-static-template/node` 或 `@vue-static-template/core` 时，分别引用 `@vue-static-template/node/client` 或 `@vue-static-template/core/client`。详见 [导入来源与 client.d.ts](../api/reactivity-utilities.html#imports-and-client-types)。',
        },
      },
      {
        id: 'typecheck-and-paths',
        heading: '常用命令与 --runExternalCode 说明',
        paragraphs: [
          '出于安全边界，TypeScript 7.1 默认不会自动执行 `tsconfig.json` 声明的第三方映射器；`--runExternalCode` 用于在受信任仓库中授权运行本地 `vite-plugin-vue-static` Content Mapper。把它收口到 `package.json` 脚本后，日常只需执行 `pnpm typecheck` 或 `pnpm verify`。',
          '批量静态路由统一用 `definePaths()` 包装默认导出，获得 `params`、`props` 与 `meta` 的完整类型检查。冷启动尚未生成 `.vue-static/routes.d.ts` 时，Content Mapper 会在内存中自动注入路由推导映射。',
        ],
        codes: [
          {
            lang: 'json',
            title: 'package.json',
            content: `{
  "scripts": {
    "typecheck": "tsc --noEmit --runExternalCode",
    "verify": "vue-static check --full && pnpm typecheck && oxlint && vite build"
  }
}`,
          },
          {
            lang: 'ts',
            title: 'src/pages/docs/[slug].paths.ts',
            content: `import { definePaths } from 'vite-plugin-vue-static'
import { docArticles } from '@/data/docs'

export default definePaths(() =>
  docArticles.map((article) => ({
    params: { slug: article.slug },
    props: { article },
    meta: { title: \`\${article.title} · 文档\`, description: article.summary },
  })),
)`,
          },
        ],
      },
      {
        id: 'auto-import-and-troubleshooting',
        heading: '可选自动导入与常见排错',
        paragraphs: [
          '4 个 Vue 3 原生宏（`defineProps`、`defineEmits`、`defineSlots`、`defineModel`）保持全局免导入；其余原语推荐从 `vite-plugin-vue-static` 显式导入，偏好省略导入时也可接入 `unplugin-auto-import`（不要把 4 个原生宏写入清单）。',
        ],
        table: {
          headers: ['常见问题', '原因与处理'],
          rows: [
            [
              '`UNSUPPORTED_VUE_IMPORT`',
              '`.vue` 内禁止从 `vue` 导入运行时符号（仅允许 `import type`），改为从 `vite-plugin-vue-static` 导入',
            ],
            [
              'CSS 副作用导入报 `TS2882`',
              '确认 `src/env.d.ts` 包含 `vite-plugin-vue-static/client`，且 `tsconfig.json` `include` 含 `.vue-static/**/*.d.ts`',
            ],
            [
              '旧版 TS 5 / Volar 团队使用 `vue-tsc`',
              '在 `devDependencies` 安装 `vue-tsc`、`vue`、`@vue/reactivity` 并锁定单份 `@vue/reactivity`，同时在 `.vscode/settings.json` 排除 `^vue$` 自动导入',
            ],
          ],
        },
      },
    ],
  },
]

export const formattingDocs: DocEntry[] = [
  {
    slug: 'formatting',
    group: '架构与进阶',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '代码格式化',
    summary: '区分源码格式化（Oxfmt）与构建产物排版（format 选项），毫秒级统一仓库与交付产物风格。',
    sections: [
      {
        id: 'source-formatting',
        heading: '源码格式化与产物排版分工',
        paragraphs: [
          '开发阶段推荐使用与 Vite 8 同源的 Rust 原生 **Oxfmt** 整理 `src/` 源码；构建输出的 `dist/` HTML 与业务 JS 默认由零依赖内置轻量排版器处理（`format: true`），二者互不干扰。',
        ],
        table: {
          headers: ['阶段', '工具 / 选项', '作用范围'],
          rows: [
            [
              '开发与提交期',
              'Oxfmt（`.oxfmtrc.json`）',
              '`src/` 下的 `.vue`、`.ts`、`.css`、`.json` 与 `.md`',
            ],
            [
              '构建输出期',
              '`vueStatic({ format })`',
              '`dist/` 中的 HTML 与业务 JS（CSS 默认由 Lightning CSS 压缩）',
            ],
          ],
        },
        codes: [
          {
            lang: 'json',
            title: '.oxfmtrc.json',
            content: `{
  "$schema": "./node_modules/oxfmt/configuration_schema.json",
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100
}`,
          },
          {
            lang: 'bash',
            title: 'commands',
            content: `pnpm add -D oxfmt
pnpm exec oxfmt --check .
pnpm exec oxfmt --write .`,
          },
        ],
      },
      {
        id: 'output-formatting',
        heading: '构建产物 format 选项与自定义回调',
        paragraphs: [
          '内置排版器按 2 空格整理 HTML 并原样保留 `<pre>`、`<script>` 与 `<style>` 内容；Node.js 与浏览器端入口共用同一实现。如需让 `dist/` 严格匹配仓库规则，可在 `format` 回调中接入 `oxfmt`。',
        ],
        table: {
          headers: ['format 取值', '行为说明'],
          rows: [
            ['`true`（默认）', '零依赖内置轻量排版器整理 HTML 与展开态业务 JS'],
            ['`false`', '跳过产物排版，追求最快构建速度'],
            [
              '`(code, parser) => string | Promise<string>`',
              "自定义排版回调（`parser` 为 `'html' | 'css' | 'js'`）",
            ],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { format as oxfmt } from 'oxfmt'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      format: async (code, parser) => {
        const { code: formatted } = await oxfmt(\`output.\${parser}\`, code, {
          semi: false,
          singleQuote: true,
        })
        return formatted
      },
    }),
  ],
})`,
        },
      },
    ],
  },
]
