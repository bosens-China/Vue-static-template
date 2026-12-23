# Vue Static Template · 仓库开发约束

> 面向本仓库维护者与 AI Agent 的工程护栏。外部使用者查阅插件用法请看 `skills/vue-static-template/SKILL.md` 与线上 `llms.txt`；产品设计基线见 `docs/index.md` 与 `docs/PRD.md`。

## 1. 产品定位与非目标红线

- 本项目是**编译期 Vue 3 静态出包（SSG）编译器**，采用三层核心包架构（`@vue-static-template/core` + `@vue-static-template/node` + `vite-plugin-vue-static`）、可选官方内容扩展包 `@vue-static-template/markdown` 和组合式函数包 `@vue-static-template/use`，并配套零依赖脚手架 `create-vue-static`。站点构建交付 Layout A 产物（`assets/{css,js,images,fonts}/`）：HTML 和业务 JS 默认经内置轻量排版保持可读（支持通过 `format` 回调接入自定义格式化器），CSS 默认开启 Vite 8 原生 Lightning CSS 压缩（可通过 `build: { cssMinify: false }` 切换为展开可读）。
- **明确不做**：
  - 不引入 VDOM、客户端水合、SPA 客户端路由或局部 DOM 替换脚本，且不劫持 `'vue'` 包（本项目仅对齐 Vue 3 SFC 语法与 Volar、Oxlint 和 Oxfmt 等工具链，`.vue` 外交由 Vite 原生解析）；
  - 不对标 EJS / Eta 类高并发 HTTP 请求级服务端模板渲染（但支持经由独立包 `@vue-static-template/node` 的 `compileFile()` / `compileSource()` / `createCompiler()` 进行邮件 HTML 模板、报表导出、自定义流水线等 Node.js 离线/低频编程式编译）；
  - 不在核心编译器或 Vite 插件包内绑定 Markdown、代码高亮等文档内容库（如 `shiki`、`marked`），可选 Markdown 页面支持统一通过独立包 `@vue-static-template/markdown` 与 `extensions: [markdown()]` 钩子接入；
  - 不维护重型 ESLint 生态与自定义模板解析器：`.vue` 模板与脚本双向静态校验统一沉淀在 `@vue-static-template/core` 的 `checkSfc()` 与 `vue-static check`（单一事实来源），通用 JS/TS/Vue 脚本检查采用 Rust 原生 Oxlint（并经 `vite-plugin-vue-static/oxlint` 提供外部编译期宏导入检测）。
- **工程实现原则**：涉及语法解析、CSS 处理、模块解析与资源重写时，优先复用成熟库和 Vite / PostCSS / `@vue/compiler-sfc` 原生能力，避免手写脆弱的正则或字符串拼接方案；插件层保持「纯 TS 编排 + 宿主 Rust N-API 原生能力 + Rolldown Hook Filters（`filter: { id, code }`）」架构，不迁移为 `.wasm` 插件，也不在大版本内保留旧小版本特性嗅探双分支；调用 Oxc `parseSync` 仅做语法校验或提取 `import`/`export`/`import.meta` 元数据时，须只读 `res.errors` 或 `res.module` 而严禁访问 `res.program`（避免整棵 AST 跨界 JSON 反序列化）。
- **拒绝头疼医头打补丁（对齐根因与行业标准模型）**：修复缺陷、优化产物体积或收敛边界问题时，严禁只针对单一复现加拍脑袋阈值、文件名特判或表层绕路补丁；动手前须先上浮一层定位结构性根因，对照主流编译器与构建工具（如 Vite / Rolldown、Next.js、Astro、VitePress、Svelte / Solid、Marko / Qwik）处理同类问题的标准模型（如按布局/前缀树分层拆包、基于作用域与数据流证明安全才做编译期擦除），在架构方案沟通中简明交代标准做法依据。

## 2. 单一规范 SFC 语法

