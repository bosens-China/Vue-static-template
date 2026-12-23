---
name: vue-static-template
description: 'Build static sites, docs, and HTML emails with Vue Static Template (`vite-plugin-vue-static`, `@vue-static-template/node`, `@vue-static-template/core`, `@vue-static-template/markdown`, `@vue-static-template/use`, `create-vue-static`) using its zero-VDOM Vue 3 SFC subset. Use when creating, editing, configuring, or debugging projects using these packages.'
---

# Vue Static Template

面向静态出包（SSG）的零 VDOM Vue 3 SFC 编译器。本 Skill 仅作薄入口，详细语法、配置、进阶方案与排错以线上 `llms.txt` 为准。

## 查阅最新文档（权威入口）

编写配置、路由、API、Markdown、延迟水合、静态搜索、组件库或排查报错前，先读 `llms.txt` 目录，再只拉取需要的单篇 `.md`，不要凭记忆猜测：

- 目录索引（首选）：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 全量合集（仅需通览时使用）：`https://bosens-china.github.io/Vue-static-template/llms-full.txt`

## 选包与脚手架

- **静态站点（Vite 8，`vite >= 8.4.0`）**：`vite-plugin-vue-static`
- **Node.js 编程式编译（邮件、报表，零 Vite）**：`@vue-static-template/node`
- **纯编译内核 / 浏览器入口（`./browser`）**：`@vue-static-template/core`
- **官方扩展**：`@vue-static-template/markdown`（`.md` 页面）、`@vue-static-template/use`（浏览器组合式函数）

新建站点优先执行零交互脚手架：

```bash
pnpm create vue-static my-site --template minimal
# 或博客模板（含 Markdown 与静态搜索）
pnpm create vue-static my-blog --template blog
```

## 离线核心红线（防踩坑速查）

1. **脚本块**：有脚本只用 `<script setup lang="ts">`（纯静态可省）；禁裸 `<script>`、Options API、JSX/TSX 和顶层 `await`。
2. **样式块**：只用原生 `<style>` 和 `<style scoped>`（可配 UnoCSS）；共享外部 CSS 在 `<script setup lang="ts">` 写副作用导入 `import '@/styles/foo.css'`；禁 SCSS/Less 和 `<style module>`。
3. **指令唯一写法**：事件只用 `@event="fn"` 或 `@event="fn(arg)"`，**禁内联赋值与匿名箭头函数**（如 `@click="count++"`、`@click="() => ..."`）；属性和插槽只用 `:attr`、`v-bind="obj"`、`#name`、`{{ expr }}`，禁 `v-bind:`、`v-slot:`、`v-text` 和动态参数。
4. **宏与导入**：`defineProps`、`defineEmits`、`defineSlots`、`defineModel` 免导入（Vue 3.5 解构默认值，禁 `withDefaults`）；其余响应式原语和编译期宏须从当前框架包显式导入，**`.vue` 内严禁从 `'vue'` 导入运行时符号**（`import type` 允许）；原语和宏须单变量独立声明。
5. **禁 Vue 运行时特性**：禁 `reactive`、`toRefs`、生命周期钩子（`onMounted` 等）、自定义指令，以及 `<Teleport>`、`<Transition>`、`<KeepAlive>`、`<component :is>`。
6. **页面与路由**：页面根目录固定为 `src/pages/`（不支持 `App.vue`），布局用 `layout.vue`，批量页 `[param].vue` 配 `[param].paths.ts`（`definePaths()`）；站内链接用 `href()`，`usePage()` 不可解构；`tsconfig.json` 须包含 `.vue-static/**/*.d.ts`。
7. **动态块与模块**：可编辑或会重排的动态 `v-for` 写稳定 `:key`；返回 `ref`/`computed` 的浏览器函数命名为 `useXxx`；构建期依赖（如 `marked`、`shiki`）与浏览器工具分 `.ts` 文件存放。
8. **扩展能力查文档**：事件监听、本地存储、可取消请求优先用 `@vue-static-template/use`；延迟水合、Frontmatter 校验、静态搜索与构建门禁请查 `llms.txt`。

## 改后校验

运行项目 `verify` 脚本，或执行：

```bash
pnpm exec vue-static check --full --typecheck && pnpm lint && pnpm build
```
