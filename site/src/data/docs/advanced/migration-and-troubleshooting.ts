import type { DocEntry } from '../../doc-types'
import { troubleshootingDoc } from './troubleshooting.js'

export const migrationAndTroubleshootingDocs: DocEntry[] = [
  {
    slug: 'components',
    group: '架构与进阶',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    title: '零 VDOM 组件库接入与编写',
    summary:
      '直接使用官方零 VDOM 组件库 @vue-static-template/lulu，或按单根透传、CSS 设计令牌与原生 HTML5 规则封装自有 .vue 组件库。',
    sections: [
      {
        id: 'official-lulu-library',
        heading: '直接使用 @vue-static-template/lulu',
        paragraphs: [
          '如果你不想从零编写基础 UI 组件，可直接安装官方零 VDOM 组件库 `@vue-static-template/lulu`（无需安装 `vue`）。纯展示组件严格输出 0 B JS，交互组件编译为细粒度原生 DOM 绑定。',
          '全部 54 个导出组件、分类检索与在线交互演示均位于独立的 [LuLu UI 组件库](../lulu/index.html) 站点。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/index.vue',
          content: `<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuButton variant="primary" href="/docs/quick-start.html">开始使用</LuButton>
</template>`,
        },
      },
      {
        id: 'ecosystem-boundaries',
        heading: '生态兼容性速查',
        paragraphs: [
          "插件不劫持 `'vue'` 包，浏览器端也不包含虚拟 DOM。选型前只需判断依赖是否绑定 Vue 运行时：",
        ],
        table: {
          headers: ['依赖类型', '是否可用', '代表库 / 处理方式'],
          rows: [
            [
              '纯 JS 工具与无头库',
              '直接安装',
              '`@floating-ui/dom`、`dayjs`、`lodash-es`（自动拆入 `vendor/`）',
            ],
            ['原生 Web Components', '直接安装', 'Shoelace、Lit、自定义 Custom Elements'],
            ['源码分发 `.vue` 组件', '轻量化改造', 'shadcn-vue 风格源码组件，移除运行时依赖即可'],
            [
              '预编译 VDOM 组件库',
              '不能直接引入',
              'Element Plus、Ant Design Vue、Naive UI 等强依赖 `h()` 与 `Teleport`',
            ],
          ],
        },
      },
      {
        id: 'authoring-zero-vdom-library',
        heading: '编写自有零 VDOM 组件库',
        paragraphs: [
          '面向本框架封装团队内部 `.vue` 组件库时，遵循以下规范即可同时在 Vite 插件、`@vue-static-template/node` 开发和构建中保持单份响应式实例：',
        ],
        bullets: [
          "**响应式导入**：组件与 `.ts`/`.js` 组合式函数统一从 `@vue-static-template/core/reactivity`（或当前框架包）导入 `ref`、`computed`、`watch` 与 `type TemplateRef`，严禁 `from 'vue'`。",
          '**组件写法**：使用 Vue 3.5 Props 解构默认值（替代 `withDefaults`）、静态样式映射对象（替代 `cva`）和单根元素以支持原生属性与事件透传。',
          '**浮层与样式**：气泡与手风琴优先用 HTML5 `popover="auto"`、`details[name]` 与 `useId()`（0 B JS）；模态框用原生 `<dialog>` + `showModal()`；主题统一基于原生 CSS 变量 Token。',
          '**导出方式**：通过 `package.json` 的 `exports` 暴露 `.vue` 源文件与 `./tokens.css`，UnoCSS 会自动扫描构建期用到的 `node_modules` `.vue` 源文件。',
        ],
        code: {
          lang: 'vue',
          title: 'packages/ui/src/AcmeButton.vue（0 B JS）',
          content: `<script setup lang="ts">
const { variant = 'primary', href = '' } = defineProps<{
  variant?: 'primary' | 'outline'
  href?: string
}>()

const classMap = {
  primary: 'acme-btn acme-btn--primary',
  outline: 'acme-btn acme-btn--outline',
}
</script>

<template>
  <a v-if="href" :href="href" :class="classMap[variant]"><slot /></a>
  <button v-else type="button" :class="classMap[variant]"><slot /></button>
</template>`,
        },
      },
      {
        id: 'storybook-alias',
        heading: '在 Storybook 中预览（可选）',
        paragraphs: [
          '若团队同时使用 Storybook（真实 Vue 3 渲染器）开发组件库，可在 `.storybook/main.ts` 中用正则把框架主包及其 `./reactivity` 子路径精确映射回 `vue`；不要使用对象形式前缀匹配，以免误改写为不存在的 `vue/reactivity`。',
        ],
        code: {
          lang: 'ts',
          title: '.storybook/main.ts',
          content: `export default {
  async viteFinal(config) {
    config.resolve ??= {}
    const existing = Array.isArray(config.resolve.alias)
      ? config.resolve.alias
      : Object.entries(config.resolve.alias ?? {}).map(([find, replacement]) => ({
          find,
          replacement,
        }))
    config.resolve.alias = [
      { find: /^@vue-static-template\\/core(?:\\/reactivity)?$/, replacement: 'vue' },
      ...existing,
    ]
    return config
  },
}`,
        },
      },
    ],
  },
  troubleshootingDoc,
]
