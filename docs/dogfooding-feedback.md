# 自用体验与改进反馈（历史归档）

> 归档说明：本文为早期自用迭代记录，现行三层包架构与最新设计基线以[产品基线（PRD）](./PRD.md)为准。

本文档记录团队使用 `vue-static-template` 和 UnoCSS 构建真实项目（特别是官方多页文档站 `site/`）过程中遇到的摩擦点、能力缺口和工程优化演进。

> 记录原则：只写亲历的真实问题和具体复现场景，尽量附带涉及的文件、语法和期望体验，不写空泛建议。

---

## 一、语法与模板体验

1. **✅ 已解决 · 纯文本节点中的 HTML 实体未重新转义（`<script>` 等标签示例易破坏 HTML 格式化）**
   - **复现场景**：在文档页模板中编写 `<code>&lt;script&gt;</code>` 时，`@vue/compiler-sfc` 会先将其解码为字面 `<script>`；此前 `@vue-static-template/core` 原样输出，导致 Prettier 解析 HTML 时报错。
   - **解决方式**：`packages/core` 在渲染静态 `TEXT` 节点时统一转义 `&`、`<` 和 `>`。`v-html` 保持原始输出，`{{ expr }}` 不重复转义，并已补充单元测试和 Vite 集成测试。

2. **✅ 已解决 · `<script setup lang="ts">` 免显式导入时缺少 Volar 全局宏类型声明**
   - **复现场景**：`<script setup lang="ts">` 免显式导入时内置支持 `definePageMeta`、`ref`、`computed`、`useTemplateRef` 和 `useId` 等宏；此前缺少全局类型声明，影响 VS Code（Volar）补全和静态类型检查。
   - **解决方式**：新增零 `any` 的 `packages/core/client.d.ts` 和 `packages/vite-plugin/client.d.ts`，并在两个包的 `package.json` 的 `exports` 中暴露 `"./client"`；`site/src/env.d.ts` 已通过 `/// <reference types="vite-plugin-vue-static/client" />` 接入。
   - **后续演进**：现已补充 `packages/node/client.d.ts`（`"@vue-static-template/node/client"`），并在 `client.d.ts` 中新增 `*.css`、`?raw`、`?url`、`?inline` 和常见静态资源类型声明。

## 二、路由与布局

3. **✅ 已解决 · `layout.vue` 中手算相对链接前缀繁琐且对深层路由脆弱**
   - **复现场景**：默认构建产物采用相对路径（`./` 和 `../`），此前 `layout.vue` 只能手工判断 `isNested ? '../' : './'`；一旦出现二级及以上嵌套路由（如 `a/b/c.html`）就会失效。
   - **解决方式**：`CompilePageOptions` 新增 `rootPrefix`，由 `vite-plugin` 按输出目录深度自动计算 `'./'`、`'../'` 和 `'../../'`（或遵循显式 Vite `base`），并注入布局和页面 props；`site/src/pages/layout.vue` 与 `docs/layout.vue` 已移除手工层级判断。

4. **待规划 · 三栏文档布局受限于 `layout.vue` 单一默认 `<slot />`**
   - **复现场景**：`site/src/pages/docs/layout.vue` 目前仅通过默认 `<slot />` 包裹子页面，右侧“本页目录（TOC）”只能放在 `site/src/pages/docs/[slug].vue` 内部，无法由三栏布局统一托管。
   - **期望体验**：评估页面向布局透传只读元数据或具名插槽的能力，让三栏文档结构更清晰。

## 三、UnoCSS 与样式

5. **✅ 已解决 · 批量模板 `[slug].vue` 的 `<style scoped>` 按页重复输出**
   - **复现场景**：此前 `site/src/pages/docs/[slug].vue` 批量生成的 5 篇文档页输出了 5 份内容完全相同的 `docs/<slug>.css`，且 `[slug]` 中的方括号会影响 scope ID 合法性。
   - **解决方式**：`CompilePageOptions` 新增 `styleFileName` 并清洗 scope ID 方括号；`vite-plugin` 为动态模板统一分配共享文件名（如 `components/docs-slug.css`，配 `data-v-docs-slug`）。优化后 `site/dist/` 文件数从 25 个减少至 21 个，5 篇文档页共享单份样式且无重复 `docs/*.css`。

6. **已规避（待评估预设） · UnoCSS 默认不包含 Tailwind Preflight Reset**
   - **复现场景**：实机浏览器预览 `site/` 时发现，UnoCSS 默认不注入 Tailwind Preflight。这导致 `body` 残留浏览器默认的 8 px 外边距，且 `border border-slate-200` 卡片和次要按钮因缺少 `border-style: solid` 而呈现隐形边框。
   - **当前处理与后续建议**：已在 `site/src/pages/layout.vue` 的非 scoped `<style>` 中补齐极简基础 Reset（`box-sizing: border-box`、`border: 0 solid #e2e8f0` 和 `body { margin: 0 }`）；后续可评估在文档指引或插件中提供可选的轻量 CSS Reset 预设。

## 四、构建与开发体验

