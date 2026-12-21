import type { DocEntry } from '../../doc-types'

export const eslintDocs: DocEntry[] = [
  {
    slug: 'eslint',
    group: '迁移、工程化和排错',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: 'ESLint 校验',
    summary:
      '提供两种接入方式：推荐零 eslint-plugin-vue 依赖的 @vue-static-template/eslint-plugin 最小错误校验，或复用 eslint-plugin-vue 和 typescript-eslint。',
    sections: [
      {
        id: 'standalone-eslint-plugin',
        heading: '推荐：@vue-static-template/eslint-plugin（零 Vue 插件依赖）',
        badge: '开箱即用',
        paragraphs: [
          '如果你只想在编辑器和 CI 中第一时间捕获框架编译红线、外部编译期宏误导入和 `.vue` 基础错误，直接安装官方轻量的 `@vue-static-template/eslint-plugin` 即可。',
          '`vueStatic.configs.recommended` 是独立的最小错误校验预设，**不需要安装 `eslint-plugin-vue`**，底层直接复用编译器诊断（`checkSfc()`）和外部 `.ts`/`.js` 编译期宏导入检测，保证编辑器提示与 `vite build` 完全一致。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '安装 ESLint 和官方插件',
            content: 'pnpm add -D eslint @vue-static-template/eslint-plugin',
          },
          {
            lang: 'js',
            title: 'eslint.config.mjs（最小推荐配置）',
            content: `import vueStatic from '@vue-static-template/eslint-plugin'

export default [...vueStatic.configs.recommended]`,
          },
        ],
        tip: {
          title: '和 vue-static check 配合使用',
          body: '日常和 CI 还可直接运行 pnpm exec vue-static check（支持 --full 全量内存检查与 --format json 结构化输出），覆盖必填 Props、静态链接/资源和 strictStatic 门禁。',
        },
      },
      {
        id: 'install-eslint',
        heading: '备选：复用 eslint-plugin-vue 和 typescript-eslint',
        paragraphs: [
          '因为项目统一使用 `<script setup lang="ts">`，也可以直接沿用 Vue 官方生态的 `eslint-plugin-vue` 和 `typescript-eslint`。',
        ],
        code: {
          lang: 'bash',
          title: '安装 Vue 官方 ESLint 生态依赖',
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
          '框架的语法红线已经由编译器在构建和开发期强制拦截，使用 `eslint-plugin-vue` 时只需负责常规 JS、TS 和 Vue 基础错误检查。针对静态出包场景只需放开 4 条规则：',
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
]