- **脚本块唯一写法**：存在脚本块时仅允许 `<script setup lang="ts">`，严禁裸 `<script>`、Options API、JSX 和 TSX（纯静态组件可省略脚本块）。
- **样式块唯一写法**：仅允许现代原生 `<style>` 和 `<style scoped>` 搭配 UnoCSS，支持相对 `url(...)` 资源重写以及 `<script setup>` 副作用共享 CSS 导入，严禁 SCSS、Less 等预处理器。
- **指令与宏**：只用 `@event="fn"` 或 `@event="fn(arg)"`（禁止内联赋值与匿名箭头函数）、`:attr` 或 `v-bind="obj"`、`#name`、`{{ expr }}`；`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel` 保持 Vue 3 原生全局宏（无需导入），`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref`、`toValue`、`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent`、`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction` 和 `hydrateOnMediaQuery` 须从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入（`.vue` 内从 `'vue'` 导入运行时符号会在编译期触发 `UNSUPPORTED_VUE_IMPORT`，纯 `import type` 仍允许；亦支持可选 `unplugin-auto-import`）；DOM `effect()` 保持同步更新以确保 0 B 擦除档与信号档一致（动态 `v-if`/`v-for` 内 `useTemplateRef` 在两档均通过同步 getter 实时绑定与清空），`watch` / `watchEffect` 默认采用微任务批处理（`flush: 'post'`）并支持 `deep: boolean | number` 和 `flush: 'sync'`（配 `nextTick()`，禁止语义不一致的 `flush: 'pre'`）；响应式原语与宏须单变量独立声明（禁止合并多声明器），编译期专用宏（`useId`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent` 和 `hydrateOn*`）禁止在外部 `.ts`/`.js` 做运行时导入；返回 `ref`/`computed` 的浏览器组合式函数须遵循 `useXxx`（`/^use[A-Z]/`）命名规范；`definePageMeta` 支持 `title`、`description`、`lang`、`canonical`、`meta` 和 `links`（构建期静态常量、props 和模板字符串，禁止响应式状态与运行时全局对象），插件层提供 `site` 与 `metaDefaults`；动态 `v-if` 分离分支切换与分支内部局部更新，带 `:key` 的动态 `v-for` 按键值表复用真实 DOM 行节点与焦点，动态 `v-if`/`v-for` 支持内联展开无状态纯展示与原生事件透传子组件，并支持挂载单根有状态子组件（按 `:key` 复用，无 `:key` 时按位置复用，切换分支或删行时自动清理）；`defineAsyncComponent`、多根有状态子组件、复杂动态插槽和动态挂载模板内的 `useId()` 触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`，`<component :is>` 触发 `NO_DYNAMIC_COMPONENT`；生成代码标识符经统一作用域感知分配器与用户脚本消歧；可证明安全的局部标量基本值 `ref`/`computed` 组件保持 0 B 编译期擦除（并合并同块连续重复更新），涉及普通 Object、Array、`Map`、`Set` 深层状态、引用逃逸、`shallowRef`、`nextTick`、外部 `useXxx` 组合式函数、`watch` 或 `watchEffect` 的组件自动按需切换至单份共享的零依赖惰性深层 `Proxy` 响应式内核（`@vue-static-template/core/reactivity`）；面向本框架的零 VDOM `.vue` 组件库在 `.ts`/`.js` 组合式函数中应从 `@vue-static-template/core/reactivity`（或框架安装包）导入响应式原语而非 `'vue'`，确保 Dev（`optimizeDeps`）与 Build 共用单份响应式实例；入口模板与批量路由 `.paths.*` 内置必填 Props 缺失校验（`[MISSING_REQUIRED_PROP]`，支持 `strictProps: true` 严格抛错）；诊断对象 `CompileDiagnostic` 携带 `frame`、`hint` 和 `docsUrl`，核心提供非抛出多错误聚合接口 `checkSfc()`，插件支持 `diagnostics.rules` / `onDiagnostic` 统一配置及 `vue-static check`（`--full`、`--format json`）；支持单根静态组件属性与原生事件透传；禁止 `reactive`、生命周期钩子与 Vue 运行时内置组件。
- **类型与事件补充**：`definePaths`、`usePage` 和 `getPages` 的泛型约束放宽为 `extends object`，可直接使用普通 TS `interface`；`VueStaticRouteRegistry` 为全局接口，由 `.vue-static/routes.d.ts` 经 `declare global` 增强，`href()` 对零参数路由只需 1 个参数；模板内 `emit('x')` 与 `$emit('x')` 在擦除档与信号档统一改写为回调调用，动态事件名和把 `emit` 当值传递触发 `INVALID_DEFINE_EMITS`；`<style>` 内 `v-bind()` 触发 `NO_CSS_V_BIND`（改用 `:style="{ '--accent': accent }"` 加 `var(--accent)`）。

## 3. 内核跨运行时与构建层约束

