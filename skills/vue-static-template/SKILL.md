---
name: vue-static-template
description: 'Build static sites, landing pages, emails, and docs with Vue Static Template (`vite-plugin-vue-static`, `@vue-static-template/node`, `@vue-static-template/core`, and `@vue-static-template/markdown`) using its zero-VDOM Vue 3 SFC subset, `src/pages/` routing, nested `layout.vue`, `.paths.ts`, file endpoints (`*.ts`), and `files`. Use whenever creating, editing, configuring, or debugging a project powered by `vite-plugin-vue-static`, `@vue-static-template/node`, `@vue-static-template/core`, or `@vue-static-template/markdown`.'
---

# Vue Static Template

面向静态出包（SSG）的 Vue 3 SFC 编译器，采用三层核心包架构：`@vue-static-template/core`（纯编译内核及零 Node.js 依赖的 `./browser` 入口）、`@vue-static-template/node`（独立 Node.js 编程式编译包，零 Vite 依赖）和 `vite-plugin-vue-static`（仅维护 Vite 8 主线，要求 `vite >= 8.4.0`；HTML 与业务 JS 默认轻量排版可读，CSS 默认经 Vite 8 Lightning CSS 压缩，可经 `build.cssMinify: false` 关闭），另提供可选官方内容扩展包 `@vue-static-template/markdown` 和脚手架 `create-vue-static`。

## 新建项目（脚手架首选）

创建新项目优先执行零交互脚手架（默认生成 `.vue-static/**/*.d.ts` `tsconfig.json` 配置、推荐约束、`AGENTS.md` 以及 `dev` / `verify` / `build` 工作流；其中 `verify` 按 `check → typecheck → lint → build` 顺序执行，首次检查无需先启动 `vite dev`）：

```bash
# 最小纯静态站点模板
pnpm create vue-static my-site --template minimal

# 博客模板（含 Markdown 页面、目录和静态搜索）
pnpm create vue-static my-blog --template blog
```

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
   - **动态块、DOM 保活与组件内联边界**：静态 `v-if` / `v-for` 支持展开任意子 Vue 组件；依赖 `ref` / `computed` 的动态 `v-if` 分离分支条件切换与分支内部局部更新（命中分支未变时保留同分支 `<input>` 节点身份、输入文本、焦点与选区；注意 `v-html` 更新会替换容器内部子节点），带 `:key` 的动态 `v-for`（含嵌套于动态 `v-if` 内）通过零 VDOM 键值表按 key 复用真实 DOM 行节点并维护可变行闭包（可编辑动态列表务必写稳定 `:key`，否则触发 `[UNKEYED_EDITABLE_V_FOR]` 告警）。动态 `v-if` / `v-for` **支持编译期内联展开无状态子组件**（组件及其嵌套子组件不含 `ref`、`computed`、`watch`、`watchEffect`、`effect`、`useTemplateRef`、`useId` 或外部 `useXxx`，仅含 `defineProps` 解构默认值、`defineEmits` / 原生事件与透传属性、插值和 `<style scoped>`）；**有状态子组件与 `<component :is>` 在动态块内仍会触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`**（弹窗等有状态浮层请移至循环外复用，或改用原生 HTML/SVG 元素与 `v-show`）。
   - 属性只用 `:attr`、同名简写或 `v-bind="obj"`，禁止 `v-bind:attr` 和动态参数 `:[attr]`。原生表单元素支持 `v-model`（`<input type="number">` 自动按数值转换）；自定义组件支持 `v-model` 和 `v-model:arg`，以及 `.trim` 和 `.number` 修饰符。
   - 插槽只用 `#name`、`#name="{ item }"`、`<slot name="header">` 和静态 `<slot :name="staticExpr">`，禁止 `v-slot:`、`slot="..."`、动态插槽参数 `#[expr]` 以及依赖响应式状态的 `<slot :name="refVar">`。插值只用 `{{ expr }}`，禁止 `v-text`。
