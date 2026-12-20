---
name: vue-static-template
description: 'Build static sites, landing pages, emails, and docs with Vue Static Template (`vite-plugin-vue-static`, `@vue-static-template/node`, and `@vue-static-template/core`) using its zero-VDOM Vue 3 SFC subset, `src/pages/` routing, nested `layout.vue`, `.paths.ts`, file endpoints (`*.ts`), and `files`. Use whenever creating, editing, configuring, or debugging a project powered by `vite-plugin-vue-static`, `@vue-static-template/node`, or `@vue-static-template/core`.'
---

# Vue Static Template

面向静态出包（SSG）的 Vue 3 SFC 编译器，采用三层包架构：`@vue-static-template/core`（纯编译内核及零 Node.js 依赖的 `./browser` 入口）、`@vue-static-template/node`（独立 Node.js 编程式编译包，零 Vite 依赖）和 `vite-plugin-vue-static`（仅维护 Vite 8 主线，要求 `vite >= 8.4.0`；HTML 与业务 JS 默认轻量排版可读，CSS 默认经 Vite 8 Lightning CSS 压缩，可经 `build.cssMinify: false` 关闭）。

## 查阅最新文档（权威入口）

动手编写配置、路由、API 或排查语法前，优先读取线上 `llms.txt` 索引，再按需只拉取涉及的单篇 Markdown 文档（避免猜测选项名或过时写法）：

- 文档索引：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 完整单文件文档（仅需通览全站时使用）：`https://bosens-china.github.io/Vue-static-template/llms-full.txt`

## 编写代码的核心红线（防踩坑速查）

即使处于离线环境，也必须遵守以下单一规范语法，否则编译期会直接报错：

1. **脚本块**：有脚本时必须使用 `<script setup lang="ts">`（纯静态模板组件可省略脚本块）。支持 `export interface` 和 `export type` 类型导出、表达式内 `as const` 等 TypeScript 断言以及同步静态纯函数调用。禁止裸 `<script>`、`<script setup>`、`<script lang="ts">`、顶层 `await`（异步数据加载请放入 `.ts` 数据模块或 `[param].paths.ts`）、Options API（`export default {}`）、JSX 和 TSX。
2. **样式块与资源导入**：只用现代原生 CSS（`<style>` 和 `<style scoped>`），支持相对路径 `@import`（按 CSS 语义原地内联）以及自动重写 CSS 中的相对 `url(...)` 资源，可按需配合 UnoCSS。跨路由或跨组件共享的独立外部 CSS 直接在 `<script setup lang="ts">` 写副作用导入 `import '@/styles/prose.css'`，按文件路径自动去重并按“外到内布局优先于当前页”的层叠顺序并入站点 CSS 产物（推荐将全站共享 CSS 或组件库公共 Token 放在根 `layout.vue` 副作用导入，以稳定进入 `common-[hash].css` 跨页复用），且保持 0 B JS。同时支持 `?raw`、`?url`、`?inline` 以及图片和字体等静态资源导入；若需使用 `?worker`、`.wasm?init` 或 `virtual:*`，请放入外部 `.ts` 模块交由 Vite 8（Rolldown）原生打包。禁止 `lang="scss"`、`lang="less"` 等预处理器以及 `<style module>`。
3. **指令唯一写法**：
   - **事件处理（高频踩坑）**：只用 `@event="handler"` 或 `@event="handler(args)"`（修饰符仅支持 `.prevent`、`.stop` 和 `.once`），**严禁内联赋值与匿名箭头函数**（如 `@click="query = ''"`、`@click="count++"`、`@click="() => open = false"` 会触发 `NO_INLINE_EVENT_ASSIGNMENT` / `NO_ANONYMOUS_EVENT_HANDLER`），必须抽成具名函数（如 `@click="clearQuery"`）。
   - **动态块与组件边界**：静态 `v-if` / `v-for` 支持展开任意子 Vue 组件；但依赖 `ref` / `computed` 的**动态 `v-if` / `v-for` 块内禁止嵌套子 Vue 组件**（会触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`），列表项推荐改用原生 HTML/SVG 搭配样式类或设计系统 CSS Token，组件显隐请静态渲染后用 `v-show` 切换。
   - 属性只用 `:attr`、同名简写或 `v-bind="obj"`，禁止 `v-bind:attr` 和动态参数 `:[attr]`。原生表单元素支持 `v-model`（`<input type="number">` 自动按数值转换）；自定义组件支持 `v-model` 和 `v-model:arg`，以及 `.trim` 和 `.number` 修饰符。
   - 插槽只用 `#name`、`#name="{ item }"`、`<slot name="header">` 和静态 `<slot :name="staticExpr">`，禁止 `v-slot:`、`slot="..."`、动态插槽参数 `#[expr]` 以及依赖响应式状态的 `<slot :name="refVar">`。插值只用 `{{ expr }}`，禁止 `v-text`。