- **三层包边界与核心浏览器兼容**：
  - `packages/core`（`@vue-static-template/core`）：纯编译内核，严禁包含文件系统读取或 HTML 壳组装；核心编译路径不得直接依赖 `node:*` 或原生 `oxc-*`，统一经由 `CompilerRuntime` 适配层隔离，双端共用零依赖内置轻量排版器，保证 `@vue-static-template/core/browser` 无 Node.js 泄漏；`exports['.']` 与上层两包对齐提供 `"browser": "./dist/reactivity.js"` 条件，三层包的 `./reactivity` 子入口均同步导出 `type TemplateRef`；编译期静态求值（如 `definePageMeta`）不得依赖 Node 下 `ReferenceError` 兜底，须在求值前显式拦截 `BROWSER_SIDE_EFFECT_GLOBALS`、`process` 和 `globalThis`，确保 Node 与 Browser 入口校验一致。
  - `packages/node`（`@vue-static-template/node`）：独立 Node.js 编程式编译包，零 Vite 依赖、纯内存返回 `NodeCompileResult`（不强制写盘）；提供 `compileFile`、`compileSource`、`createCompiler`（内置共享 `CompilePageCache`）、`createNodeResolver`（支持 `.vue`、`.css`、静态资源、`.json`、`.ts`、`.mts`、`.js`、`.mjs`、`.cjs`、`alias`、`resolveAssetUrl` 和 `node_modules` 包）及 `injectHtmlShell`，暴露 `./client` 和 `./reactivity` 子入口，支持可选 `template`、`inlineCss` 以及 `htmlAttrs`、`head` 和 `body` 结构化注入，并保留标准裸 ESM 依赖（支持 `resolveImport` 重写）。
  - `packages/create-vue-static`（`create-vue-static`）：零运行时依赖脚手架（`pnpm create vue-static <dir> --template minimal|blog`），给出目录时零交互；每个模板附带 `AGENTS.md`、`.oxlintrc.json`、含 `.vue-static/**/*.d.ts` 的 `tsconfig.json` 和 `check`/`lint`/`typecheck` 脚本，并须通过 `vite build`、`tsc`、`oxlint` 与 `vue-static check --full`。
  - `packages/vite-plugin`（`vite-plugin-vue-static`）：仅维护 Vite 8 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等 8.x 版本，不保留旧版兼容兜底分支），直接复用 6 项原生能力：Rolldown `output.codeSplitting.groups` / `OutputChunk.imports`（零二次解析生成 `modulepreload` 与裸副作用 `vendor` 预筛选）、Vite 顶层 Oxc `parseSync` / `minify`、Rolldown 原生 Hook Filters（`filter: { id }`）、`OutputChunk.viteMetadata.importedCss`、Environment API 单实例 `ModuleRunner`（`RunnableDevEnvironment.runner.import` 统一加载 `.paths.ts`、`.ts` 静态端点和静态数据模块），以及 `preprocessCSS` 与 Lightning CSS（`build.cssMinify`、`build.cssTarget` 和 `css.lightningcss`）。严禁将 `'vue'` 加入 `BROWSER_FRAMEWORK_IDS` 或 `resolve.alias`（`.vue` 外交由 Vite 原生处理）；仅对自家框架包配置 `optimizeDeps.exclude` 并在非 SSR 场景放开外部包/monorepo 重定向（同时严守 `!isSsr` 保护 `.paths.ts` 与 `ModuleRunner`），确保 `.vue` 组件、`.ts`/`.js` 组合式函数及第三方源码组件库在开发和构建期共享单份响应式内核实例。开发期内置零依赖编译面板 `<base>__vue-static/`（`devtools?: boolean`，默认开启，生产构建 0 B 注入）与 `<base>__vue-static/api/inspect.json`，编程式 `inspectSite()` 与 CLI `vue-static inspect [--format json]` 共用同一份页面体积、组件响应式档位和擦除原因数据。