4. **轻响应式、组合式函数与宏导入**：
   - Vue 3 原生全局宏保持免导入：`defineProps<...>()`（Vue 3.5 解构默认值，禁止 `withDefaults()`）、`defineEmits<...>()` 和 `defineSlots<...>()`。`defineProps` 和 `defineEmits` 均支持内联字面量，以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型。父组件向子组件传递响应式 `props`（含组件 `v-model`）时，自动按需生成细粒度 `update()` 同步，静态传参保持 0 B 零开销。
   - 框架符号须从当前已安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入（亦支持可选 `unplugin-auto-import`）：可在浏览器和单测中运行的轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`；其中 DOM `effect()` 同步更新、`watch` / `watchEffect` 默认 `flush: 'post'` 微任务批处理并禁止 `flush: 'pre'`）以及编译期专用宏（`useTemplateRef`、`useId`、`usePage`、`href` 和 `definePageMeta`）。响应式原语和宏须单变量独立声明（禁止 `const a = ref(0), b = ref(1)` 合并写法），外部 `.ts`/`.js` 运行时导入编译期专用宏会在编译与构建期直接报错。本项目对齐 Vue 3 SFC 语法与 Volar、Oxlint 和 Oxfmt 工具链，不劫持 `'vue'` 包：`.vue` 内禁止从 `'vue'` 导入运行时符号（编译期触发 `UNSUPPORTED_VUE_IMPORT`，纯 `import type` 仍允许），`.vue` 外交由 Vite 原生处理。其中 `definePageMeta({ title, description, lang, canonical, meta, links })` 支持字符串字面量及构建期可静态求值的常量与模板字符串（如 `` `第 ${LATEST_ISSUE.issue} 期` ``），禁止引用 `ref` / `computed` 或浏览器运行时变量。
   - **三档按需轻响应式与深层 `Proxy` 内核**：
     - 纯静态页 / 纯静态组件输出 0 B JS；
     - 仅当局部 `ref` 初值与全部后续写入均为标量基本值、无别名或传参逃逸、无提前退出控制流内写入且 `computed` 纯局部可静态内联时，编译期彻底擦除响应式导入（0 B 共享运行时，生成代码经作用域感知分配器自动与用户同名函数消歧，并合并同一同步块内的连续重复更新）；
     - 当 `ref` 持有普通 Object、Array、`Map`、`Set`（含深层属性或集合方法修改）、存在引用逃逸、调用外部 `useXxx`（`/^use[A-Z]/`）组合式函数、`watch` 或 `watchEffect` 时，编译器自动按需共享单份零依赖惰性深层 `Proxy` 内核（`@vue-static-template/core/reactivity`，Vite 按需 Tree-shaking 后 `gzip` 约 2.5 KB，其中 `watch(ref, cb)` 默认仅观察 `.value` 整体替换，观察深层字段请用 `watch(() => ref.value.prop, cb)`），组合式函数独立去重输出至 `assets/js/composables/*.js`。
     - 返回 `ref` / `computed` 的浏览器组合式函数须严格遵循 `useXxx`（`/^use[A-Z]/`）命名规范，否则会被当作构建期静态数据求值并触发序列化错误；纯状态的本地 `useXxx(...)` 组合式函数会在构建期做保守初值探测以预渲染首屏静态 HTML（一旦触及浏览器全局或抛错则静默回退客户端空初始值，绝不中断构建）。从本地 `.ts` 模块导入的浏览器工具函数按需输出至 `assets/js/utils/*.js` 并保留原生 ESM 导入；**构建期依赖与浏览器工具须分 `.ts` 文件存放**，不要在同一 `.ts` 文件中混写依赖 `marked`/`shiki` 等构建期包的函数与浏览器函数，否则打包器会因副作用保守原则保留裸副作用导入并将构建期包拖入 `assets/js/vendor/`（`vite build` 末段会自动检测并告警此类裸副作用 `vendor` 导入及原始源文件路径）；也不要把 `localStorage` / `window` 读取赋给顶层普通 `const` 并在模板插值，应声明 `const state = ref('default')` + 顶层浏览器赋值或封装为 `useXxx()`。
   - 禁止 `reactive`、`toRefs`、`onMounted` 等生命周期、自定义指令，以及 Vue 运行时内置组件（`<Teleport>`、`<Transition>`、`<KeepAlive>` 和 `<component :is>`）。
5. **页面、路由宏、组件库与 Oxlint / Oxfmt**：
   - 唯一页面根目录为 `src/pages/`（不支持 `src/App.vue`）；嵌套布局使用同级或祖先 `layout.vue`。
   - **优先使用 `usePage()`、`href()` 和 `definePaths()`**：站内链接一律用 `href('/docs/[slug]', { slug })` 代替手动拼接 `rootPrefix` 或 `./xxx.html`，非页面静态文件（如 `llms.txt`、`assets/command-index.json`）在交互组件内用 `const page = usePage()` 再提取 `const rootPrefix = page.rootPrefix`（禁止解构 `const { rootPrefix } = usePage()`，会触发 `INVALID_USE_PAGE`；提取标量 `rootPrefix` 可避免整个 `page` 对象被序列化导致跨页重复变体）；Markdown 页面可通过 `usePage().headings` 在 `layout.vue` 中 0 B 静态渲染文章目录，通过 `markdown({ validateFrontmatter })` 和 `getPages(glob, { validateFrontmatter })` 接入 Zod、Valibot 或自定义校验函数统一校验并规范化 Frontmatter（失败报 `INVALID_FRONTMATTER`）；批量路由 `[param].paths.ts` 用 `definePaths()` 包装默认导出并在模板内调用 `href()` 渲染上一篇/下一篇链接。**`tsconfig.json` 的 `include` 必须包含 `.vue-static/**/*.d.ts`**，以启用自动生成的路由和参数类型检查。
   - 动态批量页 `[param].vue` 必须配同级 `[param].paths.{ts,js,json}`。入口模板与批量路由自动检查 `defineProps` 必填字段（`0`、`false`、`""` 和 `null` 视为已传参，缺失或 `undefined` 报 `[MISSING_REQUIRED_PROP]` 告警，配置 `strictProps: true` 可升级为直接报错中止）；需要强制守护全站或指定页面零客户端脚本时，可在 `vueStatic({ strictStatic: true | ['blog/**'], reportStatic: true })` 开启 `[STRICT_STATIC_VIOLATION]` 门禁与组件归因报告。非 HTML 静态端点（如 `rss.xml`、`llms.txt`、`search-index.json`）可直接写 `src/pages/*.ts` 文件端点（如 `src/pages/search-index.json.ts`），或通过插件的 `files` 选项返回 `{ [path]: content }` 虚拟映射。业务 JS（含组件初始 props）默认因 `build.minify: false` 保持展开可读，需要压缩整份业务 JS 可配置 Vite 原生 `build: { minify: true }`；大体积全局搜索索引或全量列表数据仍推荐拆为静态 JSON 端点按需 `fetch()`（`vite build` 会在内联数据超过 16 KB 时输出汇总提示）。
   - **静态搜索接入**：`< 100` 页站点推荐在 `src/pages/search-index.json.ts` 或 `vueStatic({ files })` 产出精简 JSON，搜索弹窗首次打开时按需 `fetch()`（首屏 `0 B` 索引数据）；`100+` 页文档站或知识库推荐构建后执行 `npx pagefind --site dist`（内置中文分词、零构建插件耦合），正文区标 `data-pagefind-body`、顶栏页脚标 `data-pagefind-ignore`，客户端用 `import(/* @vite-ignore */ `${rootPrefix}pagefind/pagefind.js`)` 按需动态加载。
   - 本框架支持遵循零 VDOM SFC 子集编写的源码 `.vue` 组件库，不兼容依赖 Vue VDOM `h()`、运行时生命周期（`onMounted`）、`provide`/`inject` 或 `<Teleport>`/`<Transition>` 的传统运行时 Vue UI 组件库。发布零 VDOM 源码 `.vue` 组件库时，在 `package.json` 的 `exports` 中按 `.vue` 子路径显式暴露组件（如 `"./LuButton.vue": "./src/LuButton.vue"`），并在组件样式中为 CSS 变量提供兜底值。组件库按消费范围选定唯一主包（面向 Vite 站点用 `vite-plugin-vue-static`，面向跨 Vite / Node 消费方用 `@vue-static-template/core`）；若 `.ts`/`.js` 组合式函数需在 Node.js 单测（Vitest）中避免加载编译器/插件主入口，可改用对应的 `./reactivity` 子路径（同时导出轻响应式原语与 `TemplateRef` 等类型），不要写 `from 'vue'`。在 Storybook 等真实 Vue 3（`@vitejs/plugin-vue`）预览环境中，可在 `viteFinal` 的 `resolve.alias` 中用数组正则将框架包精确映射回 `'vue'`（如 `{ find: /^vite-plugin-vue-static(?:\/reactivity)?$/, replacement: 'vue' }`，避免对象前缀匹配误改为 `vue/reactivity`）。
   - **Oxlint、Oxfmt 与 `vue-static check` 校验**：日常与 CI 推荐采用 Rust 原生 **Oxlint**（在 `.oxlintrc.json` 中开启 `typescript` 和 `vue` 插件，并在 `src/**/*.{ts,mts,js,mjs}` 通过 `jsPlugins` 接入 `vite-plugin-vue-static/oxlint` 拦截外部编译期宏导入）+ **Oxfmt**（`.oxfmtrc.json`）+ `pnpm exec vue-static check --full`（单一事实来源的 `.vue` 模板 ↔ 脚本双向静态校验、必填 Props、死链与大图检查，支持 `--format json` 结构化输出），并配合插件 `diagnostics.rules`（优先级高于 `strictProps` / `strictStatic`）和 `onDiagnostic` 回调接入自定义门禁。
   - **开发诊断面板和资源告警**：`vite dev` 期间访问 `/__vue-static/`（或 `/__vue-static/api/inspect.json`）可检查各页面的开发期估算体积、0 B 擦除档或运行时档判定结果、组件运行时归因链路和优化提示，点击源文件路径和行号可通过 Vite 内置 `/__open-in-editor` 直接跳源码（生产构建 0 B 注入）；构建期图片资源超过 `500 KB` 会触发 `[LARGE_IMAGE_ASSET]` 告警，建议压缩或转换为 WebP/AVIF。
6. **选包、类型与生产 CSS 策略**：
   - 完整静态站点用 `vite-plugin-vue-static`（仅维护 Vite 8 主线，`peerDependencies: { "vite": "^8.4.0" }`，直接复用 Rolldown `output.codeSplitting.groups` / `OutputChunk.imports` / Hook Filters、Vite 顶层 Oxc `parseSync` / `minify`、`OutputChunk.viteMetadata.importedCss`、Environment API 单实例 `ModuleRunner` 以及 `preprocessCSS` 和 Lightning CSS）。产物默认使用零依赖内置轻量排版器（`format: true`），如需高速定制产物格式化，可传入 ``format: async (code, parser) => (await oxfmt(`output.${parser}`, code)).code``。生产 CSS 遵循 Vite 原生 `build.cssCodeSplit` 与 `build.cssMinify`：默认 `cssCodeSplit: true` 下，单页站点合并为 1 份 `assets/css/pages/<page>.css`（零 CSS 不产出空文件），多页站点按保序布局前缀分组提取各布局组的共同头部样式为 `assets/css/common-[hash].css`、`assets/css/common-2-[hash].css` 等（避免无布局独立页面截断主布局公共样式，独立无布局页直接输出单份 `pages/<page>.css`）、各页剩余样式按层序合并为 `assets/css/pages/<page>.css`（批量路由共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式和同目录/多变体业务文件统一使用确定性可读命名 `shared.css`、`shared-2.css`、`<dir>-<comp>.js` 和 `<comp>-2.js`，默认 `hash: 'external'` / `'none'` 下业务文件零十六进制哈希，便于后端或 JSP 模板直接引用），每页严格保持 1～2 个 `<link>`；设为 `cssCodeSplit: false` 时全站合并为 1 份 `assets/css/style-[hash].css`（`index.html` 手写全局 CSS 自动隔离为 `assets/css/global-[hash].css` 防撞车；注意非 scoped 页面样式会全站共享）。全部 CSS 默认经 Vite 8 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 保留来源分段注释并展开可读；`hash: 'external'`（默认）对 `common`/`style`/`vendor`/全局 CSS 和图片字体加哈希，页面级入口与业务 JS 保持可读名（单页站点如需 CSS 强缓存可开启 `hash: 'all'` 或 `build.cssCodeSplit: false`）。`vite dev` 支持分级缓存失效（改 `.vue`/`.css` 不重跑 `.paths.ts`）和纯 CSS 原地热更新（无 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]`。
   - 脱离 Vite 的 Node.js 编程式编译（邮件 HTML、报表导出和自定义下游打包）使用 `@vue-static-template/node`（`compileFile`、`compileSource`、`createCompiler`、`createNodeResolver` 和 `injectHtmlShell`，内置 `[MISSING_REQUIRED_PROP]` 告警、`onWarn` 回调与 `strictProps?: boolean` 门禁），类型引用使用 `/// <reference types="@vue-static-template/node/client" />`。不要从 `vite-plugin-vue-static` 或 `@vue-static-template/*` 导入已移除的 `highlightCode` 和 `renderMarkdown`。
   - `@vue-static-template/node` 通过 Node.js 原生 ESM `import(data:...)` 执行 `.ts` 和 `.mts` 静态数据模块，并在调用 `clearCache()` 或单次无缓存 `compileFile()` 时递增版本戳。常规批处理复用 `createCompiler()`（不按次调用 `clearCache()`）共享同一模块条目，内存零增长；CLI 构建与低频开发、测试重载也不受影响。**切勿在 7×24 常驻 HTTP 服务进程中按请求调用 `clearCache()`（或对含 `.ts` 静态数据的模板按请求调用无缓存 `compileFile()`）**，因为 V8 进程级 ESM `ModuleMap` 无法驱逐旧 URL，内存会随重载次数增长；常驻服务确需周期性热重载 `.ts` 数据模块时，请放入可定期回收的 `node:worker_threads` 工作线程中编译。
