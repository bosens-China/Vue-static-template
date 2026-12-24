import type { DocEntry } from '../../doc-types'

export const gettingStartedDocs: DocEntry[] = [
  {
    slug: 'introduction',
    group: '快速开始',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '设计初衷和选包指南',
    summary:
      '用 Vue 3 单文件组件写页面，编译期直接输出原生 HTML、CSS 和轻响应式 JS。先选对要装的包，再了解心智模型和 Layout A 产物结构。',
    sections: [
      {
        id: 'choose-package',
        heading: '选包指南：三层包各自负责什么',
        paragraphs: [
          'Vue Static Template 按使用场景拆成三个独立包。**构建静态站点直接安装 `vite-plugin-vue-static`**，无需手动引入底层包；只有在 Node.js 脚本或浏览器内集成编译时，才需要直接面向下层包。',
        ],
        diagram: 'package-layers',
        table: {
          headers: ['包名', '定位和适用场景', '核心能力'],
          rows: [
            [
              '`vite-plugin-vue-static`',
              '推荐 · Vite 8 静态站点构建插件',
              '`src/pages/` 目录路由、嵌套布局、UnoCSS、PostCSS、Lightning CSS 压缩和 Rolldown 拆包',
            ],
            [
              '`@vue-static-template/node`',
              '脱离 Vite 的 Node.js 编程式编译',
              '零 Vite 依赖，纯内存返回 `files` 映射；支持 `template` 壳组装、`inlineCss` 和编译缓存',
            ],
            [
              '`@vue-static-template/core`',
              '纯编译内核和浏览器端编译（`./browser`）',
              '零文件系统读写与 HTML 壳组装；支持自定义 `StaticDataResolver` 与 `CompilerRuntime`',
            ],
            [
              '`@vue-static-template/markdown`',
              '可选 · 官方 Markdown 内容扩展',
              '独立依赖 `marked` 和 `yaml`；通过 `extensions: [markdown()]` 接入 `.md` 页面、`validateFrontmatter` 与 `getPages()` 查询',
            ],
            [
              '`@vue-static-template/use`',
              '可选 · 官方浏览器与响应式组合式函数',
              '零 `vue` 依赖、`sideEffects: false`；提供 `defineStore` 共享状态、事件监听、元素观察、本地存储、防抖节流和可取消请求 `useAsyncAction`',
            ],
            [
              '`create-vue-static`',
              '可选 · 零交互官方脚手架',
              '`pnpm create vue-static`（支持 `--format json`）一键生成真 0 B JS 的 `minimal` 或 `blog` 模板，内置 `AGENTS.md`、Oxlint 和 `verify` 工作流',
            ],
          ],
        },
      },
      {
        id: 'why-static-compiler',
        heading: '为什么要做静态出包的 Vue 编译器',
        paragraphs: [
          '写官网、活动页、产品文档或交付给 Nginx、PHP、CMS 托管的静态站时，开发阶段希望继续写熟悉的 `.vue` 组件，交付产物却希望是干净、可读、无运行时包袱的原生网页。',
        ],
        diagram: 'compile-pipeline',
        compare: {
          left: {
            title: 'Vue Static Template（编译期静态出包）',
            badge: '纯静态 0 B JS',
            tone: 'positive',
            items: [
              '纯展示页面输出 **0 B JavaScript**（支持 `strictStatic` 门禁校验与 `reportStatic` 归因），无水合注释（`<!--[-->`）与多余包裹层。',
              'HTML 与业务 JS 默认保留清晰缩进与目录，交给后端或第三方打开就能改。',
              '局部标量交互 0 B 编译期擦除，深层对象/集合与组合式复用按需共享 `gzip` 约 3.7 KB 的惰性深层 `Proxy` 内核。',
            ],
          },
          right: {
            title: '常规 SPA / SSR 框架打包',
            badge: '自带运行时',
            tone: 'negative',
            items: [
              '哪怕页面只展示静态文字，仍需附带框架运行时、水合脚本或前端路由。',
              '产物高度耦合框架内部结构，二次集成到传统模板或 CMS 时维护成本高。',
              '开发期难以防止重型库意外进入浏览器 bundle。',
            ],
          },
        },
        tip: {
          title: '安全边界',
          body: '编译器只在构建期做静态分析和代码生成，底层复用 `@vue/compiler-sfc`、`oxc-parser`、`oxc-transform` 和 `magic-string`，构建时不会在 Node.js 中运行浏览器端脚本。',
        },
      },
      {
        id: 'vue3-mental-model',
        heading: 'Vue 3 开发者如何快速切换心智',
        paragraphs: [
          '如果你平时使用 Vue 3 组合式 API，几乎不用重新学语法。下面一目了然地列出保留写法与刻意裁剪的运行时特性：',
        ],
        compare: {
          left: {
            title: '照常使用的 Vue 3.5 写法',
            badge: '完全支持',
            tone: 'positive',
            items: [
              '标准 SFC：`<script setup lang="ts">`、`<template>` 和 `<style scoped>`。',
              '类型宏：`defineProps<...>()` 解构默认值、`defineEmits<...>()`、`defineSlots<...>()`、`defineModel<...>()`、`useTemplateRef()` 和 `useId()`。',
              '模板指令：`{{ expr }}`、`:attr`、`v-bind="obj"`、`v-if`、`v-for`、`v-show`、`v-model`、`@event` 和 `#slot`。',
              '轻响应式：`ref()`、`computed()`、`watch()`、`watchEffect()` 与 `use*` 组合式函数。',
            ],
          },
          right: {
            title: '刻意不引入的运行时概念',
            badge: '编译期拦截',
            tone: 'negative',
            items: [
              '虚拟 DOM（VDOM）与客户端水合，模板在构建期直接展开为真实 HTML。',
              '`reactive`、`provide` 和 `inject`，统一用 `ref()`、组合式函数和显式 props。',
              '`onMounted` 等生命周期钩子，初始化逻辑直接写在 `<script setup>` 顶层。',
              'Vue Router、`KeepAlive`、`Teleport`、Options API、JSX 和 SCSS/Less。',
            ],
          },
        },
      },
      {
        id: 'layout-a-overview',
        heading: '站点产物的 Layout A 目录结构',
        paragraphs: [
          '使用 `vite-plugin-vue-static` 构建站点时，产物遵循统一的 **Layout A** 布局：HTML 放在根目录和对应路由目录，CSS、JS、图片与字体全部归入 `assets/` 下。',
        ],
        diagram: 'layout-a-tree',
        table: {
          headers: ['输出路径', '存放内容', '纯静态页是否生成'],
          rows: [
            ['`dist/*.html` 与 `dist/docs/*.html`', '缩进清晰的语义化 HTML，无水合注释', '会'],
            [
              '`dist/assets/css/common-[hash].css`',
              '多页站点按保序布局前缀分组提取的共享头部底座（次级布局组按序输出 `common-2-[hash].css`，独立无布局页不截断主布局公共底座）',
              '多页按需',
            ],
            [
              '`dist/assets/css/pages/<page>.css`',
              '单页全量样式，或多页各页剩余样式（批量路由共享 `pages/<batchSlug>.css`，每页最多 1～2 个 `<link>`）',
              '按需（零 CSS 不生成）',
            ],
            [
              '`dist/assets/css/style-[hash].css`',
              '设 `build.cssCodeSplit: false` 时的全站合并样式（`index.html` 全局 CSS 自动隔离为 `global-[hash].css`）',
              '按需',
            ],
            [
              '`dist/assets/js/{pages,components}/*`',
              '格式化可读的页面入口脚本与 `initXxx(root, props)`',
              '纯静态 0 B JS',
            ],
            [
              '`dist/assets/js/{composables,utils}/*`',
              '跨组件去重的组合式函数与本地 `.ts` 工具模块',
              '按需',
            ],
            [
              '`dist/assets/js/vendor/<pkg>-[hash].js`',
              'Rolldown 自动 Tree-shaking、压缩并带哈希拆出的第三方包',
              '按需',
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
      '用 Vite 8 和 vite-plugin-vue-static 跑通首个静态项目：安装依赖、写一个 0 B JS 首页，再点开交互示例查看编译出的原生代码。',
    sections: [
      {
        id: 'install-and-config',
        heading: '1. 一键创建项目或手动安装依赖',
        paragraphs: [
          '新项目推荐直接使用 `pnpm create vue-static` 脚手架生成开箱即用的目录结构、`tsconfig.json`（已包含 `.vue-static/**/*.d.ts`）和 AI 护栏配置；已有 Vite 项目也可三步手动接入。',
        ],
        steps: [
          {
            title: '使用脚手架或安装开发依赖',
            badge: 'pnpm create',
            description:
              '执行 `pnpm create vue-static my-site --template minimal`（开箱即纯静态 0 B JS，无默认计数器脚本）或 `--template blog`（含 Markdown 和批量路由）；手动接入只需安装 `vite` 和 `vite-plugin-vue-static`。',
          },
          {
            title: '在 vite.config.ts 中启用插件',
            badge: 'Vite 8',
            description:
              '将 `vueStatic()` 注册进 `plugins` 数组即可；UnoCSS 等样式插件按需后续叠加。',
          },
          {
            title: '补齐客户端类型和路由声明',
            badge: 'env.d.ts / tsconfig.json',
            description:
              '在 `src/env.d.ts` 添加 `/// <reference types="vite-plugin-vue-static/client" />`，并在 `tsconfig.json` 中配置 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 与 `include` 中的 `.vue-static/**/*.d.ts`，无需安装 `vue` 即可通过 `pnpm typecheck` 或 `pnpm verify` 检查 `.vue` 模板和 `href()` 路由（脚本内部使用 TS 7.1 的 `--runExternalCode` 安全开关授权运行受信任仓库中的本地映射器）。',
          },
        ],
        codes: [
          {
            lang: 'bash',
            title: '推荐：一行命令创建新项目',
            content: `# 纯静态 0 B JS 最小模板
pnpm create vue-static my-site --template minimal

# 博客模板（含 Markdown 页面和批量路由）
pnpm create vue-static my-blog --template blog`,
          },
          {
            lang: 'bash',
            title: '手动接入现有项目：安装开发依赖',
            content: 'pnpm add -D vite vite-plugin-vue-static',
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
          {
            lang: 'ts',
            title: 'src/env.d.ts',
            content: '/// <reference types="vite-plugin-vue-static/client" />',
          },
        ],
      },
      {
        id: 'first-page',
        heading: '2. 从零 JS 静态页面开始，再按需加入局部交互',
        paragraphs: [
          '`src/pages/` 是固定的页面根目录，不再使用 `src/App.vue`。`minimal` 模板生成的首页不含任何响应式状态和默认计数器脚本，构建后保持真正的 0 B JS。',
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
          body: '上面的页面只用了静态数组 `highlights`，没有声明 `ref()` 或事件绑定。运行 `vite build` 后不会生成任何 `.js` 文件，HTML 里也没有 `<script>` 标签。',
        },
      },
      {
        id: 'interactive-starter',
        heading: '3. 第二步：加一个局部交互计数器',
        paragraphs: [
          '当页面需要局部交互时，从 `vite-plugin-vue-static` 显式导入 `ref` 和 `computed`，按常规 Vue 3 写法编写具名事件函数即可。点击下方卡片体验交互，再点右上角「查看源码」对照实时编译出的 HTML、CSS 和 JS（无逃逸标量保持 0 B 共享运行时擦除）。',
        ],
        demo: {
          id: 'quick-start-counter',
          title: '交互示例：轻响应式计数器',
          description:
            '使用 defineProps、ref、computed、:disabled 和 <style scoped> 编写；点击右上角可对照实时编译出的 HTML、CSS 和 JS。',
          badge: 'Live Demo',
          sourcePath: 'components/demos/QuickStartCounterDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'daily-workflow',
        heading: '4. 日常只记三条命令和 12 个 API',
        badge: '零决策学习路径',
        paragraphs: [
          '脚手架生成的项目把日常工作收敛为 `dev`、`verify` 和 `build` 三条命令：开发时跑 `dev`，提交前跑 `verify`（依次执行 `check`、`typecheck`、`lint` 和 `build`），发布时跑 `build`。绝大多数站点只会用到下面 12 个 API，其余都是「遇到再查」。',
        ],
        table: {
          headers: ['日常 API', '用途'],
          rows: [
            ['`ref()`、`computed()`', '局部交互状态与派生值'],
            ['`defineProps()`、`defineEmits()`', '组件输入与事件'],
            ['`useTemplateRef()`', '拿到 DOM 节点交给第三方库'],
            ['`usePage()`、`href()`', '当前页面信息与类型安全站内链接'],
            ['`definePageMeta()`', '页面标题、描述和 SEO 标签'],
            ['`definePaths()`', '批量路由 `[param].paths.ts`'],
            ['`getPages()`', '构建期查询 Markdown 文章列表'],
            ['`vueStatic()`、`markdown()`', 'Vite 插件和官方内容扩展'],
          ],
        },
        steps: [
          {
            title: '快速开始',
            badge: '第 1 层',
            description: '设计初衷、快速上手和 AI 接入，十分钟跑通第一个站点。',
          },
          {
            title: '开发指南',
            badge: '第 2 层',
            description: '语法、响应式、样式、路由和构建，按主题查阅，不必通读。',
          },
          {
            title: '实用 Recipes',
            badge: '第 3 层',
            description: '每个真实场景只给一种推荐写法，直接复制即可。',
          },
          {
            title: '架构与进阶',
            badge: '第 4 层',
            description: '迁移、TypeScript、Oxlint、Node.js 编程式编译和内核，需要时再深入。',
          },
        ],
        tip: {
          title: '遇到报错先看诊断，不用背规则',
          body: '每条诊断都带错误码、代码片段和一轮自愈的正确写法。`vue-static check` 能在开发期把问题一次列全，Oxlint 插件负责拦截外部 `.ts` 与 `.js` 误导入编译期宏。',
        },
      },
    ],
  },
]