- **缓存与路径边界**：
  - 共享 `CompilePageCache` 仅用于磁盘文件路径编译，内联源码编译（`compileSource`）不得复用或污染磁盘路径缓存；
  - 绑定在 `CompilerRuntime` 上的 AST / 自由标识符 / TS 剥离 / 排版记忆化缓存须保持容量与单条体积有界，返回 `Set` 等可变集合时必须克隆副本防止调用方原地污染；
  - `vite dev` 分级失效（`invalidatePagesOnly`）、HMR 重编译探测及非页面文件的 `watcher` `add`/`unlink` 须同步调用 `resetResolver()` 清空 `resolveImport` 负缓存（仅保留 `cachedRoutes` 与 SSR `evaluatedModules`）；`@vue-static-template/node` 的静态 `.ts` 数据缓存（`dataCache` 与保留 `usedLocalRewrite` 的 `compiledUrls`）须随按 `(rootDir, alias, resolveAssetUrl)` 隔离的 resolver 实例持有，严禁跨配置共用扁平路径缓存；
  - `ComponentIdentityRegistry.canonicalizeCollisions()` 分配目录前缀可读消歧名前，须先统一释放全部冲突组旧占用并恢复所有单文件组件的自然基名，确保任意路由编译顺序下产出一致的组件名与 `data-v-*`；
  - 非根组件（含 `layout.vue`）向交互子组件传递依赖自身 props、`usePage().rootPrefix` 别名（`const rootPrefix = page.rootPrefix`，`page-narrow.ts` 仅保留实际访问的键）或其可序列化派生常量的静态 prop 时，运行时须经 `prop-forward.ts` 保留符号表达式并擦除派生常量 TS 标注，防止跨目录层级重复打包组件变体（依赖 Node 函数或不可序列化值时安全回退序列化）；
  - Dev 模式 URL 基准统一以 `resolvedConfig.base.startsWith('/') ? resolvedConfig.base : '/'` 为准（兼容 CDN 绝对 URL `base`），`transformIndexHtml` 在 `post` 阶段重写 `<head>` 链接时须按去前导斜杠前缀防重拼，并同步覆盖 `/favicon.svg` 与 CDN `base` 回归用例。
- **产物分层策略**：
  - HTML 与业务 JS（含组件初始 props，分布于 `assets/js/pages/`、`assets/js/components/`、`assets/js/composables/` 和 `assets/js/utils/`）经 Vite 8（Rolldown）编译后默认保持轻量排版可读（`format: true`、`build.minify: false`）；默认 `hash: 'external'` 与 `hash: 'none'` 下所有业务 HTML、页面 CSS 和业务 JS 文件名零十六进制哈希，跨页共享样式、同名组件和静态变体统一采用确定性可读命名（`shared.css`、`shared-2.css`、`<dir>-<comp>.js` 和 `<comp>-2.js`，便于 JSP 与后端模板维护，需要全量哈希时可开启 `hash: 'all'`）；如需压缩整份业务 JS 可配置 Vite 原生 `build: { minify: true }`；
  - `vite build` 末段经 Oxc AST（`report/`）扫描超过 `16 KB` 的业务 JS 内联常量/组件 init 传参、重复组件变体，以及因构建期包与浏览器工具混写在同一 `.ts` 模块而残留的裸副作用 `vendor` 导入（告警附原始相对源路径），并在终端提示拆分独立工具模块或迁移至静态 JSON 端点按需 `fetch()`；构建产物、`public/` 和 `check --full` 扫描的图片超过 `500 KB`（`largeImageThreshold` 可调）时触发 `[LARGE_IMAGE_ASSET]` 告警（可经 `diagnostics.rules` 设为 `error` 或 `off`）；同时支持按页面追踪客户端 JS 与共享响应式内核来源归因（`reportStatic`），以及通过 `strictStatic`（全站 `true` 或路径匹配列表）对意外产出客户端 `<script>` 的页面触发 `[STRICT_STATIC_VIOLATION]` 门禁拦截；
  - 生产构建 CSS 输出遵循 Vite 原生 `build.cssCodeSplit` 与 `build.cssMinify`：默认 `cssCodeSplit: true` 下，单页站点合并为 1 份 `assets/css/pages/<page>.css`（零 CSS 不产出空文件），多页站点按保序布局前缀分组提取各布局组共同头部前缀（如 UnoCSS、`transitions`、`shared` 与对应布局样式）合并为 `assets/css/common-[hash].css`、`assets/css/common-2-[hash].css` 等（独立无布局页直接输出单份 `pages/<page>.css`，不被其截断主布局公共底座），各页剩余样式按原层序合并为 `assets/css/pages/<page>.css`（批量路由 `[slug].vue` 共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式与多变体使用 `shared.css`、`shared-2.css` 和 `<page>-2.css` 确定性可读命名），每页严格保持 1～2 个 `<link>`；设为 `cssCodeSplit: false` 时全站合并为唯一 1 份 `assets/css/style-[hash].css`（若 `index.html` 含手写全局 CSS，自动隔离为 `assets/css/global-[hash].css` 防撞车；非 scoped 页面样式将全站共享）。全部 CSS 默认经 Vite 8 Lightning CSS 压缩（`build.cssMinify: true`），设为 `false` 时保留来源分段注释并展开可读；`vite dev` 支持分级缓存失效（改 `.vue`/`.css` 不清空路由表或重跑 `.paths.ts`）与纯 CSS 原地热更新（经 `vue-static:css-update` 无 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 的结构化 `styles[]` 保持不变；
  - `hash: 'external'`（默认）为跨页公共底座 `assets/css/common-[hash].css`、全站合并 `assets/css/style-[hash].css`、`assets/js/vendor/`、全局 CSS 及图片字体加内容哈希，页面级入口 `assets/css/pages/<page>.css` 与业务 JS 保持固定可读名（单页站点如需 CSS 强缓存可开启 `hash: 'all'` 或 `build.cssCodeSplit: false`）；第三方依赖由 Rolldown 自动 Tree-shaking 并经 Vite 8 `minify()` 压缩；
  - 多页切换性能依赖 `common-[hash].css` 加 `pages/<page>.css` 极少阻塞 `<link>`、`<link rel="modulepreload">`（拍平 ESM 串行瀑布）、原生 `Speculation Rules` 预渲染和 `120 ms` View Transitions（多页自动开启、单页自动关闭）。

