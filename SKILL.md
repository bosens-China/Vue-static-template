---
name: vue-static-template
description: 'Build static sites, landing pages, and docs with Vue Static Template (`vite-plugin-vue-static` / `@vue-static-template/core`) using its zero-VDOM Vue 3 SFC subset, `src/pages/` routing, nested `layout.vue`, `.paths.ts`, and `staticFiles`. Use whenever creating, editing, configuring, or debugging a project powered by `vite-plugin-vue-static` or `@vue-static-template/core`.'
---

# Vue Static Template

面向静态出包（SSG）的 Vue 3 SFC 编译器，构建输出格式化可读的纯 HTML、CSS 和原生轻响应式 JS（零 VDOM、零水合注释），并额外提供零 Node.js 依赖的浏览器端编译入口 `@vue-static-template/core/browser`。

## 查阅最新文档（权威入口）

动手编写配置、路由、API 或排查语法前，优先读取线上 `llms.txt` 索引，再按需只拉取涉及的单篇 Markdown 文档（避免猜测选项名或过时写法）：

- 文档索引：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 完整单文件文档（仅需通览全站时使用）：`https://bosens-china.github.io/Vue-static-template/llms-full.txt`

## 编写代码的核心红线（防踩坑速查）

即使处于离线环境，也必须遵守以下单一规范语法，否则编译期会直接报错：

1. **脚本块**：有脚本时必须使用 `<script setup lang="ts">`（纯静态模板组件可省略脚本块）；禁止裸 `<script>`、`<script setup>`、`<script lang="ts">`、Options API（`export default {}`）、JSX 和 TSX。
2. **样式块**：只用现代原生 CSS（`<style>` 和 `<style scoped>`），配合 UnoCSS；禁止 `lang="scss"`、`lang="less"` 等预处理器以及 `<style module>`。
3. **指令唯一写法**：
   - 事件只用 `@event="handler"` 或 `@event="handler(args)"`（修饰符仅支持 `.prevent`、`.stop` 和 `.once`），禁止 `v-on:`、内联赋值和匿名箭头函数。
   - 属性只用 `:attr`、同名简写或 `v-bind="obj"`，禁止 `v-bind:attr` 和动态参数 `:[attr]`。
   - 插槽只用 `#name`，禁止 `v-slot:` 和 `slot="..."`；插值只用 `{{ expr }}`，禁止 `v-text`。
4. **轻响应式与零生命周期**：
   - 仅支持显式 `ref()`、`computed()`、`defineProps<...>()`（Vue 3.5 解构默认值，禁止 `withDefaults()`）、`defineEmits<...>()`、`defineSlots<...>()`、`definePageMeta({...})`、`useTemplateRef()` 和 `useId()`。
   - 禁止 `reactive`、`watch`、`watchEffect`、`onMounted` 等生命周期、自定义指令，以及 Vue 运行时内置组件（`<Teleport>`、`<Transition>`、`<KeepAlive>` 和 `<component :is>`）。
5. **页面与路由**：
   - 唯一页面根目录为 `src/pages/`（不支持 `src/App.vue`）；嵌套布局使用同级或祖先 `layout.vue`（自动注入 `currentPath`、`pageTitle` 和 `rootPrefix`）。
   - 动态批量页 `[param].vue` 必须配同级 `[param].paths.{ts,js,json}`；非 HTML 静态端点（如 `rss.xml`、`llms.txt`）通过插件的 `staticFiles` 选项生成。