4. **轻响应式、组合式函数与宏导入**：
   - Vue 3 原生 3 个宏保持全局免导入：`defineProps<...>()`（Vue 3.5 解构默认值，禁止 `withDefaults()`）、`defineEmits<...>()` 和 `defineSlots<...>()`。`defineProps` 和 `defineEmits` 均支持内联字面量，以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型。父组件向子组件传递响应式 `props`（含组件 `v-model`）时，自动按需生成细粒度 `update()` 同步，静态传参保持 0 B 零开销。
   - 框架符号须从当前已安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入（亦支持可选 `unplugin-auto-import`）：8 个可在浏览器和单测中运行的轻响应式原语（`ref`、`computed`、`watch`、`watchEffect`、`effect`、`isRef`、`unref` 和 `toValue`）以及 3 个仅限 `.vue` `<script setup>` 编译期使用的宏（`useTemplateRef`、`useId` 和 `definePageMeta`）。响应式原语和宏须单变量独立声明（禁止 `const a = ref(0), b = ref(1)` 合并写法），外部 `.ts`/`.js` 运行时导入编译期专用宏会在编译与构建期直接报错。本项目对齐 Vue 3 SFC 语法与 Volar、`eslint-plugin-vue` 和 Prettier 工具链，不劫持 `'vue'` 包：`.vue` 内禁止从 `'vue'` 导入运行时符号（编译期触发 `UNSUPPORTED_VUE_IMPORT`，纯 `import type` 仍允许），`.vue` 外交由 Vite 原生处理。其中 `definePageMeta({ title, description, lang, meta })` 支持字符串字面量及构建期可静态求值的常量与模板字符串（如 `` `第 ${LATEST_ISSUE.issue} 期` ``），禁止引用 `ref` / `computed` 或浏览器运行时变量。
   - 未使用外部 `useXxx` 组合式函数、`watch` 和 `watchEffect` 的组件会在构建期擦除响应式导入（0 B 运行时）。返回 `ref` / `computed` 的浏览器组合式函数须严格遵循 `useXxx`（`/^use[A-Z]/`）命名规范，否则会被当作构建期静态数据求值并触发序列化错误。从本地 `.ts` 模块导入的浏览器工具函数按需输出至 `assets/js/utils/*.js` 并保留原生 ESM 导入；**构建期依赖与浏览器工具须分 `.ts` 文件存放**，不要在同一 `.ts` 文件中混写依赖 `marked`/`shiki` 等构建期包的函数与浏览器函数，否则打包器会因副作用保守原则保留裸副作用导入并将构建期包拖入 `assets/js/vendor/`（`vite build` 末段现已自动检测并告警此类裸副作用 `vendor` 导入及原始源文件路径）。调用外部 `useXxx` 组合式函数（如 `import { useDark } from '@/composables/useDark'`）、`watch` 或 `watchEffect` 时，自动按需共享单份压缩后约 1.5 KB 的轻信号内核（`@vue-static-template/core/reactivity`），组合式函数独立去重输出至 `assets/js/composables/*.js`。
   - 禁止 `reactive`、`shallowRef`、`toRefs`、`onMounted` 等生命周期、自定义指令，以及 Vue 运行时内置组件（`<Teleport>`、`<Transition>`、`<KeepAlive>` 和 `<component :is>`）。
