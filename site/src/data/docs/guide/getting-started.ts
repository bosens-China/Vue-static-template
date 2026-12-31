import type { DocEntry } from '../../doc-types'

export const gettingStartedDocs: DocEntry[] = [
  {
    slug: 'introduction',
    group: '快速开始',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '设计初衷和选包指南',
    summary:
      '用 Vue 3 单文件组件编写页面，编译期直接输出原生 HTML、CSS 和按需细粒度 JS。先建立心智模型，再选对要安装的包。',
    sections: [
      {
        id: 'why-static-compiler',
        heading: '什么是 Vue Static Template',
        paragraphs: [
          'Vue Static Template 是面向静态出包（SSG）的 Vue 3 SFC 编译器。开发期照常编写熟悉的 `<script setup lang="ts">`、`<template>` 和 `<style scoped>`，构建期直接展开为干净、无水合注释（`<!--[-->`）的原生网页。',
          '纯展示页面输出 **0 B JavaScript**；局部标量交互保持 0 B 共享运行时擦除；涉及深层对象或组合式复用的交互岛再按需引入约 3.7 KB gzip 的轻信号内核。所有产物遵循统一的 Layout A 目录结构：',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/pages/index.vue',
            content: `<script setup lang="ts">
const features = ['0 B JS 静态页', '可读 HTML 产物', '按需交互岛']
</script>

<template>
  <main>
    <h1>Hello Static Vue</h1>
    <ul>
      <li v-for="item in features">{{ item }}</li>
    </ul>
  </main>
</template>`,
          },
          {
            lang: 'tree',
            title: 'dist/',
            content: `dist/
├── index.html                    # 语义化 HTML，纯静态页 0 B JS
└── assets/
    ├── css/
    │   ├── common-[hash].css     # 跨页共享前缀（Lightning CSS 压缩）
    │   └── pages/index.css       # 当前页样式（每页最多 1～2 个 link）
    └── js/                       # 仅交互页面按需生成（pages / components / vendor）`,
          },
        ],
        tip: {
          variant: 'default',
          title: '构建安全边界',
          body: '编译器底层复用 `@vue/compiler-sfc`、`oxc-parser`、`oxc-transform` 与 `magic-string`，只在构建期做静态分析与代码生成，不会在 Node.js 中执行浏览器端脚本。',
        },
      },
      {
        id: 'vue3-mental-model',
        heading: '与 Vue 3 的核心差异',
        paragraphs: [
          '如果你已经熟悉 Vue 3 组合式 API，日常写法几乎无需迁移；为了保证静态分析确定性与零 VDOM，部分运行时特性在编译期明确裁剪：',
        ],
        table: {
          headers: ['完全沿用', '刻意省略与替代'],
          rows: [
            [
              '`<script setup lang="ts">`、`<template>`、`<style scoped>`',
              '虚拟 DOM 与客户端水合（模板直接编译为真实 HTML）',
            ],
            [
              '`defineProps`、`defineEmits`、`defineSlots`、`defineModel`、`useTemplateRef`、`useId`',
              '`reactive`、`provide` / `inject`（统一用 `ref()`、显式 props 与组合式函数）',
            ],
            [
              '`{{ expr }}`、`:attr`、`v-bind="obj"`、`v-if`、`v-for`、`v-show`、`v-model`、`@event`、`#slot`',
              '`onMounted` 等生命周期钩子（初始化逻辑直接写在 `<script setup>` 顶层）',
            ],
            [
              '`ref()`、`computed()`、`watch()`、`watchEffect()` 与 `use*` 组合式函数',
              'Vue Router、`KeepAlive`、`Teleport`、Options API、JSX 与 SCSS/Less',
            ],
          ],
        },
      },
      {
        id: 'choose-package',
        heading: '选包速览',
        paragraphs: [
          '构建静态站点直接安装 `vite-plugin-vue-static` 即可；只有在 Node.js 离线脚本、浏览器内集成或需要 Markdown / 组件库 / 组合式函数时，再按需引入对应生态包。',
        ],
        table: {
          headers: ['包名', '适用场景', '文档入口'],
          rows: [
            [
              '`vite-plugin-vue-static`',
              'Vite 8 单页/多页静态站构建（目录路由、布局、双语与拆包）',
              '[插件 API](../api/vite-plugin.html)',
            ],
            [
              '`@vue-static-template/node`',
              '零 Vite 依赖的 Node.js 编程式编译（邮件 HTML、报表导出）',
              '[Node API](../api/node.html)',
            ],
            [
              '`@vue-static-template/core`',
              '纯编译内核与浏览器端入口（`./browser`），用于游乐场与自定义工具链',
              '[Core API](../api/core.html)',
            ],
            [
              '`@vue-static-template/markdown`',
              '可选 Frontmatter Markdown 页面扩展与 `getPages()` 集合查询',
              '[Markdown API](../api/markdown.html)',
            ],
            [
              '`@vue-static-template/use`',
              '按需浏览器与状态组合式函数（`defineStore`、防抖节流、DOM 观察器）',
              '[Hooks 文档](../hooks/overview.html)',
            ],
            [
              '`@vue-static-template/lulu`',
              '官方零 VDOM 源码组件库（静态组件 0 B JS，浮层采用原生 Top Layer）',
              '[LuLu UI](../lulu/index.html)',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'quick-start',
    group: '快速开始',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '快速上手',
    summary:
      '用 Vite 8 和 vite-plugin-vue-static 跑通首个静态项目：创建工程、写一个 0 B JS 首页，再点开交互示例查看编译出的原生代码。',
    sections: [
      {
        id: 'install-and-config',
        heading: '1. 创建或接入项目',
        paragraphs: [
          '新项目推荐用 `pnpm create vue-static` 一键生成 `minimal`（开箱 0 B JS）或 `blog`（含 Markdown 与批量路由）模板，内置 `tsconfig.json`、`Oxlint` 与 `verify` 脚本。已有 Vite 8 项目可直接安装插件并注册。',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'scaffold',
            content: `# 纯静态 0 B JS 最小模板
pnpm create vue-static my-site --template minimal

# 或手动接入已有 Vite 8 项目
pnpm add -D vite vite-plugin-vue-static`,
          },
          {
            lang: 'ts',
            title: 'vite.config.ts',
            content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [vueStatic()],
})`,
          },
        ],
        tip: {
          variant: 'default',
          title: '零 Vue 依赖类型检查',
          body: '在 `src/env.d.ts` 加入 `/// <reference types="vite-plugin-vue-static/client" />`，并在 `tsconfig.json` 配置 `contentMappers` 与 `.vue-static/**/*.d.ts`，即可无需安装 `vue` 直接用 TypeScript 7.1 检查 `.vue` 模板和 `href()` 路由。',
        },
      },
      {
        id: 'first-page',
        heading: '2. 编写第一个 0 B JS 静态页',
        paragraphs: [
          '`src/pages/` 是固定的页面根目录，不再需要 `src/App.vue`。下面的页面只渲染静态常量，没有声明 `ref()` 或事件监听，构建后不会生成任何 `.js` 文件。',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/index.vue',
          content: `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'

definePageMeta({
  title: '你好，静态 Vue',
  description: '零运行时纯静态页面示例',
  lang: 'zh-CN',
})

const highlights = ['零水合注释', '现代原生 CSS', '可读静态产物']
</script>

<template>
  <main>
    <h1>你好，Vue Static Template</h1>
    <ul>
      <li v-for="item in highlights">{{ item }}</li>
    </ul>
  </main>
</template>`,
        },
        tip: {
          title: '0 B JS 保证',
          body: '若要为纯静态页加回归门禁，可在插件中配置 `strictStatic: true` 或路径匹配列表，意外引入客户端脚本时会在构建期直接拦截。',
        },
      },
      {
        id: 'interactive-starter',
        heading: '3. 添加一个局部交互岛',
        paragraphs: [
          '当组件需要交互时，从 `vite-plugin-vue-static` 显式导入 `ref` 和 `computed`，使用具名事件函数即可。点击下方计数器体验交互，再点右上角「查看源码」对照实时编译出的 HTML、CSS 和原生 JS。',
        ],
        demo: {
          id: 'quick-start-counter',
          title: '交互示例：轻响应式计数器',
          description:
            '使用 defineProps、ref、computed、:disabled 和 <style scoped> 编写，标量状态保持 0 B 共享运行时擦除。',
          badge: 'Live Demo',
          sourcePath: 'components/demos/QuickStartCounterDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'daily-workflow',
        heading: '4. 日常命令与核心 API',
        paragraphs: [
          '日常开发只需记住三条命令：`pnpm dev` 启动本地开发与 CSS 原地热更新，`pnpm verify` 依次执行 `vue-static check`、`typecheck`、`lint` 与构建校验，`pnpm build` 输出最终 `dist/` 产物。',
        ],
        code: {
          lang: 'bash',
          title: 'workflow',
          content: `pnpm dev      # 启动开发服务器（含 /__vue-static/ 编译面板）
pnpm verify   # check + typecheck + lint + build 一次验完
pnpm build    # 构建生产 Layout A 静态产物`,
        },
        table: {
          headers: ['核心 API', '用途', 'API 参考'],
          rows: [
            [
              '`ref()`、`computed()`、`watch()`',
              '局部交互状态、派生值与副作用',
              '[响应式核心](../api/reactivity-core.html)',
            ],
            [
              '`defineProps()`、`defineEmits()`',
              '组件输入、事件与 `defineModel()`',
              '[SFC 宏](../api/sfc-macros.html)',
            ],
            [
              '`useTemplateRef()`、`useId()`',
              'DOM 引用与无障碍唯一 ID',
              '[DOM 与异步](../api/dom-and-async.html)',
            ],
            [
              '`usePage()`、`href()`、`definePageMeta()`',
              '页面上下文、类型安全链接与 SEO',
              '[页面宏](../api/page-macros.html)',
            ],
            [
              '`definePaths()`、`getPages()`',
              '批量路由生成与 Markdown 集合查询',
              '[路由与端点](../api/routing-and-endpoints.html)',
            ],
            [
              '`vueStatic()`、`markdown()`',
              'Vite 8 插件与官方 Markdown 扩展',
              '[Vite 插件](../api/vite-plugin.html)',
            ],
          ],
        },
      },
    ],
  },
]
