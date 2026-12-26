import type { DocEntry } from '../../doc-types'

export const typescriptDocs: DocEntry[] = [
  {
    slug: 'typescript',
    group: '架构与进阶',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    title: 'TypeScript 和编辑器支持',
    summary:
      '配置 TypeScript 7.1 Content Mapper、client.d.ts、显式导入、可选 unplugin-auto-import 和 tsconfig.json，零 vue 依赖让静态 SFC、外部组件库和 .paths.ts 具备原生类型检查与编辑器提示。',
    sections: [
      {
        id: 'client-types',
        heading: '客户端类型声明（src/env.d.ts）和显式导入',
        paragraphs: [
          'Vue 3 原生的 4 个编译器宏（`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel`）保持全局免导入。在 `src/env.d.ts` 中添加一行类型引用后，即使项目未安装 `vue`，VS Code（Volar）和 TypeScript 也能直接识别这 4 个全局宏，以及 `*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和图片、字体等常见静态资源模块。',
          "其余轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`）与编译期专用宏（`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent` 和 `hydrateOn*`）均由三层主包和 `@vue-static-template/core/browser` 直接导出（三个包的 `./reactivity` 子入口亦导出轻响应式原语与 `TemplateRef` 等类型）。须在 `<script setup lang=\"ts\">` 中从当前安装包显式导入即可获得完整类型推导；本项目对齐 Vue 3 SFC 语法与 Volar、Oxlint 和 Oxfmt 工具链，不劫持 `'vue'` 包——`.vue` 内从 `'vue'` 导入运行时符号会触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 允许），`.vue` 外交由 Vite 原生处理。仅编译期专用宏在 `.vue` 之外直接调用会抛出异常，轻响应式原语均可在 `.ts` 组合式函数与单测中直接运行。",
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/env.d.ts',
            content: '/// <reference types="vite-plugin-vue-static/client" />',
          },
          {
            lang: 'vue',
            title: '在 .vue 中显式导入原语和宏（4 个 Vue 原生宏免导入）',
            content: `<script setup lang="ts">
import { computed, definePageMeta, ref } from 'vite-plugin-vue-static'

definePageMeta({ title: '计数器' })

const { start = 0 } = defineProps<{ start?: number }>()
const count = ref(start)
const double = computed(() => count.value * 2)
</script>`,
          },
        ],
        tip: {
          title: '脱离 Vite 时的类型入口',
          body: '仅安装 @vue-static-template/node 时，在 env.d.ts 中写 /// <reference types="@vue-static-template/node/client" />；仅安装 @vue-static-template/core 时，写 /// <reference types="@vue-static-template/core/client" />，并从对应包导入响应式原语与编译期宏。',
        },
      },
      {
        id: 'auto-import',
        heading: '可选：配合 unplugin-auto-import 自动导入',
        paragraphs: [
          '编译器在 `.vue` 文件内原生识别未导入的响应式原语和编译期宏。如果团队偏好省略导入语句，可以按需安装 `unplugin-auto-import` 自动生成全局类型声明。',
          "在 `vite.config.ts` 中配置 `imports` 映射和 `dts: 'src/auto-imports.d.ts'`，即可在免手写导入的同时保留完整的 Volar 和 `tsc` 类型提示。",
        ],
        codes: [
          {
            lang: 'bash',
            title: '安装 unplugin-auto-import',
            content: 'pnpm add -D unplugin-auto-import',
          },
          {
            lang: 'ts',
            title: 'vite.config.ts',
            content: `import AutoImport from 'unplugin-auto-import/vite'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    AutoImport({
      imports: [
        {
          'vite-plugin-vue-static': [
            'ref', 'shallowRef', 'computed', 'watch', 'watchEffect',
            'onWatcherCleanup', 'effect', 'nextTick', 'isRef', 'unref', 'toValue',
            'useTemplateRef', 'useId', 'usePage', 'href', 'definePageMeta',
            'defineAsyncComponent', 'hydrateOnVisible', 'hydrateOnIdle',
            'hydrateOnInteraction', 'hydrateOnMediaQuery',
          ],
        },
      ],
      dts: 'src/auto-imports.d.ts',
    }),
    UnoCSS(),
    vueStatic(),
  ],
})`,
          },
        ],
        tip: {
          title: '不要把 Vue 原生全局宏写进 imports',
          body: 'defineProps、defineEmits、defineSlots 和 defineModel 是 Vue 3 原生全局宏，Volar、Oxlint 和 client.d.ts 已直接识别，不需要放入 unplugin-auto-import 清单。',
        },
      },
      {
        id: 'tsconfig',
        heading: '推荐的 tsconfig.json 配置（TypeScript 7.1 Content Mapper）',
        paragraphs: [
          '保持与 Vite 8 相同的 `Bundler` 模块解析模式，开启 `strict`、`resolveJsonModule` 与 `allowImportingTsExtensions`（对齐 Vite 8 `configLoader: native` 下在 `vite.config.ts` 中显式导入 `./src/.../*.ts` 与 `with { type: \'json\' }`），并在顶层添加 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 与 `include` 中的 `.vue-static/**/*.d.ts`。',
          '接入 Content Mapper 后，无需安装 `vue` 或 Volar 即可直接使用原生 `tsc --noEmit --runExternalCode` 和支持 TS 7.1 的编辑器获得 `.vue` 模板类型检查、泛型组件（`<script setup lang="ts" generic="T">`）与外部零 VDOM `.vue` 组件库（如 `@vue-static-template/lulu`）的 Props/Emits 补全、`href()` 路由校验和实时容错提示。此外，生成的 `.vue-static/routes.d.ts` 会自动在顶部写入 `/// <reference types="vite-plugin-vue-static/client" />`，即使 `.vue` 仅包含 `import \'@/styles/prose.css\'` 等 CSS 副作用导入也不会在 TS 7.1 下触发 `TS2882`。',
        ],
        code: {
          lang: 'json',
          title: 'tsconfig.json',
          content: `{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "paths": {
      "@/*": ["./src/*"]
    },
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
      },
      {
        id: 'typecheck-and-paths',
        heading: '类型检查、--runExternalCode 说明和旧项目升级',
        paragraphs: [
          'Content Mapper 是 TypeScript 7.1 原生支持的内容映射协议：当 `tsc` 或编辑器读取 `.vue` 文件时，会将其交给项目本地安装的 `vite-plugin-vue-static` 实时映射为带源码位置映射的虚拟 TypeScript，从而在零 `vue` 和 Volar 依赖下完成 `.ts`、`.paths.ts`、`.vue` `<script setup>` 与 `<template>` 表达式、泛型组件以及外部 `node_modules` `.vue` 组件库（如 `@vue-static-template/lulu`）的全量类型检查。',
          '为什么命令里带 `--runExternalCode`？出于安全边界，TypeScript 7.1 默认不会自动执行 `tsconfig.json` 中声明的第三方映射器代码；`--runExternalCode` 是官方的显式安全授权开关，仅在受信任的仓库中使用，用于允许 `tsc` 运行当前项目已配置的本地 `vite-plugin-vue-static` Content Mapper。',
          '日常开发和 CI 中无需手动记忆该参数：将 `tsc --noEmit --runExternalCode` 写入 `package.json` 的 `typecheck` 脚本后，平时直接运行 `pnpm typecheck` 或 `pnpm verify`（脚手架已默认配好）即可。Content Mapper 会保留磁盘上已有的 `.vue-static/routes.d.ts`；在冷启动尚无该文件时于内存中自动注入 `VueStaticInferredRouteMap`，并在 `tsc --watch` 与编辑器中随路由文件增删实时更新。',
          '编写批量静态路由文件时，推荐使用 `definePaths()` 包装默认导出（也可传入 `Props` 和 `Params` 泛型），约束 `params`、`props` 和 `meta` 字段结构。',
        ],
        steps: [
          {
            title: '升级 TypeScript 与插件版本',
            badge: '升级第 1 步',
            description:
              '将开发依赖中的 `typescript` 升级至 `>= 7.1`（`pnpm add -D typescript@^7.1`），并确保 `vite-plugin-vue-static` 为最新主线版本。',
          },
          {
            title: '在 tsconfig.json 中启用 contentMappers',
            badge: '升级第 2 步',
            description:
              '在 `tsconfig.json` 顶层添加 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]`，并确认 `include` 包含 `src/**/*.vue` 和 `.vue-static/**/*.d.ts`。',
          },
          {
            title: '切换脚本并清理旧依赖',
            badge: '升级第 3 步',
            description:
              '将 `package.json` 中的 `typecheck` 脚本改为 `tsc --noEmit --runExternalCode`（日常执行 `pnpm typecheck` 或 `pnpm verify`），随后移除不再需要的 `vue-tsc`、`vue` 开发类型依赖及旧版 `vue-static typecheck` 调用。',
          },
        ],
        codes: [
          {
            lang: 'json',
            title:
              'package.json：把 --runExternalCode 收口到脚本，日常只跑 pnpm typecheck / verify',
            content: `{
  "scripts": {
    "typecheck": "tsc --noEmit --runExternalCode",
    "verify": "vue-static check --full && pnpm typecheck && oxlint && vite build"
  }
}`,
          },
          {
            lang: 'ts',
            title: 'src/pages/docs/[slug].paths.ts：使用 definePaths() 包装',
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
        tip: {
          title: '安全边界提醒',
          body: '--runExternalCode 只应在受信任的本地项目或自有 CI 中使用；切勿在未审查来源的第三方仓库中盲目开启该参数。',
        },
      },
      {
        id: 'optional-vue-tsc',
        heading: '可选回退：在旧版 Volar / TS 5 环境接入 vue-tsc',
        paragraphs: [
          '使用 TypeScript 7.1 Content Mapper 时无需安装 `vue` 或 Volar 即可在 CLI 与编辑器中直接获得 `.vue` 模板诊断和智能补全。如果团队仍在旧版 Volar（TS 5）编辑器环境中工作并希望使用 `vue-tsc`，可按需在 `devDependencies` 补充 `vue` 类型依赖。',
          '接入时需要注意三个要点：第一，必须同时在 `devDependencies` 安装 `vue`（或仅安装 `@vue/runtime-dom` 并在 `tsconfig.json` 设置 `"vueCompilerOptions": { "lib": "@vue/runtime-dom" }`），否则 `vue-tsc` 会把模板上下文静默退化为 `any`；第二，保持项目中仅存在单份 `@vue/reactivity`（必要时在 `tsconfig.json` `paths` 中显式锁定），避免两份 `RefSymbol` 导致模板中 `ref` 自动解包失效；第三，可在 `.vscode/settings.json` 中排除 `^vue$` 和 `^@vue/` 自动导入，防止编辑器优先推荐从 `vue` 导入。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '按需安装开发期类型依赖（不会进入 dist 生产产物）',
            content: 'pnpm add -D vue-tsc vue @vue/reactivity',
          },
          {
            lang: 'json',
            title: 'tsconfig.json（锁定单份 @vue/reactivity）',
            content: `{
  "compilerOptions": {
    "paths": {
      "@vue/reactivity": ["./node_modules/@vue/reactivity"]
    }
  }
}`,
          },
          {
            lang: 'json',
            title: '.vscode/settings.json（防止自动导入推荐 vue）',
            content: `{
  "typescript.preferences.autoImportSpecifierExcludeRegexes": ["^vue$", "^@vue/"],
  "typescript.preferences.autoImportFileExcludePatterns": [
    "**/node_modules/vue/**",
    "**/node_modules/.pnpm/vue@*/**",
    "**/node_modules/.pnpm/@vue+*/**"
  ]
}`,
          },
        ],
        tip: {
          title: '仅作用于开发期类型检查',
          body: '上述依赖仅参与 vue-tsc 检查，不会进入最终静态产物；.vue 中仍禁止从 vue 导入运行时符号（vue-static check 会在编译前直接拦截）。',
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
    summary:
      '分清源码格式化（Oxfmt）和构建产物排版（format 选项）两件事：开箱即用零依赖内置排版，也支持按需接入 Oxfmt 或自定义格式化回调。',
    sections: [
      {
        id: 'source-formatting',
        heading: '源码格式化（Oxfmt 和提交钩子）',
        paragraphs: [
          '开发阶段对 `.vue`、`.ts`、`.css`、`.json` 和 `.md` 源码的格式化，推荐使用与 Vite 8 / Oxc 同源的 Rust 原生 **Oxfmt**；配合 `simple-git-hooks` 和 `lint-staged` 可在提交前毫秒级整理本次改动的源码。',
        ],
        compare: {
          left: {
            title: '源码格式化（开发与提交期）',
            badge: 'Oxfmt',
            tone: 'positive',
            items: [
              '作用对象：`src/` 下的 `.vue`、`.ts`、`.css`、`.json` 和 `.md` 源码。',
              '运行方式：编辑器保存自动格式化 + `oxfmt --check .` 提交前校验。',
            ],
          },
          right: {
            title: '构建产物排版（构建期输出）',
            badge: 'format 选项',
            tone: 'positive',
            items: [
              '作用对象：`dist/` 中的 HTML 和业务 JS（默认内置零依赖轻量排版器）。',
              '定制方式：设为 `false` 关闭，或传入回调接入 Oxfmt 或自定义格式化器。',
            ],
          },
        },
        codes: [
          {
            lang: 'bash',
            title: '安装 Oxfmt',
            content: 'pnpm add -D oxfmt',
          },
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
            title: '检查或格式化全仓源码',
            content: `pnpm exec oxfmt --check .
pnpm exec oxfmt --write .`,
          },
        ],
      },
      {
        id: 'output-formatting',
        heading: '构建产物排版（内置轻量排版器）',
        paragraphs: [
          '不同于源码格式化，构建产物（`dist/` 中的 HTML 和业务 JS）默认由内置的**零依赖轻量排版器**处理（`format: true`）。',
          '内置排版器按 2 空格整理 HTML 缩进，并原样保护 `<pre>`、`<script>` 和 `<style>` 内部内容；业务 JS 保留源码风格和注释。Node.js 和浏览器端入口共用同一套实现，输出保持一致。',
          '如果更追求极限构建速度、不需要对产物排版，可以将 `format` 设为 `false`。',
        ],
        table: {
          headers: ['format 取值', '行为说明', '适用场景'],
          rows: [
            [
              'true（默认）',
              '使用零依赖内置轻量排版器整理 HTML 和业务 JS（以及 build.cssMinify: false 时带来源分段注释的 CSS）',
              '绝大多数站点交付和可读源码审查',
            ],
            ['false', '跳过产物排版，原样输出', '纯内部预览或下游自带格式化流水线'],
            [
              '(code, parser) => string | Promise<string>',
              "把每份产物交给自定义回调处理（parser 为 'html' | 'css' | 'js'）",
              '团队要求产物严格符合 Oxfmt 或自定义风格规则',
            ],
          ],
        },
      },
      {
        id: 'custom-formatter',
        heading: '通过 format 回调接入 Oxfmt',
        paragraphs: [
          '产物默认由零依赖内置轻量排版器整理（`format: true`）。如果交付规范要求 `dist/` 产物与仓库代码风格完全一致，推荐在 `format` 回调中接入 Rust 实现的 `oxfmt`。',
          '业务 JS（含组件初始 props）默认因 `build.minify: false` 保持展开可读，需要压缩整份业务 JS 时可配置 `build: { minify: true }`。全部 CSS 默认经 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 时才以展开形式输出。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'vite.config.ts：用 Oxfmt 高速格式化构建产物',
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
        ],
      },
    ],
  },
]