5. **页面、组件库与 ESLint**：
   - 唯一页面根目录为 `src/pages/`（不支持 `src/App.vue`）；嵌套布局使用同级或祖先 `layout.vue`（自动注入 `currentPath`、`pageTitle` 和 `rootPrefix`）。
   - 动态批量页 `[param].vue` 必须配同级 `[param].paths.{ts,js,json}`；非 HTML 静态端点（如 `rss.xml`、`llms.txt`、`search-index.json`）可直接写 `src/pages/*.ts` 文件端点（如 `src/pages/search-index.json.ts`），或通过插件的 `files` 选项返回 `{ [path]: content }` 虚拟映射。业务 JS（含组件初始 props）默认因 `build.minify: false` 保持展开可读，需要压缩整份业务 JS 可配置 Vite 原生 `build: { minify: true }`；大体积全局搜索索引或全量列表数据仍推荐拆为静态 JSON 端点按需 `fetch()`（`vite build` 会在内联数据超过 16 KB 时输出汇总提示）。
   - 发布零 VDOM 源码 `.vue` 组件库时，在 `package.json` 的 `exports` 中按 `.vue` 子路径显式暴露组件（如 `"./LuButton.vue": "./src/LuButton.vue"`），并在组件样式中为 CSS 变量提供兜底值。组件库按消费范围选定唯一主包（面向 Vite 站点用 `vite-plugin-vue-static`，面向跨 Vite / Node 消费方用 `@vue-static-template/core`）；若 `.ts`/`.js` 组合式函数需在 Node.js 单测（Vitest）中避免加载编译器/插件主入口，可改用对应的 `./reactivity` 子路径（同时导出 8 个原语与 `TemplateRef` 等类型），不要写 `from 'vue'`。在 Storybook 等真实 Vue 3（`@vitejs/plugin-vue`）预览环境中，可在 `viteFinal` 的 `resolve.alias` 中用数组正则将框架包精确映射回 `'vue'`（如 `{ find: /^vite-plugin-vue-static(?:\/reactivity)?$/, replacement: 'vue' }`，避免对象前缀匹配误改为 `vue/reactivity`）。
   - ESLint 直接复用 `eslint-plugin-vue`（`flat/essential`）与 `typescript-eslint`，按需关闭 `vue/multi-word-component-names`、`vue/require-v-for-key`、`vue/no-v-html` 和 `vue/no-textarea-mustache` 即可，无需自定义插件。
6. **选包、类型与生产 CSS 策略**：
   - 完整静态站点用 `vite-plugin-vue-static`（仅维护 Vite 8 主线，`peerDependencies: { "vite": "^8.4.0" }`，直接复用 Rolldown `output.codeSplitting.groups` / `OutputChunk.imports` / Hook Filters、Vite 顶层 Oxc `parseSync` / `minify`、`OutputChunk.viteMetadata.importedCss`、Environment API 单实例 `ModuleRunner` 以及 `preprocessCSS` 和 Lightning CSS）。产物默认使用零依赖内置轻量排版器（`format: true`），如需 Prettier 兼容且约 30 倍提速的产物格式化，可传入 ``format: async (code, parser) => (await oxfmt(`output.${parser}`, code)).code``。生产 CSS 遵循 Vite 原生 `build.cssCodeSplit` 与 `build.cssMinify`：默认 `cssCodeSplit: true` 下，单页站点合并为 1 份 `assets/css/pages/<page>.css`（零 CSS 不产出空文件），多页站点自动提取全站共同头部前缀合并为 `assets/css/common-[hash].css`、各页剩余样式按层序合并为 `assets/css/pages/<page>.css`（批量路由共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式和同目录/多变体业务文件统一使用确定性可读命名 `shared.css`、`shared-2.css`、`<dir>-<comp>.js` 和 `<comp>-2.js`，默认 `hash: 'external'` / `'none'` 下业务文件零十六进制哈希，便于后端或 JSP 模板直接引用），每页最多 1～2 个 `<link>`；设为 `cssCodeSplit: false` 时全站合并为 1 份 `assets/css/style-[hash].css`（`index.html` 手写全局 CSS 自动隔离为 `assets/css/global-[hash].css` 防撞车；注意非 scoped 页面样式会全站共享）。全部 CSS 默认经 Vite 8 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 保留来源分段注释并展开可读；`hash: 'external'`（默认）对 `common`/`style`/`vendor`/全局 CSS 和图片字体加哈希，页面级入口与业务 JS 保持可读名（单页站点如需 CSS 强缓存可开启 `hash: 'all'` 或 `build.cssCodeSplit: false`）。`vite dev` 支持分级缓存失效（改 `.vue`/`.css` 不重跑 `.paths.ts`）和纯 CSS 原地热更新（无 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]`。
   - 脱离 Vite 的 Node.js 编程式编译（邮件 HTML、报表导出和自定义下游打包）使用 `@vue-static-template/node`（`compileFile`、`compileSource`、`createCompiler`、`createNodeResolver` 和 `injectHtmlShell`），类型引用使用 `/// <reference types="@vue-static-template/node/client" />`。不要从 `vite-plugin-vue-static` 或 `@vue-static-template/*` 导入已移除的 `highlightCode` 和 `renderMarkdown`。
