# Vue Static Template · 仓库开发约束

> 面向本仓库维护者与 AI Agent 的工程护栏。外部使用者查阅插件用法请看 `skills/vue-static-template/SKILL.md` 与线上 `llms.txt`；产品设计基线见 `docs/index.md` 与 `docs/PRD.md`。

## 1. 产品定位与非目标红线

- 本项目是**编译期 Vue 3 静态出包（SSG）编译器**，采用三层包架构（`@vue-static-template/core` + `@vue-static-template/node` + `vite-plugin-vue-static`）。站点构建交付 Layout A 产物（`assets/{css,js,images,fonts}/`）：HTML 和业务 JS 默认经内置轻量排版保持可读（支持通过 `format` 回调接入自定义格式化器），CSS 默认开启 Vite 8 原生 Lightning CSS 压缩（可通过 `build: { cssMinify: false }` 切换为展开可读）。
- **明确不做**：
  - 不引入 VDOM、客户端水合、SPA 客户端路由或局部 DOM 替换脚本；
  - 不对标 EJS / Eta 类高并发 HTTP 请求级服务端模板渲染（但支持经由独立包 `@vue-static-template/node` 的 `compileFile()` / `compileSource()` / `createCompiler()` 进行邮件 HTML 模板、报表导出、自定义流水线等 Node.js 离线/低频编程式编译）；
  - 不另造自定义 ESLint 插件（框架语法红线由编译器报错负责，不重复维护两套规则）。

## 2. 单一规范 SFC 语法

- **脚本块唯一写法**：存在脚本块时仅允许 `<script setup lang="ts">`，严禁裸 `<script>`、Options API、JSX 和 TSX（纯静态组件可省略脚本块）。
- **样式块唯一写法**：仅允许现代原生 `<style>` 和 `<style scoped>` 搭配 UnoCSS，支持相对 `url(...)` 资源重写以及 `<script setup>` 副作用共享 CSS 导入，严禁 SCSS、Less 等预处理器。
- **指令与宏**：只用 `@event="fn"` 或 `@event="fn(arg)"`、`:attr` 或 `v-bind="obj"`、`#name`、`{{ expr }}`；`defineProps`、`defineEmits` 和 `defineSlots` 保持 Vue 3 原生全局宏（无需导入），`ref`、`computed`、`watch`、`watchEffect`、`effect`、`isRef`、`unref`、`toValue`、`useTemplateRef`、`useId` 和 `definePageMeta` 默认从当前安装包显式导入（兼容 `'vue'`，亦支持可选 `unplugin-auto-import`）；未使用外部组合式函数、`watch` 和 `watchEffect` 的组件保持 0 B 编译期擦除，使用外部 `use*` 组合式函数、`watch` 或 `watchEffect` 的组件自动按需切换至单份共享的极轻响应式内核（`@vue-static-template/core/reactivity`，压缩后约 1.5 KB）；支持单根静态组件属性与原生事件透传；禁止 `reactive`、生命周期钩子与 Vue 运行时内置组件。

## 3. 内核跨运行时与构建层约束

- **三层包边界与核心浏览器兼容**：
  - `packages/core`（`@vue-static-template/core`）：纯编译内核，严禁包含文件系统读取或 HTML 壳组装；核心编译路径不得直接依赖 `node:*` 或原生 `oxc-*`，统一经由 `CompilerRuntime` 适配层隔离，双端共用零依赖内置轻量排版器，保证 `@vue-static-template/core/browser` 无 Node.js 泄漏。
  - `packages/node`（`@vue-static-template/node`）：独立 Node.js 编程式编译包，零 Vite 依赖、纯内存返回 `NodeCompileResult`（不强制写盘）；提供 `compileFile`、`compileSource`、`createCompiler`（内置共享 `CompilePageCache`）、`createNodeResolver`（支持 `.vue`、`.css`、静态资源、`.json`、`.ts`、`.mts`、`.js`、`.mjs`、`.cjs`、`alias`、`resolveAssetUrl` 和 `node_modules` 包）及 `injectHtmlShell`，暴露 `./client` 和 `./reactivity` 子入口，支持可选 `template`、`inlineCss` 以及 `htmlAttrs`、`head` 和 `body` 结构化注入，并保留标准裸 ESM 依赖（支持 `resolveImport` 重写）。
  - `packages/vite-plugin`（`vite-plugin-vue-static`）：Vite 8 站点构建与开发插件层。
- **产物分层策略**：
  - HTML 与业务 JS（`assets/js/pages/`、`assets/js/components/`、`assets/js/composables/` 和 `assets/js/utils/`）经 Vite 8（Rolldown）编译后默认保持轻量排版可读（`format: true`、`build.minify: false`），业务文件名默认不带哈希（可通过 `hash: 'all'` 开启）；
  - 全部 CSS 产物（`uno-[hash].css`、`transitions-[hash].css`、`assets/css/shared/`、组件与页面 CSS 及 `index.html` 全局 CSS）默认经 Vite 8 原生 Lightning CSS 压缩（`build.cssMinify: true`），用户如需展开可读 CSS 可配置 `build: { cssMinify: false }`；
  - `assets/js/vendor/`、`assets/css/uno-[hash].css`、`assets/css/transitions-[hash].css` 及图片字体默认开启内容哈希（`hash: 'external'`），第三方依赖由 Rolldown 自动 Tree-shaking 并经 Vite 8 `minify()` 压缩；
  - 多页切换性能依赖 `<link rel="modulepreload">`（拍平 ESM 串行瀑布）、原生 `Speculation Rules` 预渲染和 `120 ms` View Transitions（多页自动开启、单页自动关闭），HTTP/2 下不强行合并小组件 CSS。

## 4. 文档站（`site/`）与文案规范

- **组件库狗食**：优先复用 `site/src/components/ui/`（shadcn-vue 风格零运行时组件库），持续验证组件库零 VDOM 编译能力；站内导入统一使用 `@/` 别名。
- **全站宽屏对齐**：顶栏、页脚、首页、文档、API 和在线游乐场统一采用 `max-w-[1440px]` 容器，保持大屏左右边线严格对齐。
- **文档结构与 AI 友好**：指南与 API 参考沿用 Vue 3 官方文档清晰结构（类型签名 → 详细说明 → 参数表 → 示例），由 `files` 选项自动产出 `llms.txt`、`llms-full.txt` 和单篇 `.md`；中文文案遵循 `chinese-article-writing`（中英文/数字/单位空格、并列顿号末项用「和」、短句克制、无 AI 套话）。
- **协议展示约定**：`LICENSE` 与 `package.json` 保留作者 `yliu`，`README.md` 结尾仅保留 `[MIT](./LICENSE)`，不出现作者名。

## 5. 质量门禁与提交验证

- **类型与 Lint**：零 `any`、零跳过检查注释；`eslint.config.mjs` 保持克制配置（`globals.browser`、`eslint-plugin-vue` 的 `flat/essential` 和 `typescript-eslint`，零自定义全局变量，仅关闭 `multi-word-component-names`、`require-v-for-key`、`no-v-html` 和 `no-textarea-mustache`）。
- **体量硬红线**：
  - 所有源码、测试与文档文件严格 **`< 400` 物理行**（CI 由官方 `file-line-audit` + `.line-audit.json` 强制拦截）；
  - 所有非根目录直接文件数 **`<= 6` 个**。
- **验证命令**：改动涉及代码或构建配置时执行：
  ```bash
  pnpm build && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && SITE_BASE=/Vue-static-template/ pnpm build:site
  ```
  全站集成测试（如 `build-site.test.ts`）需显式保留充裕超时（30 s），避免 CI 2 核环境抖动。