7. **✅ 已解决 · `.paths.ts` 对 ESM `import.meta.url` 和 `import.meta.dirname` 的支持缺口**
   - **复现场景**：此前 `paths-loader.ts` 通过 esbuild 转译为 CJS 在 Node.js 侧执行，仅 `__dirname` 可用，不符合 `"type": "module"` 项目的 ESM 习惯。
   - **解决方式**：升级 `packages/vite-plugin/src/assets/paths-loader.ts` 为 ESM 转换，经临时 `.mjs` 模块加载并在 `finally` 中清理，原生支持准确的 `import.meta.url` 和 `import.meta.dirname`；`site/src/pages/docs/[slug].paths.ts` 也已支持 `@/` 别名直引静态数据。
   - **后续演进**：升级至 Vite 8 后已迁移为原生 `ModuleRunner`，彻底移除临时 `.mjs` 文件。

8. **✅ 已演进 · 编译期代码高亮与 Markdown 渲染能力**
   - **复现场景**：此前在 JSON 中维护长篇正文和多行代码片段较为繁琐，且代码段缺少语法高亮。
   - **早期方案**：曾在 `vite-plugin-vue-static` 中内置导出 `highlightCode` 和 `renderMarkdown`。
   - **后续演进**：为保持编译器核心职责纯粹、避免将内容处理依赖绑定在插件层，已从 `vite-plugin-vue-static` 移除这两个函数及 `shiki`、`marked` 可选依赖；文档站和业务项目改为在 `.paths.ts` 或静态数据模块中按需直接调用 `shiki`、`marked` 等社区库，同样保持构建期零浏览器泄漏。

9. **✅ 已解决 · 产品级工程审计优化（Layout A、批量入口 JS 去重、按需 `data-v-*`、细粒度 `ref` 更新、`target` 降级和 PostCSS）**
   - **背景**：完成多页展示站和 Shiki 集成后，对照真实静态交付场景对产物目录、DOM 属性体积、响应式更新粒度和工程管线做了集中审计。
   - **解决方式**：
     - 产物统一采用 Layout A（`assets/{css,js,images,fonts}`），根目录与路由子目录仅保留 HTML 文件。
     - 同模板批量页面共享单份入口 JS 与样式（如 `assets/js/pages/docs-slug.js` 和 `assets/css/components/docs-slug.css`），`site/dist/` 从 41 个文件精简至 35 个。
     - `<style scoped>` 改为按选择器命中按需挂载 `data-v-*`，不再污染 `<svg>` 等未命中节点。
     - 每个 `ref` 生成独立的细粒度局部更新函数，修改单个状态不触发无关 `v-if` 或 `v-for` 重渲染。
     - 早期新增 ESNext 到 `target` 的 UTF-8 esbuild 转换并接入 Vite PostCSS 插件管线；升级 Vite 8 后已全面切换为 Rolldown、Oxc 和 Lightning CSS 原生管线。

## 五、后续改进候选

| 优先级 | 状态       | 改进项                                                                          | 归属模块                 | 说明                                                                      |
| ------ | ---------- | ------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------- |
| **P0** | ✅ 已解决  | 静态文本节点统一 HTML 实体转义                                                  | `core`                   | 解决 `<code>&lt;script&gt;</code>` 类转义问题                             |
| **P0** | ✅ 已解决  | 批量 `[param].vue` 公共 `<style scoped>` 跨页去重                               | `core` 和 `vite-plugin`  | 同模板多页共享单份 `components/<tpl>.css`                                 |
| **P0** | ✅ 已解决  | 向 `layout.vue` 自动注入静态 `rootPrefix` prop                                  | `core` 和 `vite-plugin`  | 无需在布局内手写 `../` 层级判断                                           |
| **P1** | ✅ 已解决  | 提供全局宏环境声明 `client.d.ts`                                                | `core` 和 `vite-plugin`  | 暴露 `./client` 类型入口，提升 Volar 和 TS 体验                           |
| **P1** | ✅ 已解决  | `.paths.ts` 完整兼容 `import.meta.url` 和 `dirname`                             | `vite-plugin`            | 原生 ESM 加载并自动清理临时文件                                           |
| **P0** | ✅ 已解决  | Layout A、按需 `data-v-*`、细粒度 `ref` 更新、批量 JS 去重、`target` 和 PostCSS | `core` 和 `vite-plugin`  | 35 文件洁净产物、零 `\uXXXX` 转义、42 项测试全绿                          |
| **P2** | 待规划     | 布局多插槽或页面透传布局数据托管 TOC                                            | `core` 和 `vite-plugin`  | 让三栏文档站右侧 TOC 直接归属 `layout.vue`                                |
| **P2** | ✅ 已演进  | 编译期 Markdown、frontmatter 和 Shiki 静态渲染辅助                              | `site` 与业务项目        | 早期曾内置于 `vite-plugin`，现已解耦，改为在 `.paths.ts` 中按需直调社区库 |
| **P2** | 待评估预设 | 可选轻量 CSS Reset 预设（配合 UnoCSS）                                          | `vite-plugin` 与文档指引 | 避免 UnoCSS 缺少默认 Preflight 导致的边距和边框异常                       |
