import type { DocEntry } from '../../doc-types'

export const gettingStartedDocs: DocEntry[] = [
  {
    slug: 'introduction',
    group: '开始使用',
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
          'Vue Static Template 按使用场景拆成三个独立包。**构建静态站点直接安装 `vite-plugin-vue-static`**，无需手动引入底层包。',
          '如果要在 Node.js 脚本里生成邮件、PDF 或报表 HTML，或者在浏览器和自定义构建工具里集成编译能力，再按需选用另外两个包。',
        ],
        table: {
          headers: ['包名', '定位和适用场景', '核心能力', '推荐入口'],
          rows: [
            [
              'vite-plugin-vue-static',
              '推荐 · Vite 8 静态站点构建插件',
              'src/pages/ 目录路由、嵌套布局、UnoCSS、PostCSS、Lightning CSS 压缩、Rolldown 拆包和开发热更新',
              '快速上手指南与 vite-plugin API',
            ],
            [
              '@vue-static-template/node',
              '脱离 Vite 的 Node.js 编程式编译',
              '零 Vite 依赖，纯内存返回 files 映射；支持 template 壳组装、inlineCss 单文件输出、结构化注入和编译缓存',
              'Node.js 编程式编译与 node API',
            ],
            [
              '@vue-static-template/core',
              '纯编译内核和浏览器端编译（./browser）',
              '零文件系统读写和 HTML 壳组装；支持自定义 StaticDataResolver、CompilerRuntime 适配层和浏览器内实时编译',
              '编译内核和浏览器编译与 core API',
            ],
          ],
        },
      },
      {
        id: 'why-static-compiler',
        heading: '为什么要做静态出包的 Vue 编译器',
        paragraphs: [
          '写官网、活动页、产品文档，或者交付给 Nginx、PHP 和 CMS 托管的静态站时，团队经常面临两难。',
          '纯手写 HTML、CSS 和 JS，页面一多就很难复用组件和维护公共布局。直接上常规 Vue 3 SPA 或 SSR 框架，哪怕页面只展示文字，打包产物仍会带上运行时、水合注释（`<!--[-->`）和前端路由脚本。',
          'Vue Static Template 把两者的优点合在一起：开发阶段继续写熟悉的 `.vue` 单文件组件，构建阶段在编译期直接展开为原生 HTML、CSS 和 ES Module 脚本。',
          '纯展示页面输出 **0 B JavaScript**。产出的 HTML 和业务 JS 保留清晰的目录结构和缩进，交给后端或第三方维护时打开就能阅读和修改。',
        ],
        tip: {
          title: '安全边界',
          body: '编译器只在构建期做静态分析和代码生成，底层复用 @vue/compiler-sfc、oxc-parser、oxc-transform 和 magic-string，构建时不会在 Node.js 中运行浏览器端脚本。',
        },
      },
      {
        id: 'vue3-mental-model',
        heading: 'Vue 3 开发者如何快速切换心智',
        paragraphs: [
          '如果你平时使用 Vue 3 组合式 API，几乎不用重新学语法。下面这些常用写法都可以照常使用：',
        ],
        bullets: [
          '**标准 SFC 结构**：`<script setup lang="ts">`、`<template>` 和 `<style scoped>`。',
          '**Vue 3.5 类型宏**：`defineProps<...>()` 解构默认值、`defineEmits<...>()`、`defineSlots<...>()`、`useTemplateRef()` 和 `useId()`。',
          '**模板指令**：`{{ expr }}`、`:attr` 同名简写、`v-bind="obj"`、`v-if`、`v-for`、`v-show`、`v-model`、`@event` 和 `#slot`。',
          '**轻响应式与组合式函数**：简单组件里 `ref()` 和 `computed()` 照常通过 `.value` 读写并编译为 0 B 运行时代码；抽离 `use*` 组合式函数（Composable）或使用 `watch()`、`watchEffect()` 时，按需共享一份压缩后约 1.5 KB 的轻信号内核。',
        ],
        table: {
          headers: ['Vue 3 概念', '这里的做法', '背后的静态思路'],
          rows: [
            [
              '虚拟 DOM（VDOM）和水合',
              '不引入',
              '模板在构建期直接展开成 HTML；局部交互编译为按 ref 拆分的原生 DOM 更新函数',
            ],
            [
              '组合式函数、watch 和 watchEffect',
              '按需支持',
              '无外部组合式函数时保持 0 B 运行时；使用 use* 组合式函数或 watch 时共享单份约 1.5 KB 轻信号内核，拆至 assets/js/composables/',
            ],
            [
              'reactive、provide 和 inject',
              '不支持',
              '统一用 ref()、computed()、组合式函数和显式 props 传递状态',
            ],
            [
              'onMounted 和 onUnmounted',
              '不支持',
              '浏览器初始化逻辑直接写在 <script setup lang="ts"> 顶层，编译成 initXxx(root, props)',
            ],
            [
              'Vue Router、KeepAlive 和 Teleport',
              '不支持',
              '改用目录路由和原生视图过渡；弹窗浮层交给 HTML5 <dialog> 和 popover',
            ],
            [
              'Options API、JSX 和 SCSS',
              '不支持',
              '只保留 <script setup lang="ts">、现代原生 CSS（支持嵌套和变量）和 UnoCSS',
            ],
          ],
        },
      },
      {
        id: 'layout-a-overview',
        heading: '站点产物的 Layout A 目录结构',
        paragraphs: [
          '使用 `vite-plugin-vue-static` 构建站点时，产物遵循统一的 **Layout A** 目录结构：HTML 放在根目录和对应路由文件夹中，CSS、JS、图片和字体全部收进 `assets/` 下。',
          '默认配置下，HTML 和业务 JS 经内置轻量排版器保持缩进可读，全部 CSS 经 Vite 8 原生 Lightning CSS 压缩。第三方依赖则自动拆入 `assets/js/vendor/`，并做压缩和内容哈希。详细选项见“CSS、UnoCSS 和样式导入”与“Vite 8 构建、静态资源和内容库”两章。',
        ],
        table: {
          headers: ['输出路径', '存放内容', '纯静态页是否生成'],
          rows: [
            [
              'dist/*.html 和 dist/docs/*.html',
              '缩进清晰的语义化 HTML，无水合注释和多余包裹层',
              '会',
            ],
            [
              'dist/assets/css/uno-[hash].css',
              '启用 unocss/vite 时生成的单份共享原子样式（带内容哈希）',
              '按需',
            ],
            [
              'dist/assets/css/transitions-[hash].css',
              '多页站点自动生成的 @view-transition 过渡样式（带内容哈希）',
              '多页站点',
            ],
            [
              'dist/assets/css/shared/*.css',
              '<script setup> 副作用导入的跨页共享外部 CSS（按文件自动去重）',
              '按需（0 B JS）',
            ],
            [
              'dist/assets/css/{components,pages}/*',
              '跨页去重的组件样式以及页面自有 <style> 样式',
              '按需',
            ],
            [
              'dist/assets/js/{pages,components}/*',
              '格式化可读的页面入口脚本与 initXxx(root, props) 组件脚本',
              '纯静态 0 B JS',
            ],
            [
              'dist/assets/js/{composables,utils}/*',
              '跨组件去重的组合式函数，以及浏览器侧引用的本地 .ts 工具模块',
              '按需',
            ],
            [
              'dist/assets/js/vendor/<pkg>-[hash].js',
              'Rolldown 自动 Tree-shaking、压缩并带哈希拆出的第三方 npm 包（含按需共享的 reactivity 内核）',
              '按需',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'quick-start',
    group: '开始使用',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: '快速上手',
    summary:
      '用 Vite 8 和 vite-plugin-vue-static 跑通首个静态项目：安装依赖、写一个 0 B JS 首页，再点开交互示例查看编译出的原生代码。',
    sections: [
      {
        id: 'install-and-config',
        heading: '1. 安装依赖并配置 Vite',
        paragraphs: [
          '先在项目里安装 `vite`、`vite-plugin-vue-static` 和 `unocss`，再在 `vite.config.ts` 中启用插件。',
          '接着在 `src/env.d.ts` 中加一行类型引用，为 `*.vue`、`*.css`、`?raw`、`?url`、`?inline`、常见静态资源以及 `defineProps`、`defineEmits` 和 `defineSlots` 三个 Vue 原生宏补齐类型。其余轻响应式原语（`ref`、`computed`、`watch` 等）和编译期宏（`useTemplateRef`、`useId` 和 `definePageMeta`）默认从 `vite-plugin-vue-static` 显式导入。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '安装开发依赖',
            content: 'pnpm add -D vite vite-plugin-vue-static unocss',
          },
          {
            lang: 'ts',
            title: 'vite.config.ts',
            content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [UnoCSS(), vueStatic()],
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
        heading: '2. 写第一个零 JS 静态页面',
        paragraphs: [
          '`src/pages/` 是固定的页面根目录，不再使用 `src/App.vue`。',
          '单页项目只需新建 `src/pages/index.vue`。用 `definePageMeta()` 填好标题和描述，构建时会自动写入 `index.html` 的 `<head>` 中。',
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
  <main class="max-w-3xl mx-auto px-6 py-12">
    <h1 class="text-3xl font-bold">你好，Vue Static Template</h1>
    <ul class="mt-4 space-y-2">
      <li v-for="item in highlights">{{ item }}</li>
    </ul>
  </main>
</template>`,
        },
        tip: {
          title: '0 B JS 保证',
          body: '上面的页面只用了静态数组 highlights，没有声明 ref() 或事件绑定。运行 vite build 后不会生成任何 .js 文件，HTML 里也没有 <script> 标签。',
        },
      },
      {
        id: 'interactive-starter',
        heading: '3. 试试轻响应式和编译产物',
        paragraphs: [
          '页面需要局部交互时，从 `vite-plugin-vue-static` 显式导入 `ref` 和 `computed`，按常规 Vue 3 写法编写具名事件函数即可。',
          '你可以先点击下面卡片里的按钮体验交互。想查看背后生成的真实 HTML、CSS 和 JS，再点右上角的“展开源码”。',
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
    ],
  },
  {
    slug: 'ai',
    group: '开始使用',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: '接入 AI 和 Agent Skill',
    summary:
      '使用 npx skills 一键安装官方 Agent Skill，配合线上 llms.txt 和单篇 Markdown，让 AI 写出的 .vue 一次通过编译。',
    sections: [
      {
        id: 'install-agent-skill',
        heading: '使用 npx skills 分发和安装 Agent Skill',
        paragraphs: [
          'AI 编程助手默认习惯生成带 `onMounted`、`reactive` 或 `v-on:` 的常规 Vue 代码，直接写入静态项目容易触发编译器红线。',
          '本仓库遵循开放 Agent Skills 规范，在 `skills/vue-static-template/SKILL.md` 中维护了官方 Skill。你可以直接通过开源包管理器 `npx skills`（`skills.sh`）一键安装到 Claude Code、Cursor、Codex、Antigravity 和 OpenCode 等工具中。',
          '安装完成后，当你创建、修改或调试 `vite-plugin-vue-static`、`@vue-static-template/node` 或 `@vue-static-template/core` 项目时，AI 会自动加载核心红线并按需查阅最新线上文档。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '项目级安装（推荐，团队可通过 skills-lock.json 同步）',
            content: 'npx skills add bosens-China/Vue-static-template',
          },
          {
            lang: 'bash',
            title: '全局安装或指定编程工具（非交互）',
            content: `# 全局安装到当前用户目录，跨项目生效
npx skills add bosens-China/Vue-static-template -g

# 指定 Skill 名称和目标 AI 工具，跳过交互确认
npx skills add bosens-China/Vue-static-template --skill vue-static-template -a claude-code cursor -y`,
          },
          {
            lang: 'bash',
            title: '查看仓库 Skill、更新和团队恢复',
            content: `# 仅查看仓库提供的 Skill，不执行安装
npx skills add bosens-China/Vue-static-template --list

# 更新已安装的 Skill 到最新版本
npx skills update

# 团队成员拉取仓库后按 skills-lock.json 一键恢复
npx skills install`,
          },
        ],
        table: {
          headers: ['常用命令或参数', '作用说明'],
          rows: [
            [
              'npx skills add bosens-China/Vue-static-template',
              '交互式安装到当前项目，自动识别本机 AI 工具',
            ],
            ['-g 或 --global', '安装到用户全局目录，在所有项目中自动生效'],
            [
              '-a 或 --agent <agents>',
              "指定目标工具（如 claude-code、cursor、codex，或 '*' 表示全部）",
            ],
            ['-s 或 --skill <name>', '显式指定 Skill 名称（本仓库为 vue-static-template）'],
            ['-l 或 --list', '仅列出仓库内的可用 Skill 及其触发说明，不写入文件'],
            [
              'npx skills update 和 install',
              '分别用于更新已安装 Skill 和从 skills-lock.json 恢复团队依赖',
            ],
          ],
        },
      },
      {
        id: 'llms-txt-and-markdown',
        heading: '线上 llms.txt 和单篇 Markdown 文档',
        paragraphs: [
          '除了通过 `npx skills` 安装离线红线速查，文档站还在构建期自动生成了 `llms.txt`、`llms-full.txt` 以及每篇指南和 API 对应的纯文本 `.md` 文件。',
          '在不支持 Skill 的网页对话或轻量工具里，直接附上 `llms.txt` 链接，AI 就能按目录只拉取当前任务相关的单篇 Markdown，大幅减少上下文占用。',
        ],
        table: {
          headers: ['AI 接入入口', '用途', '地址或路径'],
          rows: [
            [
              'npx skills（Agent Skill）',
              '离线红线速查和文档引导，装入编程工具后自动触发',
              'bosens-China/Vue-static-template（skills/vue-static-template/SKILL.md）',
            ],
            [
              'llms.txt',
              '精简目录索引，引导 AI 按需拉取对应单篇 .md',
              'https://bosens-china.github.io/Vue-static-template/llms.txt',
            ],
            [
              'llms-full.txt',
              '全部指南、语法清单和 API 参考合并成的单文件纯文本',
              'https://bosens-china.github.io/Vue-static-template/llms-full.txt',
            ],
            [
              '单篇 Markdown',
              '每篇指南和 API 页同步输出的干净 .md 文件',
              'docs/<slug>.md 和 api/<slug>.md',
            ],
          ],
        },
      },
      {
        id: 'generate-your-own-llms',
        heading: '给自己的静态站加上 llms.txt',
        paragraphs: [
          '如果用 Vue Static Template 搭建产品文档站，配合插件的 `files` 选项（或在 `src/pages/llms.ts` 默认导出文件映射），十来行代码就能在构建时同步产出 `llms.txt` 和单篇 `.md`。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：用 files 自动生成 llms.txt',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic, type StaticFilesMap } from 'vite-plugin-vue-static'

function buildMyLlmsFiles(): StaticFilesMap {
  const index = [
    '# My Docs Site',
    '',
    '> 面向开发者的产品文档站点',
    '',
    '- [快速开始](https://example.com/docs/getting-started.md)',
  ].join('\\n')

  return {
    'llms.txt': index,
    'docs/getting-started.md': '# 快速开始\\n\\n安装并运行构建。\\n',
  }
}

export default defineConfig({
  plugins: [UnoCSS(), vueStatic({ files: () => buildMyLlmsFiles() })],
})`,
        },
      },
    ],
  },
]
