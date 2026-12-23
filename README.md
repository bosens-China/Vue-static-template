![Vue Static Template](./assets/hero.jpg)

<p align="center">
  <a href="https://www.npmjs.com/package/vite-plugin-vue-static">
    <img src="https://img.shields.io/npm/v/vite-plugin-vue-static?color=10b981&label=npm" alt="npm version" />
  </a>
  <a href="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml">
    <img src="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://bosens-china.github.io/Vue-static-template/">
    <img src="https://img.shields.io/badge/docs-GitHub%20Pages-10b981" alt="Live Docs" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/vite-%5E8.0-646cff" alt="Vite 8" />
  <img src="https://img.shields.io/badge/node-%3E%3D20.19%20%7C%20%3E%3D22.12-339933" alt="Node >= 20.19 || >= 22.12" />
</p>

# Vue Static Template

面向静态出包（SSG）的 Vue 3 单文件组件编译器。用熟悉的 Vue 3.5 `<script setup lang="ts">` 语法编写博客、官网、营销页和离线模板，构建时剥离虚拟 DOM（VDOM）和水合注释，输出贴近人工编写、可直接阅读维护的 Layout A 模块化静态产物，纯静态页面输出 0 B JS。

产物默认分层：HTML 和业务 JS（`assets/js/{pages,components,composables,utils}/`）保留可读结构与作用域消歧标识符，默认经内置轻量排版器整理（可通过 `format` 回调接入 Oxfmt 或自定义格式化器）；全部 CSS 默认经 Vite 8 原生 Lightning CSS 压缩（可设 `build.cssMinify: false` 展开）。

