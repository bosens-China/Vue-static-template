---
name: vue-static-template
description: 'Build static sites, docs, and HTML emails with Vue Static Template (`vite-plugin-vue-static`, `@vue-static-template/lulu`, `@vue-static-template/node`, `@vue-static-template/core`, `@vue-static-template/markdown`, `@vue-static-template/use`, `create-vue-static`) using its zero-VDOM Vue 3 SFC subset. Use when creating, editing, configuring, or debugging projects using these packages.'
---

# Vue Static Template

面向静态出包（SSG）的零 VDOM Vue 3 SFC 编译器。本 Skill 仅作薄入口，详细配置、进阶方案和排错以线上 `llms.txt` 为准。

## 查阅最新文档（权威入口）

配置、路由、API、Markdown、延迟水合、组件库或排错前，先查目录再拉取单篇 `.md`：

- 目录索引（首选）：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 全量合集（仅需通览时使用）：`https://bosens-china.github.io/Vue-static-template/llms-full.txt`

## 选包与脚手架

- **静态站点（Vite 8，`vite >= 8.4.0`）**：`vite-plugin-vue-static`
- **Node.js 编程式编译（邮件、报表，零 Vite）**：`@vue-static-template/node`
- **纯编译内核 / 浏览器入口（`./browser`）**：`@vue-static-template/core`
- **官方组件库与扩展**：`@vue-static-template/lulu`（零 VDOM UI 组件库，配套 `lulu-static` Skill）、`@vue-static-template/markdown`（`.md` 页面与 `getPages()`）、`@vue-static-template/use`（浏览器组合式函数与 `defineStore`）

新建站点用零交互脚手架（`minimal` 产出 0 B JS）：

```bash
pnpm create vue-static my-site --template minimal
pnpm create vue-static my-blog --template blog
```

## 离线核心红线（防踩坑速查）

1. **脚本块**：有脚本只用 `<script setup lang="ts">`（纯静态可省）；禁裸 `<script>`、Options API、JSX/TSX 和顶层 `await`。
2. **样式块**：只用原生 `<style>` 和 `<style scoped>`（可配 UnoCSS）；共享外部 CSS 在 `<script setup lang="ts">` 写副作用导入 `import '@/styles/foo.css'`；禁 SCSS/Less、`<style module>` 和 CSS `v-bind()`。
3. **指令唯一写法**：事件只用 `@event="fn"` 或 `@event="fn(arg)"`，**禁内联赋值与匿名箭头函数**（如 `@click="count++"`、`@click="() => ..."`）；属性和插槽只用 `:attr`、`v-bind="obj"`、`#name`、`{{ expr }}`，禁 `v-bind:`、`v-slot:`、`v-text` 和动态参数。
4. **宏与三个导入来源**：`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel` 免导入（Vue 3.5 解构默认值，禁 `withDefaults`）；其余原语和编译期宏按场景显式导入，**`.vue` 内严禁从 `'vue'` 导入运行时符号**（允许 `import type`），且须单变量独立声明：
   - 站点 `.vue` 文件 → `'vite-plugin-vue-static'`
   - 独立组件库 `.ts` 组合式函数 → `'@vue-static-template/core/reactivity'`
   - Node.js 编程式编译 → `'@vue-static-template/node'`
5. **禁 Vue 运行时特性**：禁 `reactive`、`toRefs`、生命周期钩子（`onMounted` 等）、`provide`/`inject`、`useSlots()`、自定义指令，以及 `<Teleport>`、`<Transition>`、`<KeepAlive>`、`<component :is>`；需要按插槽有无裁剪空外壳时，直接在模板使用编译期静态 `$slots.<name>`（如 `v-if="$slots.cover"`，会按调用点死分支剪枝并保持 0 B JS）。
6. **页面与路由**：页面根目录固定为 `src/pages/`（不支持 `App.vue`），布局用 `layout.vue`，批量页 `[param].vue` 配 `[param].paths.ts`（`definePaths()`）；站内链接用 `href()`，`usePage()` 不可解构；`tsconfig.json` 配 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 并含 `.vue-static/**/*.d.ts`（自动包含 `vite-plugin-vue-static/client` 样式副作用环境类型，TS 7.1 导入 `.css` 零报错）。
7. **构建优化与日常核心**：`vueStatic()` 支持 `bundleStrategy`（`'auto' | 'readable' | 'compact'`，默认 `'auto'`，在 `build.minify` 开启时自动切换为 `'compact'` 合并亚 KB 单页胶水块）与 `minifyHtml`（保留 `<pre>`/`<code>`/`<textarea>`/`<script>`/`<style>` 与行内空白的安全 HTML 压缩）；日常聚焦核心 API（`ref`、`computed`、`defineProps`、`defineEmits`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`、`vueStatic()`、`definePaths`、`markdown()`、`getPages`）；返回 `ref`/`computed` 的函数命名 `useXxx`；构建期依赖与浏览器工具分 `.ts` 存放。

## 改后校验与诊断

优先跑 `pnpm verify` 或标准 Vite 工具链（原生 TS 7.1 `tsc` 零 `vue` 检查 `.vue`）：

```bash
pnpm exec vue-static check --full --format json
pnpm exec tsc --noEmit --runExternalCode
pnpm exec vue-static inspect --format json
pnpm lint && pnpm build
```
