# Vue Static Template 产品基线（PRD）

- 状态：长期基线（已交付静态编译内核、轻响应式生成、Vite 8 多页和批量 SSG 插件（含原生 `build.assetsDir` 支持）、TypeScript 7.1 Content Mapper、Markdown 扩展、官方组合式函数包 `@vue-static-template/use`、开发编译面板、Oxlint 薄桥入口、`vue-static check`、`create-vue-static` 脚手架，以及零耦合四站拼装的 `sites/{home,framework,lulu,hooks}` 官方文档体系）
- 子文档：[支持语法清单](./prd/syntax-spec.md) · [自用体验与改进反馈](./dogfooding-feedback.md)

## 产品定位与目标

面向活动页、官网、文档站和静态交付页，构建一个**面向静态出包（SSG）的 Vue 3 SFC 编译器**：

1. **单一规范语法与组件库边界**：固定 Vue 3.5 及以上最精简的一套 `.vue` 写法，不维护历史兼容别名。对齐 Vue 3 SFC 语法与 VS Code 官方 Vue 插件（Volar）、Oxlint 和 Oxfmt 等编辑校验工具链，而非对齐 `vue` 运行时包：支持引入遵循本框架零 VDOM SFC 子集编写的源码 `.vue` 组件库，不直接兼容依赖虚拟 DOM 渲染函数（`h` / JSX）、运行时生命周期、`provide`/`inject` 或 `<Teleport>`/`<Transition>` 的传统运行时 Vue UI 组件库。
2. **默认生产压缩与按需可读交付**：Vite 站点构建默认遵循生产最佳实践——全量内容哈希（`hash: 'all'`）、安全 HTML 压缩（`minifyHtml: true`，保护 `<pre>`、`<code>`、`<textarea>`、`<script>` 与 `<style>`）、Vite 8 原生 JS 压缩（`build.minify` 默认开启，搭配 `bundleStrategy: 'auto'` 自动采用 `'compact'` 合并单页内亚 KB 胶水块）及 Lightning CSS 压缩（`build.cssMinify: true`）。需要后端或 JSP 模板直接阅读维护产物时，可通过关闭 `build.minify: false`、`build.cssMinify: false`、`minifyHtml: false` 与设置 `hash: 'external' | 'none'` 输出无/分层哈希、1:1 分块（`assets/js/{pages,components,composables,utils}/`）且经内置轻量排版器整理（或经 `format` 回调接入 Oxfmt/自定义格式化器）的可读产物；`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持可读排版默认。产物不含虚拟 DOM（VDOM）、水合注释（`<!--[-->`）和重型框架运行时。
3. **五级渐进 JS 产出阶梯**：
   - **纯静态组件**：直接展开为干净 HTML，产出 0 B 页面交互 JS、零 `<script>`、零 `modulepreload`；支持通过 `strictStatic` 强制校验 0 B 客户端 JS，并通过 `reportStatic` 追溯页面客户端脚本归因链路。
   - **简单局部标量交互（如计数器）**：当局部 `ref()` 初值与后续写入均为标量基本值、无别名或传参逃逸、无提前退出控制流内写入，且 `computed()` 依赖纯局部可内联时，编译期直接擦除响应式运行时并生成原生 DOM 更新函数（0 B 擦除，自动合并同一同步块内的连续重复更新）。
   - **深层响应式对象 / 集合 / 侦听 / 组合式函数**：当 `ref()` 持有普通 Object、Array、`Map` 或 `Set`（含深层属性与集合方法修改）、存在引用逃逸、使用 `watch()` / `watchEffect()` / `shallowRef()` / `nextTick()` / `defineModel()` 或调用外部 `use*` 组合式函数时，按需引入单份共享信号内核（`@vue-static-template/core/reactivity`，Vite Tree-shaking 后 `gzip` 约 3.7 KB），并将组合式函数输出为跨页复用的 `assets/js/composables/*.js`。
   - **动态 `v-if`/`v-for` 内单根有状态子组件**：按需生成挂载、更新与销毁逻辑（按 `:key` 复用，无 `:key` 时按位置复用，分支切换或删行时自动清理）；多根有状态子组件与 `<component :is>` 仍受编译期拦截（`NO_COMPONENT_IN_DYNAMIC_BLOCK` / `NO_DYNAMIC_COMPONENT`）。
   - **大型非首屏组件**：通过 `defineAsyncComponent()` 与 `hydrateOn*()` 按用户声明的策略延迟激活，首屏仅保留构建期 HTML。
4. **约定式多页与批量 SSG**：以 `src/pages/` 为唯一页面根目录，支持嵌套 `layout.vue`、`(group)/` 路由分组和 `404.vue`。同时支持 `[param].vue` 搭配 `.paths.{ts,js,json}` 批量生成页面、`definePageMeta`、跨页资源去重，以及原生 CSS 渐进式视图过渡。

## 长期设计原则

### 五条核心原则

今后评估新增 API 与编译优化时，统一遵循以下五条核心原则：

1. **Vue 语法兼容**：优先对齐 Vue 3.5 常用 SFC 语法与核心响应式语义，降低学习和迁移成本。
2. **轻量原生产物**：保持零 VDOM、纯静态页 0 B JS 和共享内核严格按需 Tree-shaking。
3. **两种编译模式行为一致**：0 B 擦除档与共享信号档必须保持相同的可观察行为（如 DOM 均同步更新、动态 `useTemplateRef` 同步绑定与清空）。
4. **内容优先**：围绕博客、文档、官网和知识库强化构建期页面上下文、类型安全链接和内容扩展体验。
5. **构建期解决问题**：能在编译期或 `vue-static check` 阶段完成展开、校验和诊断的问题，不留到浏览器运行时承担。

### 十条 DX 与 API 克制原则

在五条核心原则之上，所有面向使用者的 API、诊断、脚手架和文档遵循下面十条：

1. **最小充分 API**：只暴露「写页面」所必需的符号，宁可少而稳，不堆叠相似能力。
2. **单一推荐写法**：同一件事只有一种推荐方式，不保留别名和兼容分支，文档与脚手架只展示这一种。
3. **约定优先于配置**：`src/pages/`、`layout.vue`、`[param].paths.ts` 等目录与文件名即配置，选项只为真实分歧而设。
4. **原生 Web 优先**：能用 `<dialog>`、`<details>`、`popover`、原生表单和 CSS 解决的，不新增框架能力。
5. **组合优先于扩张**：新需求先用现有宏加普通 `.ts` 模块组合，组合不了再考虑新增。
6. **构建期优先**：数据、元信息、校验和展开都前移到构建期，浏览器只承担真正的交互。
7. **优化行为透明**：擦除、拆包和共享内核的触发原因都可经 DevTools、`inspect` 和 `reportStatic` 查到，不做黑盒优化。
8. **诊断优先于记忆**：不要求使用者背规则；误用时诊断给出错误码、代码片段和一轮自愈的正确写法。
9. **限制必须有理由**：每一条禁止写法都要写明原因和替代方案，无法说明的限制应当移除。
10. **扩展保持独立**：Markdown、高亮、校验库等内容能力通过独立包和 `extensions` 钩子接入，不进入核心编译器和 Vite 插件包。

### 新增公共 API 的四道门槛

新增任何公共 API 前必须同时通过下面四道门槛，缺一不可；未通过的需求以 Recipe 文档或独立扩展包落地：

| 门槛 | 问题                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------ |
| 1    | 不新增 API，现有宏、原生能力或普通 `.ts` 模块能否解决？                                          |
| 2    | 行为能否在构建期确定，并保持擦除档与信号档的可观察行为一致？                                     |
| 3    | 是否只有一种写法，不与既有能力形成「两种都对」或引入别名？                                       |
| 4    | 误用时是否有带错误码、代码片段和修复建议的诊断，并可被 `checkSfc()` 与 `vue-static check` 复用？ |

### 公共 API 三层心智模型与冻结边界

| 层级                               | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 面向场景                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 第一层：日常开发核心（12 个）      | SFC 编写核心（`ref`、`computed`、`defineProps`、`defineEmits`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`）+ 站点与内容入口（`vueStatic()`、`definePaths`、`markdown()`、`getPages`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 写页面、布局、组件和博客的全部常规需求        |
| 第二层：进阶按需                   | 业务按需响应式与组件能力（`shallowRef`、`watch`、`watchEffect`、`nextTick`、`useId`、`defineSlots`、`defineModel`、`defineAsyncComponent`、`hydrateOnVisible` 及其余 `hydrateOn*`）、独立扩展包 `@vue-static-template/use`、`markdown({ validateFrontmatter, highlight, components, containers, cache })`、插件治理选项（`files`、`site`、`metaDefaults`、`hash`、`cleanUrls`、`navigation`、`imageDimensions`、`timings`、`strictProps`、`strictStatic`、`reportStatic`、`diagnostics`）、TypeScript 7.1 Content Mapper（`tsc --noEmit --runExternalCode`）及 `vue-static check`（含 `--full` / `--watch` / `--timings`）与 `inspect`（含 `--verbose` / `--timings`）CLI | 具体需求出现或站点治理时查阅                  |
| 第三层：组件库、底层原语与框架扩展 | 响应式底层/组件库作者原语（`effect`、`onWatcherCleanup`、`isRef`、`unref`、`toValue`）+ 编程式编译与扩展 API（`@vue-static-template/node`、`@vue-static-template/core`、`CompilerRuntime`、`ContentExtension`、`vite-plugin-vue-static/tools` 的 `checkSite()`/`inspectSite()`）                                                                                                                                                                                                                                                                                                                                                                                          | 编写组件库、邮件/报表、自定义流水线和内容扩展 |

官方文档的 API 导航与 Recipes 均按这三层组织，新增文档先判断所属层级。**API 面收敛边界**：核心与插件不再轻易新增符号，新便捷能力优先沉淀为 Recipe 或独立按需扩展包 `@vue-static-template/use`。

### 冻结边界与需求评估漏斗

核心编译面和官方包矩阵已进入稳定收敛阶段，下列方向明确**冻结**，不再随零散需求扩张：

- **冻结响应式原语**：不新增 `reactive`、`readonly`、`toRefs` 等重型或别名原语，统一使用 `ref()` / `shallowRef()` / `computed()`。
- **冻结组件运行时模型**：不新增生命周期钩子（`onMounted` 等）和 `provide` / `inject`。
- **冻结延迟激活策略**：不新增除既有 4 种（`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction`、`hydrateOnMediaQuery`）之外的 `hydrateOn*` 策略。
- **冻结动态组件能力**：不扩展动态块内多根有状态子组件、`<component :is>` 或 `<KeepAlive>`。
- **冻结官方包数量**：不再新增官方 npm 包，新需求优先收敛到文档 Recipe 或现有独立扩展包。

任何新需求统一按以下漏斗自上而下评估，能由前一层解决的绝不进入下一层：

```text
原生 HTML / CSS / JS → 已有框架 API → 普通 .ts 模块 → Recipe 文档 → 已有扩展包 → 新增公共 API
```

### 诊断策略优先级

`diagnostics.rules[code]` 永远优先于便捷开关 `strictProps` 和 `strictStatic`（包括设为 `'warn'` 或 `'off'`），便捷开关再优先于诊断自带的默认级别；`LARGE_IMAGE_ASSET`、`MISSING_IMAGE_DIMENSIONS`（默认 `'off'`）、`OVERSIZED_IMAGE_DIMENSIONS`（默认 `'off'`，> 4096 px）、`LARGE_PAGE_SCRIPT`、`BROKEN_STATIC_LINK`、`MISSING_STATIC_ASSET`、`LARGE_INLINE_DATA` 和 `BARE_SIDE_EFFECT_VENDOR` 无便捷开关，仅受 `diagnostics.rules` 控制。

### 检查与构建边界

| 命令                             | 检查范围                                                                                                                                                                                                                                                                                                                                              | 典型场景                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `oxlint .`                       | JS / TS / `.vue` `<script>` 语法、常见错误与非 `.vue` 外部编译期宏误导入（`vite-plugin-vue-static/oxlint`）                                                                                                                                                                                                                                           | 编辑器即时 Lint 与毫秒级脚本检查           |
| `vue-static check`               | 复用 `@vue-static-template/core` 的 `checkSfc()`：SFC 语法与简写规范、宏约束、双向校验、外部编译期宏误用和可静态判断的路由冲突（支持 `--watch` / `-w` 监听复检与 `--timings`）                                                                                                                                                                        | 开发期快速自检、实时监听与 AI 修复闭环     |
| `vue-static check --full`        | 在快速检查基础上执行 `.paths.*` 与静态数据模块，检查批量路由必填 Props、静态链接/资源有效性和单页 `strictStatic`（支持 `--watch` 同步监听受支持图片扩展名与 `--timings`）                                                                                                                                                                             | CI 预检与提交前验收                        |
| `tsc --noEmit --runExternalCode` | 经 TypeScript 7.1 Content Mapper（`tsconfig.json` 配置 `contentMappers: [{ "package": "vite-plugin-vue-static" }]`）原生映射 `.vue` 模板、泛型组件、组件 Props/Emits、外部 `.vue` 组件库与 `href()` 路由类型，保留磁盘上已有的 `.vue-static/routes.d.ts`，冷启动时于内存中注入 `VueStaticInferredRouteMap` 并在 `tsc --watch` 与编辑器 LSP 中实时更新 | 零 `vue`/Volar 的原生 CLI 与编辑器类型检查 |
| `vite build`                     | 完整 Rolldown 拆包、CSS 提取压缩、最终 `strictStatic` 门禁、内联大数据与裸副作用 `vendor` 告警（支持 `timings: true` / `VUE_STATIC_TIMINGS=1` 分段耗时输出）                                                                                                                                                                                          | 正式生产出包                               |

`vue-static check --full` 与 `vite build` 另会对超过 `500 KB` 的图片触发 `[LARGE_IMAGE_ASSET]`；`.vue` 模板与脚本双向静态校验（含 `v-bind:`、`v-on:`、`v-slot:` 简写规范）以 `checkSfc()` 与 `vue-static check` 为单一事实来源，通用 JS/TS/Vue 脚本检查采用 Rust 原生 Oxlint（搭配 `vite-plugin-vue-static/oxlint` 拦截外部编译期宏导入），全量 `.ts` 与 `.vue` 类型检查统一采用 TypeScript 7.1 原生 `tsc --noEmit --runExternalCode`（经 `contentMappers` 接入，零 `vue`/Volar 依赖）；`vue-static inspect`（默认精简输出，`--verbose` 恢复完整源码与产物，及开发期 `/__vue-static/` 面板）用于查看页面体积与响应式档位，不属于门禁。`vue-static` CLI 仅保留 `check` 和 `inspect` 两个子命令，开启 `--format json` 时所有日志自动重定向至 `stderr` 以保证 `stdout` 为纯净 JSON，并在未注册 `vueStatic()` 时报 `MISSING_VUE_STATIC_PLUGIN`。脚手架项目提供 `dev` / `verify` / `build` 三条日常命令，其中 `verify` 依次执行 `check`、`typecheck`、`lint` 和 `build`。

## 核心架构基线

### 1. 编译层与工具链选型

- 仅支持**编译时使用**，不做运行时模板字符串解析。
- 模板和 SFC 切分复用官方 `@vue/compiler-sfc`；JS 和 TS 的语法树（AST）解析、类型擦除和源码改写采用 **`oxc-parser`、`oxc-transform` 和 `magic-string`**，兼顾性能并尽量保留用户原始代码风格和注释。
- **默认产物目标、Vite 8 主线策略与原生管线**：`vite-plugin-vue-static` 仅维护 **Vite 8** 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等后续 8.x 版本，不保留旧版兼容兜底分支），直接复用 6 项 Vite 8（Rolldown、Oxc 和 Lightning CSS）原生能力：Rolldown `output.codeSplitting.groups` 与 `OutputChunk.imports`（`generateBundle` 零二次解析生成 `<link rel="modulepreload">` 与裸副作用 `vendor` 预筛选）、Vite 顶层原生 Oxc `parseSync` 与 `minify`、Rolldown 原生 Hook Filters（`filter: { id }`）、`OutputChunk.viteMetadata.importedCss`（收集外部 `.ts` 和 `vendor` 导入的 CSS）、Vite Environment API 单实例 `ModuleRunner`（开发与构建期经 `RunnableDevEnvironment.runner.import` 统一加载 `.paths.ts`、`.ts` 静态端点和静态数据模块），以及 `preprocessCSS` 与 Lightning CSS。业务 JS 与第三方依赖统一交给 Vite 8（Rolldown）主流程打包、Tree-shaking，并遵循 `build.target`（默认 `baseline-widely-available`）、`build.minify`（跟随 Vite 8 原生默认开启压缩，`bundleStrategy: 'auto'` 随之采用 `'compact'`；设为 `false` 则切回 `'readable'` 1:1 拆包并经 `format` 保持业务 JS 可读）及任意用户 Vite 插件（如 Babel、SWC 或 `define`），不再维护私有的二次降级逻辑。HTML 生产构建默认启用 `minifyHtml: true` 安全压缩（开发服务器始终保持未压缩；设为 `false` 则经 `format` 保持缩进可读）。生产构建 CSS 遵循 Vite 原生 `build.cssCodeSplit`（默认 `true`：单页合并为 1 份 `assets/css/pages/<page>-[hash].css`，多页按保序布局前缀分组自动提取共享头部底座为 `assets/css/common-[hash].css`、次级布局组 `assets/css/common-2-[hash].css` 等，并合并各页剩余样式至 `assets/css/pages/<page>-[hash].css`，独立无布局页直接输出单份页面 CSS；设为 `false` 时全站合并为 1 份 `assets/css/style-[hash].css`，并将 `index.html` 全局 CSS 隔离为 `assets/css/global-[hash].css`）。全部 CSS 经 Vite 原生 `preprocessCSS` 走 PostCSS 管线并自动重写相对 `url(...)` 资源，同时默认启用 Lightning CSS 压缩（`build.cssMinify: true`，设为 `build: { cssMinify: false }` 可保留来源分段注释并展开可读）。`vite dev` 支持分级缓存失效（修改 `.vue` 或 `.css` 不清空路由表与 `.paths.ts` 求值缓存）与纯 CSS 原地热更新（仅样式变更时推送 `vue-static:css-update` 刷新 `<link rel="stylesheet">`，不触发 `full-reload`，生产构建 0 B 注入），`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]` 不变。
- **pnpm Workspace Monorepo（三层包架构）**：
  - `packages/core`（`@vue-static-template/core`）：纯编译内核（零文件系统与 HTML 壳组装），负责语法校验、`<template>` ↔ `<script>` 双向静态检查（`UNKNOWN_PAGE_PROPERTY`、`UNIMPORTED_COMPONENT`、`UNDECLARED_TEMPLATE_IDENTIFIER`、`UNMATCHED_TEMPLATE_REF`、`UNUSED_COMPONENT_IMPORT`、`UNUSED_SCRIPT_BINDING`、`INVALID_TEMPLATE_STRUCTURE`）、单层 `.vue` 桶文件静态解包、泛型组件（`<script setup lang="ts" generic="T">`）、必填 Props 静态提取、静态展开、嵌套布局包裹、`definePageMeta`、编译期 Owner Stack 调用链归因、纯状态 `useXxx` 保守初值试跑、批量子组件循环初始化与复杂动态行 `<template>` 克隆、作用域感知标识符消歧、条件安全擦除与细粒度原生 JS 生成、按需深层信号模式与内部嵌套资源作用域（`_createScope` / `_onScopeDispose`）及内部 `DomBlock` 原语、单根有状态子组件动态挂载/复用/销毁、按需 `data-v-*` scoped CSS 隔离、经 `StaticDataResolver.resolveImageDimensions` 可选注入静态本地 `<img>` 宽高、带代码片段/建议/文档链接的结构化诊断（`CompileDiagnostic`）、非抛出多错误聚合接口 `checkSfc()` 和双端一致的内置轻量排版（默认内置排版带每运行时有界缓存，支持自定义 `format` 回调接入 Oxfmt 或自定义格式化器，不强绑格式化依赖）。主入口导出 `compileSfc`、`compilePage`、`checkSfc`、`validateSfc`、`createCompilePageCache`、`createComponentIdentityRegistry`、`analyzeEntryRequiredProps`、`findMissingRequiredProps`、`validateEntryRequiredProps`、`enrichCompileDiagnostic`、`formatCompileDiagnostic`、`generateCodeFrame`、`formatCode`、`VueStaticCompileError`、`nodeRuntime`、`CompilerRuntime`，以及轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`；`useModel` 为仅供 `defineModel()` 编译产物调用的内部运行时辅助，并非 Vue 3 的 `useModel(props, name)`）与编译期宏（`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent`、`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction` 和 `hydrateOnMediaQuery`）；另提供零依赖双端单实例子入口 `@vue-static-template/core/reactivity`、`@vue-static-template/core/dom`（含孤岛容错 `safeMount`、keyed 头尾快路径协调、延迟激活激活前 props 缓冲/最多 3 次失败重试/多根与 `display: contents` 交互兼容及内部 `DomBlock`）、无 `node:*` 依赖的浏览器安全入口 `@vue-static-template/core/browser` 与 `./client` 类型声明（覆盖全局宏含 `defineModel`、`*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和静态资源）。
  - `packages/node`（`@vue-static-template/node`）：独立 Node.js 编程式编译包（零 Vite 依赖、纯内存返回 `NodeCompileResult`，不强制写盘）。导出 `compileFile`、`compileSource`、`createCompiler`（内置共享 `CompilePageCache`，并在会话内复用 `StaticDataResolver`、已编译 `.ts` 数据模块 `compiledUrls` 与默认本地模块转译结果）、`createNodeResolver`（支持 `.vue`、`.css`、静态资源、`.json`、`.ts`、`.mts`、`.js`、`.mjs`、`.cjs`、自定义 `alias`、`resolveAssetUrl` 和 `node_modules` 包）、`injectHtmlShell`，以及上述响应式原语和编译期宏，同时暴露 `./client` 和 `./reactivity` 子入口。内置入口模板必填 Props 缺失校验（`[MISSING_REQUIRED_PROP]`，区分键缺失/`undefined` 与合法的 `0`、`false`、`""`、`null`，支持 `onWarn` 回调与 `strictProps: true` 严格抛错）。未传 `template` 时返回干净 HTML 片段与内存 `files`；传入 `template`（`true`、文件路径或原始 HTML 字符串）时组装完整 HTML 文档；支持 `inlineCss`（邮件和 PDF 等单文件自包含）、`htmlAttrs`、`head` 和 `body` 结构化注入，并保留标准裸 ESM 依赖（支持 `resolveImport`），可直接配合浏览器 `<script type="importmap">` 或交给 `tsdown`、`Rolldown`、`esbuild` 和 `Vite` 下游打包。
  - `packages/vite-plugin`（`vite-plugin-vue-static`）：Vite 8 插件层（要求 `vite >= 8.4.0`），负责 `src/pages/` 多页路由、显式构建依赖图（`BuildDependencyGraph` 精准按受影响页面失效与开发热更新）、有限并发页面编译池与共享数据模块并发去重、遵循 Vite `resolve.alias` 与 `node_modules` 包的静态解析（含 `resolveImport` 缓存）、单实例 `ModuleRunner` 共享执行、UnoCSS 原子样式提取、CSS 相对 `url(...)` 重写、`OutputChunk.viteMetadata.importedCss` 收集与默认 Lightning CSS 压缩（`build.cssMinify: true`），并将业务 JS 与第三方依赖交给 Rolldown 统一拆包与转换；另提供零依赖 Oxlint JS 插件子入口 `vite-plugin-vue-static/oxlint` 拦截非 `.vue` 模块误导入编译期宏。插件不劫持 `'vue'`（`.vue` 外交由 Vite 原生解析），同时将框架轻响应式入口排除出 Dev `optimizeDeps` 预构建，确保 Dev 与 Build 共用单份响应式内核实例。主入口同步导出上述响应式原语、编译期宏（含 `usePage()`、`href()`、`defineAsyncComponent()` 与 `hydrateOn*()`）、`definePaths()` 和配置类型 `VueStaticPluginOptions`，编程式工具推荐从 `vite-plugin-vue-static/tools` 导入 `checkSite()` 和 `inspectSite()`（主入口继续兼容重导出），同时内置 TypeScript 7.1 Content Mapper（`package.json` `typescript.contentMapper`，配合 `tsc --noEmit --runExternalCode` 提供零 `vue`/Volar 的原生 CLI 与编辑器类型检查，支持外部零 VDOM `.vue` 组件库与泛型组件，并在冷启动时于内存中注入 `VueStaticInferredRouteMap`）；CLI 精简为 `vue-static check`（支持快速检查、`--full` 全量内存检查、`-w`/`--watch` 且 `--full --watch` 同步监听图片扩展名、`--timings` 与 `--format json` 输出）和 `vue-static inspect`（支持 `--verbose`、`--timings` 与 `--format json`，默认精简输出省略源码、产物与 `usedFiles`），`--format json` 模式下统一将日志重定向至 `stderr` 隔离纯净 `stdout`。同时提供分层内容哈希（`hash`）、多页渐进式过渡、`.ts` 静态文件端点与 `files` 虚拟文件、`.vue-static/routes.d.ts` 自动生成、全局 SEO 配置（`site` 与 `metaDefaults`）、`extensions?: ContentExtension[]` 内容扩展钩子（含可选 `diagnosticCodes` 与 `getCacheDirs()`）、统一 `diagnostics.rules` / `onDiagnostic` 入口（含 `MISSING_VUE_STATIC_PLUGIN` 与 `UNKNOWN_DIAGNOSTIC_RULE` 校验）、批量路由必填 Props 校验（`strictProps`）、页面客户端 JS 归因报告（`reportStatic`，含 Owner Stack）与零客户端 JS 门禁（`strictStatic`），以及 Layout A 静态产物输出（不内置 Markdown 或代码高亮依赖）。开发期提供零依赖编译面板 `<base>__vue-static/`（`devtools?: boolean`，默认开启，生产构建 0 B 注入）与 `<base>__vue-static/api/inspect.json`，同时在 `vite dev` 中经 Vite WS 实时推送结构化 `checkSfc()` 错误浮层（含错误码、位置、代码片段与修复建议，修复后自动恢复，生产构建 0 B 注入），区分展示首屏 JS 与延迟激活 JS 体积、组件响应式档位（`static`、`erased`、`runtime`）、触发共享内核的具体原因和被 0 B 擦除的绑定；同一份数据也可经 `inspectSite({ includeCode? })` 与 `vue-static inspect [--verbose] [--format json] [--timings]` 获取。构建支持 `timings?: boolean` 与 `VUE_STATIC_TIMINGS=1` 分段耗时输出；另提供默认关闭、零原生依赖的 `imageDimensions?: boolean`（纯 JS 读取 PNG/JPEG/GIF/WebP/AVIF/SVG 文件头为 `.vue` 静态 `<img>` 与 Markdown 本地图片自动补齐 `width`/`height` 防 CLS，不内置 `sharp` 转码），并在 `[LARGE_IMAGE_ASSET]`（`500 KB`）之外提供默认 `'off'` 的 `MISSING_IMAGE_DIMENSIONS` 与 `OVERSIZED_IMAGE_DIMENSIONS`（> 4096 px）可选诊断规则。
  - `packages/use`（`@vue-static-template/use`）：可选官方按需实用 Hooks 包（零 `'vue'` 依赖、`"sideEffects": false` 100% Tree-shaking、直接基于 `@vue-static-template/core/reactivity` 并自动接入内部 scope 清理），提供 `defineStore`、`useElementEffect`、`useEventListener`、`useResizeObserver`、`useIntersectionObserver`、`useClickOutside`、`useMediaQuery`、`useLocalStorage`、`useSessionStorage`、`useDebounce`、`useThrottle` 和 `useAsyncAction`。其中 `useLocalStorage` 和 `useSessionStorage` 支持同页多组件实时同步（`useLocalStorage` 默认同时支持跨标签页同步）；`defineStore(id, setup, options?)` 提供同页每窗口单例（默认 `persist: false` 仅内存，避免误存临时状态；显式 `persist: 'local' | 'session'` 后按 `'vst:store:' + id` 持久化可写 `ref`/`shallowRef` 并跳过 `computed`/函数，默认 `flush: 'post'` 微任务批写入并在离页时自动刷盘，检测非 JSON 值时发出告警，支持 `pick`/`omit` 和 `$id`/`$reset()`/`$dispose()`）与 `htmlAttrs`（搭配 `persist` 与 `vite-plugin-vue-static` 在开发和构建期自动向使用该 Store 的页面 `<head>` 注入零闪烁恢复脚本，未使用页 0 B）。作用域销毁时清除计时器并忽略未完成请求的结果。`useAsyncAction` 的回调首参固定为 `{ signal }`，后续参数由 `execute(...args)` 原样传入。再次调用、执行 `reset()`、清理侦听器或销毁作用域时会中止当前信号并忽略过期结果。将 `signal` 传给 `fetch` 即可取消请求。
  - `packages/create-vue-static`（`create-vue-static`）：零运行时依赖的官方脚手架，`pnpm create vue-static my-site --template minimal|blog` 给出目录时零交互，支持 `--format json` 结构化输出。`minimal` 为纯静态 0 B JS 最小模板（含 `usePage`/`href` 布局，不预置默认计数器脚本），`blog` 含 `markdown()`、`getPages()` 文章列表和静态搜索 JSON 端点；每个模板附带面向 AI 编程助手的 `AGENTS.md`、`.oxlintrc.json`（搭配 `vite-plugin-vue-static/oxlint`）、启用 `contentMappers` 并包含 `.vue-static/**/*.d.ts` 的 `tsconfig.json` 和 `check`/`lint`/`typecheck`（`tsc --noEmit --runExternalCode`）/`verify` 脚本，日常只需 `dev` / `verify` / `build` 三条命令。
  - `packages/markdown`（`@vue-static-template/markdown`）：可选官方内容扩展包（独立依赖 `marked` 与 `yaml`，不污染 `core` 或 `vite-plugin`），主入口仅暴露 `markdown()`、`getPages()` 及公开类型（`./content` 同步导出 `getPages()`），通过 `vueStatic({ extensions: [markdown()] })` 接入并声明 `diagnosticCodes: ['INVALID_FRONTMATTER']`。支持在 `src/pages/` 下直接编写 `.md` 页面、嵌套 `layout.vue` 继承与无布局独立 HTML、`layout: false`、`.md`/`.vue` 路由冲突检测（`ROUTE_CONFLICT`）、YAML Frontmatter 映射 `PageMeta` 与 `usePage().frontmatter`、Unicode 标题锚点、`highlight` 可选回调、默认 `'sanitize'` 原始 HTML 清理策略、相对图片/静态资源与内部 `.md` 链接重写（复用 `resolvePageHref`），以及 `./content` 子入口的构建期元信息查询 `getPages(glob)`（默认不返回全文正文）。可选 `validateFrontmatter(data, { filePath, route, slug })` 钩子不绑定 Zod 或 Valibot，返回值同时供页面渲染、`usePage().frontmatter` 和 `getPages()` 使用，失败时转换为带文件路径与路由的 `INVALID_FRONTMATTER` 诊断。另支持 `components`（`code`、`blockquote`、`table`、`img` 和 `a`）与 `containers`（`:::name ... :::`）编译期映射为零 VDOM Vue SFC 组件，经 `ContentTransformResult.sfc` 与 `CompilePageOptions.inlineSource` 走正常 SFC 编译管线（纯静态组件保持 0 B JS，正文自动以 `v-pre` 隔离模板求值，`getPages()` 仍仅返回元信息）。内置统一缓存层覆盖 Frontmatter 校验去重、`getPages()` 与 `transformPage()` 共享渲染结果及 `components`/`containers` 管线缓存，并提供默认关闭的可选磁盘持久化缓存 `cache?: boolean | string`：`true` 写入 `<root>/node_modules/.cache/vue-static/markdown`，自定义路径 `cache: './dir'` 自动隔离至 `<dir>/.vue-static-markdown/vst-md-v1-<hash>.json`，`getCacheDirs()` 仅忽略该隔离缓存子目录，单条缓存按 UTF-8 字节限制 2 MiB 并校验所有权后裁剪，按版本与内容指纹自动失效，损坏或不可写时静默降级。
  - `sites/{home,framework,lulu,hooks}`：4 个零跨站耦合的独立文档与门户站点，基于 `vite-plugin-vue-static`、`@vue-static-template/lulu` 与 `@vue-static-template/use` 构建，由 `scripts/build-sites.mjs` 拼装至单一 `sites/dist/`（详见文末「官方多站点文档架构」）。

### 2. 单一规范语法约束

- **脚本块**：有脚本时唯一支持 `<script setup lang="ts">`（支持 Vue 3.3+ `generic="T"` 泛型参数与 `extends` 约束；纯静态模板组件可省略脚本块），直接复用 Volar 与 Oxlint 工具链。禁止裸 `<script>`、`<script setup>`、`<script lang="ts">`、Options API（`export default { ... }`）、JSX 和 TSX。
- **样式块**：统一使用现代原生 CSS（`<style>` 和 `<style scoped>`），禁止通过 `lang` 属性引入 Less 或 SCSS 等预处理器；`<style>` 内 `v-bind()` 触发 `NO_CSS_V_BIND`，改用 `:style="{ '--accent': accent }"` 加 `var(--accent)`。
- **编译期宏与按需响应式导入**：`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel`（收口核心版：默认/具名 + `default`/`required`，禁止 `[model, modifiers]` 数组解构与 `get`/`set`）保持 Vue 3 原生全局宏（无需导入，`client.d.ts` 为未安装 `vue` 的项目补齐全局类型，且 `defineEmits` 兼容 Vue 3.5 具名元组接口与调用签名重载）。轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`）和编译期专用宏（`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent`、`hydrateOnVisible`、`hydrateOnIdle`、`hydrateOnInteraction` 和 `hydrateOnMediaQuery`）须从当前安装包显式导入（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core`，`.ts`/`.js` 组合式函数亦可从 `@vue-static-template/core/reactivity` 导入响应式原语）。其中 DOM `effect()` 保持同步更新以确保 0 B 擦除档与信号档一致（动态 `v-if` / `v-for` 内的 `useTemplateRef` 在擦除档走轻量同步 getter、在信号档升级为响应式 `shallowRef` 以原生支持 `watch`/`watchEffect` 生命周期清理）；`watch` / `watchEffect` 遵循框架同步 DOM 模型，默认采用微任务批处理（`flush: 'post'`，在同步 DOM 更新后执行，支持 `flush: 'sync'`、`deep: boolean | number` 与多次 `onCleanup` / `onWatcherCleanup`），禁止传入 `flush: 'pre'`（编译期触发 `UNSUPPORTED_WATCH_FLUSH`）。信号档事件处理自动隐式 `batch` 合并更新（避开读取动态 `useTemplateRef` 的场景）。响应式原语与宏须单变量独立声明（禁止合并多声明器）；返回 `ref` / `computed` 的浏览器组合式函数须遵循 `useXxx`（`/^use[A-Z]/`）命名规范（支持命名空间 `hooks.useXxx()` 调用、对象/深层 `v-model`、深层/下标 `unref` 以及本地纯状态 `useXxx` 构建期初值试跑，仅读取可独立求值的同步函数源码，不加载整个模块，支持独立初始化的模块级共享 `ref`，依赖无法验证的闭包或全局对象时留给浏览器执行）。本项目对齐 Vue 3 SFC 语法与编辑校验工具链，不劫持 `'vue'` 包：`.vue` `<script setup lang="ts">` 内从 `'vue'` 导入运行时符号会在编译期触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 仍允许），`.vue` 外的 `.ts`/`.js` 和第三方包中的 `'vue'` 交由 Vite 原生处理。可证明安全擦除的局部标量基本值 `ref` 和 `computed` 组件会在编译期擦除导入（0 B 运行时，不进入 `vendor/`）；涉及对象/数组/`Map`/`Set`/未约束泛型 `ref<T>`/引用逃逸/`shallowRef`/`nextTick`/`defineModel`/外部 `useXxx`/`watch`/`watchEffect` 时自动按需切换至单份共享的 `@vue-static-template/core/reactivity`。编译期专用宏仅限 `.vue` `<script setup>` 内使用，外部 `.ts`/`.js` 运行时导入会在编译、构建及 `vite-plugin-vue-static/oxlint` 中直接报错。编译器同时兼容未导入写法，供偏好自动导入的团队按需配合 `unplugin-auto-import` 使用。
- **指令唯一写法**：
  - 事件只用 `@event="handler"` 或 `@event="handler(args)"`，支持 `.prevent`、`.stop` 和 `.once`，在 `vue-static check` 阶段禁止 `v-on:`（对象语法 `v-on="obj"` 在编译期同步拦截）；模板内 `emit('x')` 与 `$emit('x')` 在擦除档与信号档统一改写为父组件回调，动态事件名和把 `emit` 当值传递触发 `INVALID_DEFINE_EMITS`。
  - 属性只用 `:attr`、同名简写或 `v-bind="obj"`，在 `vue-static check` 阶段禁止 `v-bind:attr`。
  - 具名插槽只用 `#name`，在 `vue-static check` 阶段禁止 `v-slot:`（传统 `slot="..."` 属性在编译期同步拦截）。
  - 文本插值只用 `{{ expr }}`，禁止 `v-text`。
- 完整的支持与禁止语法清单见[支持语法清单](./prd/syntax-spec.md)。

### 3. 脚本执行模型与动静分离

- **零生命周期**：构建期只解析静态数据以展开初始 HTML，不会执行 `<script setup lang="ts">` 中的浏览器逻辑。编译出的浏览器 JS 随页面加载直接运行，不支持 `onMounted` 等生命周期钩子。
- **静态数据来源**：来自 `defineProps<...>()`（Vue 3.5 类型加解构默认值），以及跨文件导入的 JSON 和静态常量模块。静态 `.ts` 数据模块与 `.paths.ts` 通过 Vite 8 原生单实例 `ModuleRunner`（`RunnableDevEnvironment.runner.import`）在 Node.js 构建与开发期按需执行并缓存，零磁盘临时文件、支持链式导入本地 `.ts` 模块与自定义别名，且不会将 Node.js 依赖泄漏进浏览器产物。
- **动静分工与细粒度 DOM 保活更新**：
  - 依赖静态数据的 `v-if` 和 `v-for` 在编译期直接展开为真实 HTML，产出零 JS。
  - 依赖 `ref()` 和 `computed()` 的动态 `v-if` 和 `v-for`，若初始值可在编译期静态求值且顶层脚本在注册副作用前未改写响应式初值，则直接预渲染首屏 HTML 并接管既有 DOM 节点，兼顾首屏 0 ms 呈现、零布局偏移和完整 SEO；若顶层逻辑在初始化时改写了状态或依赖浏览器运行时环境（如 `document` 或 `localStorage`），则自动立即同步或按需挂载真实 DOM。
  - 动态 `v-if` 分离分支条件依赖与分支内部节点绑定依赖：命中分支未变时仅定点更新分支内目标文本、属性或表单值，保留同分支兄弟 `<input>` 的 DOM 节点身份、输入文本、焦点和选区（`v-html` 允许替换容器内部子节点）。
  - 带 `:key` 的动态 `v-for`（含嵌套在动态 `v-if` 内的列表）采用零 VDOM 键值表（含头尾相同 key 快路径 + LIS）按 key 复用真实 DOM 行节点与可变行闭包，列表更新或重排时保留未移动行的焦点与选区；动态 `v-if` 与动态 `v-for` 支持编译期内联展开无状态纯展示与原生事件透传子组件（保留 `<style scoped>` 隔离），并依托内部 `_createScope()` 与 `DomBlock` 支持单根有状态子组件的客户端构造、SSR 初始采纳、按键复用（无 `:key` 时按位置复用）并同步深层 props 变更、首屏与新增行的属性透传及分支切换或删行时自动清理。动态挂载模板内的 `useId()` 会触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`，请通过 props 传入稳定且唯一的 ID。`defineAsyncComponent`、多根有状态子组件与复杂动态插槽继续由 `NO_COMPONENT_IN_DYNAMIC_BLOCK` 拦截，`<component :is>` 由 `NO_DYNAMIC_COMPONENT` 拦截。
  - 本地擦除模式下按每个 `ref` 生成经作用域消歧的局部更新函数并合并同一同步块内的连续重复调用，修改单个状态只刷新对应绑定。

### 4. 路由、嵌套布局和页面元数据

- **唯一页面根目录（`src/pages/`）**：`pagesDir` 默认为 `src/pages`，不提供 `src/App.vue` 回退；单页项目只需放置 `src/pages/index.vue`。目录缺失或无页面时，编译期抛出英文报错指引。
- **路径映射、Clean URLs 和分组**：
  - 默认输出 `index.html`（`/`）、`404.html`（`/404`）、`guide/index.html`（`/guide/`）和 `guide/syntax.html`（`/guide/syntax`）。
  - 插件支持 `cleanUrls?: boolean`（默认 `false`）：开启后非 `index` 和非 `404` 路由统一输出为 `<route>/index.html`（如 `about/index.html`、`articles/123/index.html`），并自动同步 `rootPrefix` 和开发服务器路由匹配。
  - `(group)/` 目录段会从输出路径和 `routePath` 中剥离，但分组内的 `layout.vue` 仍对组内页面生效。
- **嵌套 `layout.vue`**：`layout.vue` 作为布局容器，不生成独立页面。每个页面自顶向下收集祖先至同级的所有 `layout.vue`，按祖先到同级由外向内嵌套（外层布局在外，子页面位于最内层 `<slot />`）。布局脚本拆至 `assets/js/components/<layout-id>.js`（按路径生成唯一可读 ID，如 `layout` 和 `docs-layout`），布局样式按外到内层序并入站点 CSS 产物（全站共享的根布局样式自动进入 `assets/css/common-[hash].css`），并向声明了对应 props 的布局静态注入 `currentPath`、`pageTitle` 和 `rootPrefix`。
- **批量静态页面与非 HTML 静态端点**：
  - `[param].vue` 搭配同级 `[param].paths.ts`、`.paths.js` 或 `.paths.json` 伴生文件展开为多份静态页；缺失伴生文件时编译期抛出英文报错。`.paths.ts` 和 `.paths.js` 经 Vite 8 `ModuleRunner` 在 Node.js 构建与开发期执行（零临时文件、支持链式本地 `.ts` 导入），不会泄漏至浏览器 JS 或 `assets/js/vendor/`。每条 `{ params, props?, meta? }` 继承完整 `layout.vue` 链和 `(group)/` 剥离规则，通过 `metaOverride` 与静态 `definePageMeta` 合并，并按内容分组去重共享同模板样式与入口 JS。
  - 支持三种非 HTML 静态资源方式：Vite 原生 `public/`、放在 `src/pages/` 下的 `.ts` 文件端点（如 `src/pages/rss.xml.ts` 返回单文件内容，或 `src/pages/llms.ts` 返回 `{ [path]: content }` 映射），以及插件的 `files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)` 虚拟文件选项；构建期统一写入 `dist/`，开发期按扩展名自动设置 `Content-Type`。
- **页面元数据宏、构建期上下文与类型安全链接**：
  - `definePageMeta({ title?, description?, lang?, canonical?, meta?, links?, locales? })` 接收静态对象字面量，常规字段支持字符串字面量以及构建期可静态求值的常量、props 和模板字符串，编译期擦除并注入对应页面的 `<html lang>`、`<title>`、`<meta>`、`<link rel="canonical">` 和自定义 `<link>` 标签；`locales?: false | readonly string[]` 仅接受字面量 `false` 或字符串字面量数组（禁止用于 `layout.vue`），用于控制开启 `i18n` 后的单页无前缀输出或语言子集展开。批量路由可通过 `CompilePageOptions.metaOverride` 按页覆写，插件层支持 `site` 与 `metaDefaults`（`lang`、`titleTemplate`）统一设置默认语言和标题模板。
  - `usePage()` 在构建期展开当前页面上下文（`pathname`、`route`、`params`、`rootPrefix`、`base`、`site`、`url`、`meta`、`frontmatter`、`headings`，以及开启 `i18n` 时的 `locale`、`locales`、`defaultLocale` 与精确同页相对链接映射 `alternates`；`pathname` 为真实 URL 路径、`route` 为逻辑路由、`rootPrefix` 恒指向站点根，纯静态页保持 0 B JS）；原有 `layout.vue` 自动注入的 `currentPath`、`pageTitle` 和 `rootPrefix` props 保持向后兼容。
  - `href(route, params?)` 根据当前页面 `rootPrefix`（或显式 `base`）、`cleanUrls` 与当前语言上下文自动生成目标地址（开启 `i18n` 时默认跟随当前语言，指向 `locales: false` 单份页时不加前缀；显式跨语直链通过 `href.locale(targetLocale, route, params?)` 提供，禁止作为值传递）。插件自动生成的 `.vue-static/routes.d.ts` 保持单份逻辑路由表并经 `declare global` 增强全局 `VueStaticRouteRegistry`（含 `locales` 联合类型），零参数路由只需 `href('/')` 1 个参数，开启 `i18n` 时 `@vue-static-template/markdown` 的 `getPages()` 同步返回逻辑 `route` 与 `locale`。非根组件支持 `const page = usePage()` 与单层解构 `const { locale } = usePage()`：`rootPrefix` 经 `prop-forward` 转发，依赖 `page.locale` 的纯编译期常量经编译期求值后参数提升（`__vstI18n*`）传入 `initXxx(root, props)`，跨语言共享单份组件 JS 且不泄漏全量词典。
  - `definePaths<Props, Params>()` 为 `[param].paths.ts` 提供类型安全伴生辅助（开启 `i18n` 时回调接收 `{ locale }`，模块仅加载一次并按允许语言循环调用）；`definePaths`、`usePage<Frontmatter>()` 与 `getPages<Frontmatter>()` 的泛型约束放宽为 `extends object`，可直接与页面组件共享普通 TS `interface`，兼顾 `tsc`/Volar 和 `strictProps` 校验。
- **构建期多语言路由基座（`i18n`）**：插件提供可选 `i18n?: { defaultLocale, locales, prefixDefaultLocale?, htmlLangs?, hreflang? }`（初始化 fail-fast 校验），仅管构建期路由展开、布局复用与链接前缀（不内置翻译词典或运行时 `$t()`）：根侧 `.vue`（含 `404.vue`）按 `locales` 展开并允许前置 `<locale>/*.vue` 按最终 `htmlFileName` 覆写（兼容 `(group)/` 剥离），`.md` 等内容扩展文件不克隆、按前置 `<locale>/` 目录分放并自动复用根侧同逻辑深度 `layout.vue`（同深度语言专属布局替换不叠套）；自动注入 `<html lang>`（`htmlLangs[locale] ?? locale`）及配置 `site` 时的去重 `<link rel="alternate" hreflang>` 与 `x-default`；`vite dev` 按请求前缀优先回退 `${locale}/404`，`strictStatic` 同时匹配逻辑路径，`vue-static check` 校验静态 `lang` 告警与 `locales` 合法性。

### 5. Layout A 产物结构、路径策略和渐进式过渡

- **Layout A 目录规范**：HTML 页面位于 `dist/` 根目录及路由子目录，所有非 HTML 资源统一归口到 `assets/{css,js,images,fonts}/`：
  - 样式产物遵循 Vite 原生 `build.cssCodeSplit`：默认 `true` 下，单页站点合并为 1 份 `assets/css/pages/<page>.css`（零 CSS 不产出空文件）；多页站点按保序布局前缀分组提取各布局组的共同头部样式（如 UnoCSS、`transitions`、`shared` 与对应 `layout.vue` 样式）为 `assets/css/common-[hash].css`、`assets/css/common-2-[hash].css` 等（`hash: 'none'` 下为 `common.css`、`common-2.css`，避免独立无布局页截断主布局公共底座），各页剩余样式按原层序合并为 `assets/css/pages/<page>.css`（独立无布局页仅输出单份 `pages/<page>.css`；批量路由 `[slug].vue` 共享 `assets/css/pages/<batchSlug>.css`，跨页共享样式与多变体统一采用 `shared.css`、`shared-2.css` 和 `<page>-2.css` 等确定性可读命名，零十六进制哈希），每页严格保持 1～2 个 `<link>`；设为 `false` 时全站合并为唯一 1 份 `assets/css/style-[hash].css`（若 `index.html` 含手写全局 CSS，自动隔离为 `assets/css/global-[hash].css` 避免撞车；此时非 scoped 页面样式将全站共享）。`@vue-static-template/core` 与 `@vue-static-template/node` 仍保持结构化 `styles[]` 不变。
  - 页面入口脚本输出至 `assets/js/pages/<page>-[hash].js`（为空时不生成；同模板批量页面共享单份入口 JS，如 `assets/js/pages/docs-slug-[hash].js`）；默认压缩构建（`bundleStrategy: 'auto'` → `'compact'`）下将单页内亚 KB 胶水合入页面入口，并将跨页共享模块归入 `assets/js/chunks/`；关闭 `build.minify: false`（或显式 `bundleStrategy: 'readable'`）后，复用组件、布局、组合式函数和浏览器工具模块按需 1:1 拆至 `assets/js/components/<name>.js`、`assets/js/composables/<name>.js` 和 `assets/js/utils/<name>.js`，多页共享并自动去重；同名组件优先按相对业务目录前缀消歧（如 `order-card.js` 与 `user-card.js`），多变体使用确定性顺序编号（`<comp>-2.js`），配合 `hash: 'external'` 或 `'none'` 时业务文件零十六进制哈希便于后端或 JSP 模板直接维护；纯静态组件零 JS，交互组件编译为 `init<Name>(root, props)`，通过 `data-c` 和组件前缀选择器隔离多实例状态。
  - 单根子组件（含静态 `v-if` 和 `v-else` 单根，如 `LuButton`）支持 Vue 3 透传属性与原生 DOM 事件自动转发至根元素，纯静态子组件透传后仍输出 0 B JS。
  - `<style scoped>` 按需向被选择器实际命中的元素挂载 `data-v-<component>` 属性（不污染 `<svg>` 等未命中节点）并自动去重。
- **分层内容哈希、全局 CSS 与第三方拆包**：
  - 插件提供 `hash?: 'all' | 'external' | 'none'`（默认 `'all'`）：默认对全部 CSS（`common`、`style`、全局 CSS 与页面 CSS）、全部 JS（`pages`、`chunks`/`components`、`vendor`）及图片字体追加内容哈希，便于 CDN 全站强缓存；设为 `'external'` 时仅为跨页公共底座、第三方 `vendor`、全局 CSS 与媒体加哈希，页面 CSS 与业务 JS 保持固定可读名；设为 `'none'` 时完全关闭哈希。HTML 默认启用 `minifyHtml: true` 压缩，JS 默认跟随 Vite 8 原生压缩，CSS 默认遵循 `build.cssMinify: true` 经 Lightning CSS 压缩；需要输出非压缩可读产物时，可按需设置 `minifyHtml: false`、`build: { minify: false, cssMinify: false }` 并配合 `hash: 'external' | 'none'`。
  - 浏览器用到的 npm 包由 Rolldown 统一 Tree-shaking 拆分为 `assets/js/vendor/<pkg>-[hash].js` 并经 Vite 8 `minify()` 压缩，纯静态页不生成多余空 JS。
  - 样式按固定层叠顺序合并加载：`index.html` 中 Vite 处理的全局 CSS（如 Tailwind v4 或自定义主题）→ 启用 `unocss/vite` 时自动生成的原子样式（自动剥离 `<pre>` 代码体避免误扫描）→ 页面过渡样式 `transitions` → 外层到内层布局的共享与组件 CSS → 当前页共享 CSS、组件 CSS 与页面自身 CSS（推荐将全站共享 CSS 或组件库公共 Token 放在根 `layout.vue` 副作用导入，以稳定进入 `common-[hash].css` 跨页复用）。
- **相对路径与 Vite `base`**：默认生成精准的相对资源路径，根目录使用 `./`，嵌套页自动计算 `../` 深度；嵌套页面 JS 对 `components/` 和 `vendor/` 的导入同样按深度相对引用。当 Vite 显式配置根路径或子路径 `base`（如 `'/'` 或 `'/docs/'`）时，HTML 链接自动遵循 `${base}`。
- **内容层解耦（构建期零泄漏）**：插件专注 Vue SFC 到静态 HTML、CSS 和 JS 的编译，不绑定 Markdown 解析器或代码高亮库；站点可在 `.paths.ts` 和静态数据模块中自由引入 `shiki`、`marked`、`markdown-it` 等任意 Node.js 依赖，不会泄漏至浏览器 JS 或 `assets/js/vendor/`。构建期函数与浏览器工具函数应分 `.ts` 模块存放，避免打包器因副作用保守原则保留裸副作用导入并将构建期包拖入 `vendor/`（构建末段已内置裸副作用 `vendor` 导入检测与附原始相对源路径的终端告警）。
- **渐进式页面过渡与预热**：插件提供 `navigation?: boolean` 选项（默认按页面数智能决定：多页站点自动开启，单页站点自动关闭）。开启时生成 `@view-transition { navigation: auto; }` 与 `120 ms` 根视图过渡样式并合入站点外部 CSS（如多页 `common-[hash].css` 或全站 `style-[hash].css`，兼容严格 CSP 且不重复内联到每个 HTML），同时注入 `Speculation Rules`（含 `moderate` 悬停预渲染、`a[data-prerender="eager"]` 立即预渲染和 `a[data-prefetch="eager"]` 轻量 HTML 预取）。
- **自动 `<link rel="modulepreload">` 依赖扁平化**：构建期自动递归收集页面入口脚本直接或间接导入的 `components/*.js` 和 `vendor/*.js`，在 `<head>` 样式表之后按 `resolveAssetHref` 规则注入 `<link rel="modulepreload">`，消除多层 ESM 瀑布流；纯静态零 JS 页面不输出任何预加载标签。

## 明确非目标

- 不做虚拟 DOM（VDOM）、客户端水合（Hydration）或运行时模板解析，也不劫持或兼容 `vue` 运行时包（仅对齐 Vue 3 SFC 语法与 Volar、Oxlint 和 Oxfmt 工具链，`.vue` 内禁止从 `'vue'` 导入运行时 API，`.vue` 外交由 Vite 原生处理）。
- 不做前端 SPA 路由或重型 SSR 服务端运行框架。
- 不做重型运行时 UI 组件库封装：常规交互优先使用原生 HTML5 能力（`<dialog>`、`<details>`、`popover`）搭配 CSS Anchor Positioning；复杂浮层定位可按需引入 `@floating-ui/dom`（自动拆至 `assets/js/vendor/`），或封装独立 Web Components。
- 不支持 CSS 预处理器、Options API、JSX 和 TSX、自定义指令，以及 Vue 运行时内置组件（`<Transition>`、`<TransitionGroup>`、`<component :is>` 等）。

### 长期非目标 API

下列 API 不会提供，每一项均给出推荐替代方案，评估新需求时先对照本表：

| 不提供的 API                                   | 理由                                                                                                               | 推荐替代                                                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `reactive`、`toRefs`                           | `ref` 已覆盖全部场景，深层解构易丢响应性                                                                           | `ref()` 持有对象                                                                                                                |
| 内置 SPA 全局内存状态库（如 Pinia / Vuex）     | 多页站点页面间不共享内存状态，核心不绑定状态运行时                                                                 | 按需使用 `@vue-static-template/use` 的 `defineStore()`（按需 `persist: 'local' \| 'session'`）或 `useLocalStorage()` / URL 参数 |
| `useRouter`、`RouterLink`                      | 无客户端路由，每页都是真实 HTML                                                                                    | `<a :href="href(...)">`                                                                                                         |
| `useFetch`、`useAsyncData`                     | 运行时数据层引入水合与缓存语义                                                                                     | 构建期 `src/data/*.ts` 顶层 `await`，或浏览器 `fetch()`                                                                         |
| `defineStaticData`                             | `.ts` 数据模块本身即构建期数据                                                                                     | 普通 `src/data/*.ts` 模块                                                                                                       |
| `useHead`                                      | 头部标签在构建期由元数据宏写入                                                                                     | `definePageMeta({ title, meta, links })`                                                                                        |
| `KeepAlive`、`Teleport`、`Suspense`            | 依赖 VDOM 与运行时组件树                                                                                           | 原生 `<dialog>`、`popover` 和 `<details>`                                                                                       |
| `provide` / `inject`、完整生命周期             | 隐式依赖与运行时钩子无法在构建期证明                                                                               | 显式 props 加事件；顶层脚本在页面加载时执行                                                                                     |
| 内置 HTTP 客户端、状态库与翻译词典/运行时 i18n | 属于应用层选型，不应绑定进编译器（注：构建期多语言路由前缀、布局复用与链接辅助已作为插件 `i18n` 路由基础设施提供） | 普通 `.ts` 词典对象，或按需引入独立 npm 包                                                                                      |

## 官方多站点文档架构

官方文档拆分为 4 个零跨站耦合的独立站点（位于 `sites/*`，与发包的 `packages/*` 严格分离，不设内部共享源码包），通过 `vite-plugin-vue-static` 对 Vite 原生 `build.assetsDir` 的支持隔离静态资源目录，再由 `scripts/build-sites.mjs`（`pnpm build:site`）拼装输出单一 `sites/dist/` 发布至 GitHub Pages：

- **`sites/home`**（`/`、`/en/`、`assets`）：Next.js 风格极简产品总门户，接近 0 B JS（零 `reactivity` 内核与搜索弹窗），提供各子站跳转入口与根 `/llms.txt` 总目录。
- **`sites/framework`**（`/framework/`、`/en/framework/`、`framework/assets`）：Vue/VitePress 阅读风核心框架指南、API 字典参考与严格隔离 CodeMirror 的 Playground，产出独立搜索索引与 `framework/llms*.txt`。
- **`sites/lulu`**（`/lulu/`、`/en/lulu/`、`lulu/assets`）：狗食 `@vue-static-template/lulu` 设计体系的组件库文档与实时色板/0 B 筛选演示，静态侧边栏零序列化，产出独立搜索索引与 `lulu/llms*.txt`。
- **`sites/hooks`**（`/hooks/`、`/en/hooks/`、`hooks/assets`）：VueUse 阅读风 `@vue-static-template/use` 指南与 12 个独立 Hook 专页，产出独立搜索索引、双语 `.md` 与 `hooks/llms*.txt`。

4 个子站统一跟随插件默认配置输出内容哈希与压缩后的 HTML、CSS 和 JS，跨站通过统一 `lu-theme` 约定持久化明暗主题，并由拼装脚本合并产出兼容根 `/llms-full.txt` 与 `.nojekyll`。
