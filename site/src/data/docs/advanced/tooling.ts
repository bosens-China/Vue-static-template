import type { DocEntry } from '../../doc-types'

export const toolingDocs: DocEntry[] = [
  {
    slug: 'typescript',
    group: '迁移、工程化和排错',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    title: 'TypeScript 和 Volar',
    summary:
      '配置 client.d.ts、显式导入、可选 unplugin-auto-import、tsconfig.json 和 Volar，让静态 SFC、静态资源和 .paths.ts 具备完整类型检查。',
    sections: [
      {
        id: 'client-types',
        heading: '客户端类型声明（src/env.d.ts）和显式导入',
        paragraphs: [
          'Vue 3 原生的 3 个编译器宏（`defineProps`、`defineEmits` 和 `defineSlots`）保持全局免导入。在 `src/env.d.ts` 中添加一行类型引用后，即使项目未安装 `vue`，VS Code（Volar）和 TypeScript 也能直接识别这 3 个全局宏，以及 `*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和图片、字体等常见静态资源模块。',
          "其余 8 个轻响应式原语（`ref`、`computed`、`watch`、`watchEffect`、`effect`、`isRef`、`unref` 和 `toValue`）与 3 个编译期专用宏（`useTemplateRef`、`useId` 和 `definePageMeta`）均由三层主包和 `@vue-static-template/core/browser` 直接导出（三个包的 `./reactivity` 子入口亦导出 8 个原语与 `TemplateRef` 等类型）。须在 `<script setup lang=\"ts\">` 中从当前安装包显式导入即可获得完整类型推导；本项目对齐 Vue 3 SFC 语法与 Volar、`eslint-plugin-vue` 和 Prettier 工具链，不劫持 `'vue'` 包——`.vue` 内从 `'vue'` 导入运行时符号会触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 允许），`.vue` 外交由 Vite 原生处理。仅 3 个编译期宏在 `.vue` 之外直接调用会抛出异常，8 个原语均可在 `.ts` 组合式函数与单测中直接运行。",
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/env.d.ts',
            content: '/// <reference types="vite-plugin-vue-static/client" />',
          },
          {
            lang: 'vue',
            title: '在 .vue 中显式导入原语和宏（3 个 Vue 原生宏免导入）',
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
          "在 `vite.config.ts` 中配置 `imports` 映射和 `dts: 'src/auto-imports.d.ts'`，即可在免手写导入的同时保留完整的 Volar 和 `tsc` 类型提示。如果项目启用了 ESLint 的 `no-undef` 规则，再开启 `eslintrc: { enabled: true }` 即可。",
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
            'ref',
            'computed',
            'watch',
            'watchEffect',
            'effect',
            'isRef',
            'unref',
            'toValue',
            'useTemplateRef',
            'useId',
            'definePageMeta',
          ],
        },
      ],
      dts: 'src/auto-imports.d.ts',
      // 若项目启用了 ESLint，可按需开启自动生成全局变量配置
      // eslintrc: { enabled: true },
    }),
    UnoCSS(),
    vueStatic(),
  ],
})`,
          },
        ],
        tip: {
          title: '不要把 defineProps 等 3 个宏写进 imports',
          body: 'defineProps、defineEmits 和 defineSlots 是 Vue 3 原生全局宏，Volar、eslint-plugin-vue 和 client.d.ts 已直接识别，不需要放入 unplugin-auto-import 清单。',
        },
      },
      {
        id: 'tsconfig',
        heading: '推荐的 tsconfig.json 配置',
        paragraphs: [
          '保持与 Vite 8 相同的 `Bundler` 模块解析模式，并开启 `strict` 和 `resolveJsonModule`，即可在 `.vue` 和 `.paths.ts` 中直接导入 `@/` 别名和本地 `.json` 数据。',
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
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    },
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue"]
}`,
        },
      },
      {
        id: 'typecheck-and-paths',
        heading: '类型检查和 .paths.ts 类型标注',
        paragraphs: [
          '编写批量静态路由文件时，可以从 `vite-plugin-vue-static` 导入 `DynamicPagePathEntry` 类型，约束 `params`、`props` 和 `meta` 字段结构。',
          '日常开发和 CI 中直接执行 `tsc --noEmit` 即可完成 `.ts`、`.paths.ts` 和 `.d.ts` 文件的类型校验（无需安装 `vue`）；如需额外校验 `.vue` 模板表达式，可在 `devDependencies` 中按需安装 `vue` 和 `vue-tsc` 并运行 `vue-tsc --noEmit`。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/docs/[slug].paths.ts：标注返回类型',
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
          {
            lang: 'bash',
            title: '运行类型检查',
            content: 'pnpm exec tsc -p tsconfig.json --noEmit',
          },
        ],
      },
    ],
  },
  {
    slug: 'eslint',
    group: '迁移、工程化和排错',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: 'ESLint 校验',
    summary:
      '一份可直接复制的克制版 ESLint 扁平配置：复用 eslint-plugin-vue 和 typescript-eslint，不与编译器重复维护语法红线。',
    sections: [
      {
        id: 'install-eslint',
        heading: '安装依赖',
        paragraphs: [
          '因为项目统一使用 `<script setup lang="ts">`，可以直接沿用 Vue 官方生态的 `eslint-plugin-vue` 和 `typescript-eslint`，不需要定制 ESLint 插件。',
        ],
        code: {
          lang: 'bash',
          title: '安装 ESLint 相关开发依赖',
          content: 'pnpm add -D eslint @eslint/js globals eslint-plugin-vue typescript-eslint',
        },
      },
      {
        id: 'eslint-config',
        heading: '直接复制可用的 eslint.config.mjs',
        paragraphs: [
          '在项目根目录新建 `eslint.config.mjs`，仅开启 `eslint-plugin-vue` 的 `flat/essential` 基础校验即可。',
          '采用默认显式导入后，Volar 和 `eslint-plugin-vue` 原生识别 `defineProps`、`defineEmits` 和 `defineSlots`，**零自定义全局变量**，只需传入 `globals.browser`。',
        ],
        code: {
          lang: 'js',
          title: 'eslint.config.mjs',
          content: `import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { parser: tseslint.parser },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/require-v-for-key': 'off',
      'vue/no-v-html': 'off',
      'vue/no-textarea-mustache': 'off',
    },
  },
)`,
        },
        tip: {
          title: '配合 unplugin-auto-import 使用时',
          body: '如果你在 vite.config.ts 中启用了 unplugin-auto-import 省略导入，只需开启该插件的 eslintrc: { enabled: true } 并在 eslint.config.mjs 中引入生成的全局变量文件，无需手工维护列表。',
        },
      },
      {
        id: 'rule-boundaries',
        heading: '为什么只关闭这 4 条规则',
        paragraphs: [
          '框架的语法红线已经由编译器在构建和开发期强制拦截，ESLint 只负责常规 JS、TS 和 Vue 基础错误检查。针对静态出包场景只需放开 4 条规则：',
        ],
        table: {
          headers: ['关闭的规则', '原因'],
          rows: [
            [
              '`vue/multi-word-component-names`',
              '约定路由里的 `index.vue`、`layout.vue` 和 `404.vue` 本身是单词文件名',
            ],
            [
              '`vue/require-v-for-key`',
              '静态 `v-for` 在构建期直接展开为真实 HTML，运行时不存在列表 Diff',
            ],
            [
              '`vue/no-v-html`',
              '编译期 Shiki 代码高亮或 Markdown 渲染结果需要通过 `v-html` 注入可信静态 HTML',
            ],
            [
              '`vue/no-textarea-mustache`',
              '静态模板可在 `<textarea>` 内直接输出编译期静态文本内容',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'formatting',
    group: '迁移、工程化和排错',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '代码格式化',
    summary:
      '分清源码格式化（Prettier）和构建产物排版（format 选项）两件事：开箱即用零依赖内置排版，也支持按需接入 Prettier 或 Oxfmt。',
    sections: [
      {
        id: 'source-formatting',
        heading: '源码格式化（Prettier 和提交钩子）',
        paragraphs: [
          '开发阶段对 `.vue`、`.ts`、`.css` 和 `.json` 源码的格式化，直接使用 Prettier 即可；配合 `simple-git-hooks` 和 `lint-staged` 可在提交前自动整理本次改动的源码。',
        ],
        compare: {
          left: {
            title: '源码格式化（开发与提交期）',
            badge: 'Prettier',
            tone: 'positive',
            items: [
              '作用对象：`src/` 下的 `.vue`、`.ts`、`.css` 和 `.json` 源码。',
              '运行方式：编辑器保存自动格式化 + `prettier --check .` 提交前校验。',
            ],
          },
          right: {
            title: '构建产物排版（构建期输出）',
            badge: 'format 选项',
            tone: 'positive',
            items: [
              '作用对象：`dist/` 中的 HTML 和业务 JS（默认内置零依赖轻量排版器）。',
              '定制方式：设为 `false` 关闭，或传入回调接入 Prettier / Oxfmt。',
            ],
          },
        },
        codes: [
          {
            lang: 'bash',
            title: '安装 Prettier',
            content: 'pnpm add -D prettier',
          },
          {
            lang: 'json',
            title: '.prettierrc',
            content: `{
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100
}`,
          },
          {
            lang: 'bash',
            title: '检查或格式化全仓源码',
            content: `pnpm exec prettier --check .
pnpm exec prettier --write .`,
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
              '团队要求产物严格符合 Prettier 或 Oxfmt 规则',
            ],
          ],
        },
      },
      {
        id: 'custom-formatter',
        heading: '通过 format 回调接入 Oxfmt 或 Prettier',
        paragraphs: [
          '产物默认由零依赖内置轻量排版器整理（`format: true`）。如果交付规范要求 `dist/` 产物与 Prettier 风格一致，推荐在 `format` 回调中接入 Rust 实现的 `oxfmt`（速度接近 Prettier 的 30 倍），也可以直接接入 `prettier`。',
          '业务 JS（含组件初始 props）默认因 `build.minify: false` 保持展开可读，需要压缩整份业务 JS 时可配置 `build: { minify: true }`。全部 CSS 默认经 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 时才以展开形式输出。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'vite.config.ts：用 Oxfmt 高速格式化构建产物（Prettier 兼容）',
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
          {
            lang: 'ts',
            title: 'vite.config.ts：用 Prettier 格式化构建产物',
            content: `import prettier from 'prettier'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

const parserMap = { html: 'html', css: 'css', js: 'babel' } as const

export default defineConfig({
  plugins: [
    vueStatic({
      format: async (code, parser) =>
        prettier.format(code, { parser: parserMap[parser], semi: false, singleQuote: true }),
    }),
  ],
})`,
          },
        ],
      },
    ],
  },
]