## 4. 文档站（`site/`）与文案规范

- **组件库狗食**：优先复用 `@vue-static-template/lulu`（官方零 VDOM LuLu UI 源码组件库），持续验证外部零 VDOM `.vue` 组件库编译能力；站内导入统一使用 `@/` 别名。
- **全站宽屏对齐**：顶栏、页脚、首页、文档、API 和在线游乐场统一采用 `<LuContainer size="xl">`（`1440 px` 容器），保持大屏左右边线严格对齐。
- **文档结构与 AI 友好**：指南与 API 参考沿用 Vue 3 官方文档清晰结构（类型签名 → 详细说明 → 参数表 → 示例），由 `files` 选项自动产出 `llms.txt`、`llms-full.txt` 和单篇 `.md`；中文文案遵循 `chinese-article-writing`（中英文/数字/单位空格、并列顿号末项用「和」、短句克制、无 AI 套话）。
- **单一事实来源与模块化数据**：站点指南与 API 内容拆分至 `< 400` 行的模块化 `.ts` 数据文件（`site/src/data/{docs,api}/`），禁止堆叠巨型 `.json`；侧边栏导航、`.paths.ts` 与 `llms.ts` 统一由数据层驱动，避免硬编码导航和跨文档手写易漂移的精确符号计数。
- **Agent Skill 薄层约束（`skills/vue-static-template/SKILL.md`）**：`SKILL.md` 必须保持为薄入口层（控制在 `<= 4 KB`、短句分段，严禁单行塞入长段落），仅保留四类信息：线上 `llms.txt` 查阅指引、选包与脚手架入口、离线高频语法红线（一写就报错的顶层限制）以及改后校验命令。所有功能细节、API 参数、CSS/构建内部实现原理、进阶教程和边缘排错统一沉淀在 `site/src/data/`（由构建自动产出至 `llms.txt` 和单篇 `.md`），严禁随特性迭代向 `SKILL.md` 同步堆砌细节；仅在增删官方包或新增全局性顶层语法红线时，以 1～2 行短句更新 `SKILL.md` 并同步检查 frontmatter `description` 包清单。
- **协议展示约定**：`LICENSE` 与 `package.json` 保留作者 `yliu`，`README.md` 结尾仅保留 `[MIT](./LICENSE)`，不出现作者名。

## 5. 质量门禁与提交验证

- **类型、Lint 与排版**：零 `any`、零跳过检查注释；仓库统一使用 TypeScript 7（`tsgo`）、Oxlint（`.oxlintrc.json`，开启 `typescript` 和 `vue` 插件、`correctness` 错误级别、`no-explicit-any` 和 `no-unused-vars`，在 `site/src/**/*.{ts,mts,js,mjs}` 通过 `jsPlugins` 狗食 `vite-plugin-vue-static/oxlint` 的 `vue-static/no-external-compile-macro` 规则，`.vue` SFC 双向规则由 `vue-static check` 校验）与 Oxfmt（`.oxfmtrc.json`）。
- **体量硬红线**：
  - 所有源码、测试与文档文件严格 **`< 400` 物理行**（CI 由官方 `file-line-audit` + `.line-audit.json` 强制拦截）；
  - 所有非根目录直接文件数 **`<= 6` 个**。
- **验证命令**：改动涉及代码或构建配置时执行：
  ```bash
  pnpm build && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && SITE_BASE=/Vue-static-template/ pnpm build:site
  ```
  全站集成测试（如 `build-site.test.ts`）需显式保留充裕超时（30 s），避免 CI 2 核环境抖动。
