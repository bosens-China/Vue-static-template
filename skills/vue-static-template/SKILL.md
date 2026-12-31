---
name: vue-static-template
description: 'Build static sites, docs, and HTML emails with Vue Static Template (`vite-plugin-vue-static`, `@vue-static-template/lulu`, `@vue-static-template/node`, `@vue-static-template/core`, `@vue-static-template/markdown`, `@vue-static-template/use`, `create-vue-static`) using its zero-VDOM Vue 3 SFC subset. Use when creating, editing, configuring, or debugging projects using these packages.'
---

# Vue Static Template

编译期 Vue 3 静态出包（SSG）编译器，零 VDOM 与水合。本 Skill 仅作薄入口，详细 API、配置与排错以线上 `llms.txt` 为准。

## 查阅最新文档（权威入口）

修改配置、路由、API、组件库或排错前，先读总索引再按需拉取子站 `llms.txt` 或单篇 `.md`：

- 总目录索引（首选）：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 分模块索引：`framework/llms.txt`（框架与 API）、`lulu/llms.txt`（LuLu UI）、`hooks/llms.txt`（`@vue-static-template/use`）
- 全量合集（仅需通览时用）：`https://bosens-china.github.io/Vue-static-template/llms-full.txt`

## 选包与脚手架

- **静态站点（Vite `>= 8.4.0`）**：`vite-plugin-vue-static`
- **Node.js 编程式编译（邮件/报表，零 Vite）**：`@vue-static-template/node`
- **纯编译内核 / `./browser`**：`@vue-static-template/core`
- **官方生态**：`@vue-static-template/lulu`（配套 `lulu-static` Skill）、`@vue-static-template/markdown`（`.md` 页面与 `getPages()`）、`@vue-static-template/use`（组合式函数与 `defineStore`）

```bash
pnpm create vue-static my-site --template minimal # 0 B JS 起步
pnpm create vue-static my-blog --template blog    # Markdown + 批量路由
```

## 离线核心红线（防踩坑速查）

1. **脚本块**：仅 `<script setup lang="ts">`（纯静态可省）；禁裸 `<script>`、Options API、JSX/TSX 与顶层 `await`。
2. **样式块**：仅原生 `<style>` / `<style scoped>`（可配 UnoCSS）；共享 CSS 用 `import '@/styles/foo.css'`；禁 SCSS/Less、`<style module>` 与 CSS `v-bind()`。
3. **指令唯一写法**：事件只写 `@event="fn"` 或 `@event="fn(arg)"`，**禁内联赋值与匿名箭头函数**；属性/插槽只用 `:attr`、`v-bind="obj"`、`#name`、`{{ expr }}`，禁 `v-bind:`、`v-slot:`、`v-text` 与动态参数。
4. **宏与三个导入来源**：`defineProps`、`defineEmits`、`defineSlots`、`defineModel` 免导入（Vue 3.5 解构默认值，禁 `withDefaults`）；其余原语/宏单变量独立声明，**`.vue` 严禁从 `'vue'` 导入运行时符号**（仅允许 `import type`）：
   - 站点 `.vue` → `'vite-plugin-vue-static'`
   - 独立组件库 `.ts` 组合式函数 → `'@vue-static-template/core/reactivity'`
   - Node.js 编程式编译 → `'@vue-static-template/node'`
5. **禁 Vue 运行时特性**：禁 `reactive`、`toRefs`、生命周期钩子（`onMounted` 等）、`provide`/`inject`、`useSlots()`、自定义指令及 `<Teleport>`/`<Transition>`/`<KeepAlive>`/`<component :is>`；按插槽有无裁剪空外壳用编译期 `$slots.<name>`（如 `v-if="$slots.cover"`）。
6. **页面与类型**：页面位于 `src/pages/`（无 `App.vue`），布局用 `layout.vue`，批量页用 `[param].vue` + `[param].paths.ts`；链接用 `href()`，`usePage()` 不可解构；返回 `ref`/`computed` 的函数命名 `useXxx`，构建期与浏览器工具分 `.ts` 存放；`tsconfig.json` 配 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 并含 `.vue-static/**/*.d.ts`。

## 改后校验与诊断

优先跑 `pnpm verify`，或手动执行全套检查（TS 7.1 零 `vue` 校验 `.vue`）：

```bash
pnpm exec vue-static check --full --format json
pnpm exec tsc --noEmit --runExternalCode
pnpm exec vue-static inspect --format json
pnpm lint && pnpm build
```