在线演示和文档：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/) · AI 文档索引：[llms.txt](https://bosens-china.github.io/Vue-static-template/llms.txt) · Agent Skill：`npx skills add bosens-China/Vue-static-template`（[SKILL.md](./skills/vue-static-template/SKILL.md)）

## 包一览

| 包名                                                                                           | 版本                                                                                                                                   | 适用场景                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)               | [![npm](https://img.shields.io/npm/v/vite-plugin-vue-static?color=10b981)](https://www.npmjs.com/package/vite-plugin-vue-static)       | **推荐主入口**：接入 Vite 8 构建单页或多页静态站点                                                                            |
| [`@vue-static-template/markdown`](https://www.npmjs.com/package/@vue-static-template/markdown) | —                                                                                                                                      | 可选官方内容扩展：在 `src/pages/` 下直接编写 `.md` 页面、`validateFrontmatter` 校验、`usePage().headings` 目录和 `getPages()` |
| [`@vue-static-template/use`](./packages/use/README.md)                                         | —                                                                                                                                      | 可选官方组合式函数：事件监听、元素观察、本地存储、防抖节流和可取消的异步请求，自动随组件清理                                  |
| [`create-vue-static`](https://www.npmjs.com/package/create-vue-static)                         | —                                                                                                                                      | 零交互脚手架：`pnpm create vue-static my-site --template minimal\|blog`（内置 `dev` / `verify` / `build` 工作流）             |
| [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)         | [![npm](https://img.shields.io/npm/v/@vue-static-template/node?color=0ea5e9)](https://www.npmjs.com/package/@vue-static-template/node) | 脱离 Vite 的 Node.js 编程式编译（邮件模板、PDF、离线报表）                                                                    |
| [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core)         | [![npm](https://img.shields.io/npm/v/@vue-static-template/core?color=64748b)](https://www.npmjs.com/package/@vue-static-template/core) | 纯编译内核，含零 Node.js 依赖的 `./browser` 浏览器编译入口                                                                    |

## 核心能力

| 能力                    | 说明                                                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **人类可读模块化产物**  | 按 `assets/{css,js,images,fonts}`（Layout A）输出纯 HTML、CSS 和可读业务 JS（页面、组件、组合式函数和工具清晰分目录，默认零十六进制哈希），方便前后端直接维护；纯静态页 0 B JS，支持 `strictStatic` 零脚本门禁        |
| **精简 Vue 3.5 子集**   | 脚本固定 `<script setup lang="ts">`（纯静态模板可省略），对齐 Volar、Oxlint 和 Oxfmt 工具链，支持现代原生 `<style>`、`<style scoped>` 与零 VDOM 源码 `.vue` 组件库（不引入 `vue` 虚拟 DOM 运行时）                    |
| **三档按需深层响应式**  | 纯静态页 0 B JS；可证明安全的局部标量 `ref` / `computed` 编译期擦除（0 B 共享运行时）；涉及 Object、Array、`Map`、`Set` 深层修改、引用逃逸、`watch` 或 `useXxx` 时自动切换单份惰性深层 `Proxy` 内核（gzip 约 3.7 KB） |
| **细粒度 DOM 保活**     | 动态 `v-if` 分离分支切换与内部局部更新以保留输入框焦点与选区；带 `:key` 动态 `v-for` 零 VDOM 复用真实 DOM 行节点；动态块支持编译期内联展开无状态子组件，也支持挂载单根有状态子组件                                    |
| **多页 SSG 与数据门禁** | 基于 `src/pages/` 约定路由，支持嵌套 `layout.vue`、`[slug].vue` 加 `.paths.{ts,js,json}` 批量渲染、入口必填 Props 诊断（`[MISSING_REQUIRED_PROP]` 与 `strictProps`）、客户端 JS 来源归因（`reportStatic`）和 `files`  |
| **Vite 8 原生管线**     | 完整接入 Vite 8（Rolldown、Oxc 和 Lightning CSS），遵循 `build.target`、`build.minify`、`build.cssCodeSplit`、`build.cssMinify`、全局 CSS、UnoCSS 和任意 Vite 插件                                                    |

## 快速上手（Vite 8 插件）

### 1. 安装依赖

新项目推荐直接用脚手架生成（附带 `AGENTS.md`、Oxlint `.oxlintrc.json`、`tsconfig.json` 和 `dev` / `verify` / `build` 工作流）：

```bash
pnpm create vue-static my-site --template minimal   # 或 --template blog
```

已有项目手动接入：

```bash
pnpm add -D vite vite-plugin-vue-static unocss
```

### 2. 配置 `vite.config.ts`

```ts
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // 全部 CSS 默认按 build.cssCodeSplit: true 合并输出并经 Lightning CSS 压缩；需要展开可读 CSS 时设为 false
    // cssCodeSplit: false, // 设为 false 时全站样式合并为单份 assets/css/style-[hash].css
    // cssMinify: false,
    // minify: true, // 业务 JS 默认保持展开可读；需要压缩整份业务 JS 时设为 true
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      cleanUrls: false, // 设为 true 可输出 <route>/index.html
      hash: 'external', // 默认公共 CSS、vendor、全局 CSS 及图片字体带哈希，页面级入口与业务 JS 保持可读名；可选 'all' | 'none'
      // strictProps: true, // 批量路由漏传必填 Props 时由告警升级为直接报错中止
      // strictStatic: ['blog/**', 'about.html'], // 设为 true 或路径列表时，匹配页面产出任何客户端 <script> 即报错拦截
      // reportStatic: true, // 构建时打印每页客户端 JS 与共享响应式内核的组件归因链路
      // files: () => ({ 'rss.xml': '<rss version="2.0"></rss>' }),
    }),
  ],
})
```

### 3. 编写页面 `src/pages/index.vue`

```vue
<script setup lang="ts">
import { computed, definePageMeta, ref } from 'vite-plugin-vue-static'

definePageMeta({
  title: 'Hello Vue Static Template',
  description: '面向静态出包的 Vue 3 SFC 编译器',
  lang: 'zh-CN',
})

const count = ref(0)
const double = computed(() => count.value * 2)

function handleIncrement() {
  count.value++
}
</script>

<template>
  <main class="max-w-xl mx-auto py-16 px-6">
    <h1 class="text-3xl font-bold text-slate-900">Vue Static Template</h1>
    <p class="mt-4 text-slate-600">当前计数：{{ count }}（双倍：{{ double }}）</p>
    <button class="mt-6 px-4 py-2 rounded bg-emerald-600 text-white" @click="handleIncrement">
      点我加 1
    </button>
  </main>
</template>

<style scoped>
button {
  cursor: pointer;
}
</style>
```

> **语法子集与组件库边界**：`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel` 保持 Vue 3 原生全局写法（无需导入）；`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref`、`toValue`、`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent`、`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction` 和 `hydrateOnMediaQuery` 须从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入（亦支持 `unplugin-auto-import`）。本项目对齐 Vue 3.5 SFC 语法与 Volar、Oxlint 和 Oxfmt 工具链，不引入 VDOM 或劫持 `'vue'` 包：`.vue` 内禁止从 `'vue'` 导入运行时符号（触发 `UNSUPPORTED_VUE_IMPORT`，纯 `import type` 允许），支持遵循本框架零 VDOM SFC 子集的源码 `.vue` 组件库，不兼容依赖虚拟 DOM `h()`、运行时生命周期（`onMounted`）、`provide`/`inject` 或 `<Teleport>`/`<Transition>` 的传统运行时 Vue UI 组件库。局部无逃逸的标量基本值 `ref` / `computed` 编译期直接擦除（0 B 运行时）；涉及普通对象、数组、`Map`、`Set` 深层状态、引用逃逸、`watch` / `watchEffect`（默认 `flush: 'post'` 微任务批处理，支持 `flush: 'sync'` 与 `deep`）或外部 `use*` 组合式函数时，自动切换至单份惰性深层 `Proxy` 信号内核（Vite 按需 Tree-shaking 后 `gzip` 约 3.7 KB）。

运行 `vite build` 即可在 `dist/` 中输出静态站点产物：HTML 位于根目录和路由目录，其余资源统一归口至 `assets/{css,js,images,fonts}/`（CSS 默认按 `build.cssCodeSplit: true` 输出为单页 `assets/css/pages/<page>.css` 或多页 `assets/css/common-[hash].css` 加 `assets/css/pages/<page>.css`，每页最多 1～2 个 `<link>`；JS 归口至 `assets/js/{pages,components,composables,utils,vendor}/`）。

## 脱离 Vite 编程式编译（`@vue-static-template/node`）

```bash
pnpm add @vue-static-template/node
```

无需 Vite 即可在 Node.js 中编译 `.vue` 文件或源码字符串。编译结果纯内存返回 `{ html, body, css, styles, scripts, files, npmImports, usedFiles, meta, warnings }`，并保留标准裸 ESM 依赖供 `<script type="importmap">` 或下游打包器消费：

```ts
import { compileFile } from '@vue-static-template/node'

const result = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  template: true, // 使用内置 HTML5 壳（也可传文件路径或原始 HTML 字符串）
  inlineCss: true, // 邮件和 PDF 等单文件场景自动内联全部 CSS
  strictProps: true, // 批量邮件或报表漏传必填 Props 时抛出 [MISSING_REQUIRED_PROP] 中止
  props: { userName: '小明' },
})
```

## License

[MIT](./LICENSE)
