# Vue Static Template — 仓库开发约束

> 面向本仓库维护者与 AI Agent 的工程护栏。外部使用者查阅插件用法请看根目录 `SKILL.md` 与线上 `llms.txt`；产品设计基线见 `docs/index.md` 与 `docs/PRD.md`。

## 1. 产品定位与非目标红线

- 本项目是**编译期 Vue 3 静态出包（SSG）编译器**，交付接近手写质量、经 Prettier 格式化可读的原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`）。
- **明确不做**：
  - 不引入 VDOM、客户端水合、SPA 客户端路由或局部 DOM 替换脚本；
  - 不对标 EJS / Eta 类高并发 HTTP 请求级服务端模板渲染（但支持经由 `@vue-static-template/core` 的 `renderHtmlDocument()` 进行邮件 HTML 模板、报表导出等 Node.js 离线/低频渲染）；
  - 不另造自定义 ESLint 插件（框架语法红线由编译器报错负责，不重复维护两套规则）。

## 2. 单一规范 SFC 语法

- **脚本块唯一写法**：存在脚本块时仅允许 `<script setup lang="ts">`，严禁裸 `<script>`、Options API、JSX 和 TSX（纯静态组件可省略脚本块）。
- **样式块唯一写法**：仅允许现代原生 `<style>` / `<style scoped>` 搭配 UnoCSS，严禁 SCSS / Less 等预处理器。
- **指令与宏**：只用 `@event="fn"` / `@event="fn(arg)"`、`:attr` / `v-bind="obj"`、`#name`、`{{ expr }}`；支持 `ref`、`computed`、`defineProps`、`defineEmits`、`defineSlots`、`definePageMeta`、`useTemplateRef`、`useId` 及单根静态组件属性与原生事件透传；禁止 `reactive`、`watch`、生命周期钩子与 Vue 运行时内置组件。

## 3. 内核跨运行时与构建层约束

- **核心浏览器兼容**：`packages/core/src/` 核心编译路径不得直接依赖 `node:*`、原生 `oxc-*` 或 Node.js 版 `prettier`，统一经由 `CompilerRuntime` 适配层隔离，保证 `@vue-static-template/core/browser` 无 Node.js 泄漏。
- **产物分层策略**：
  - `assets/js/pages/` 与 `assets/js/components/` 保持格式化可读；
  - `assets/js/vendor/` 由 Vite 自动 Tree-shaking 并开启压缩；
  - 多页切换性能依赖 `<link rel="modulepreload">`（拍平 ESM 串行瀑布）、原生 `Speculation Rules` 预渲染和 `120 ms` View Transitions，HTTP/2 下不强行合并小组件 CSS。

## 4. 文档站（`site/`）与文案规范

- **组件库狗食**：优先复用 `site/src/components/ui/`（shadcn-vue 风格零运行时组件库），持续验证组件库零 VDOM 编译能力；站内导入统一使用 `@/` 别名。
- **全站宽屏对齐**：顶栏、页脚、首页、文档、API 和在线游乐场统一采用 `max-w-[1440px]` 容器，保持大屏左右边线严格对齐。
- **文档结构与 AI 友好**：指南与 API 参考沿用 Vue 3 官方文档清晰结构（类型签名 → 详细说明 → 参数表 → 示例），由 `staticFiles` 自动产出 `llms.txt`、`llms-full.txt` 和单篇 `.md`；中文文案遵循 `chinese-article-writing`（中英文/数字/单位空格、并列顿号末项用「和」、短句克制、无 AI 套话）。
- **协议展示约定**：`LICENSE` 与 `package.json` 保留作者 `yliu`，`README.md` 结尾仅保留 `[MIT](./LICENSE)`，不出现作者名。

## 5. 质量门禁与提交验证

- **类型与 Lint**：零 `any`、零跳过检查注释；`eslint.config.mjs` 保持克制配置（`eslint-plugin-vue` 的 `flat/essential` + `typescript-eslint`，仅关闭 `multi-word-component-names`、`require-v-for-key` 和 `no-v-html`）。
- **体量硬红线**：
  - 所有源码、测试与文档文件严格 **`< 400` 物理行**（CI 由官方 `file-line-audit` + `.line-audit.json` 强制拦截）；
  - 所有非根目录直接文件数 **`<= 6` 个**。
- **验证命令**：改动涉及代码或构建配置时执行：
  ```bash
  pnpm build && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && SITE_BASE=/Vue-static-template/ pnpm build:site
  ```
  全站集成测试（如 `build-site.test.ts`）需显式保留充裕超时（30 s），避免 CI 2 核环境抖动。
