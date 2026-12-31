---
name: lulu-static
description: 'Use LuLu Static (@vue-static-template/lulu) — the official zero-VDOM Vue 3.5 SFC component library for vite-plugin-vue-static across 8 categories — with subpath imports, prose.css, native CSS design tokens (--ui-* / --lu-*), lightweight useColorMode() / utils/color-mode, auto/light/dark theming, and LuConfigProvider. Trigger whenever installing, configuring, styling, or building pages with @vue-static-template/lulu.'
---

# LuLu Static (`@vue-static-template/lulu`)

面向 `vite-plugin-vue-static`（`>= 0.23.0`）的官方零 VDOM Vue 3.5 SFC 组件库，覆盖基础、布局、导航、表单、内容与文档、数据与营销、浮层、反馈 8 大分类，基于三层原生 CSS 设计令牌驱动亮/暗双色主题。

## 查阅最新线上文档（唯一权威来源）

本 Skill 不在本地维护组件与指南文档副本。编写代码、查询组件 Props / Events / Slots / CSS Tokens 或排查主题配置前，**先读取线上 `llms.txt` 索引，再按需仅抓取涉及的单篇 Markdown 文档**：

- LuLu 文档索引（优先读取）：`https://bosens-china.github.io/Vue-static-template/lulu/llms.txt`
- 单篇组件或 LuLu 指南文档：`https://bosens-china.github.io/Vue-static-template/lulu/<slug>.md`（如 `getting-started.md`、`theming.md`、`lu-button.md`）
- LuLu 全量单文件（仅需通览全部组件文档时使用）：`https://bosens-china.github.io/Vue-static-template/lulu/llms-full.txt`
- 全站生态总索引：`https://bosens-china.github.io/Vue-static-template/llms.txt`
- 在线组件文档站：`https://bosens-china.github.io/Vue-static-template/lulu/`

不要凭记忆猜测组件属性名、事件签名或 CSS Token 名称；涉及具体组件时，一律先从 `llms.txt` 定位对应 `.md` 地址并阅读线上原文。

## 核心使用约定

1. **按子路径独立导入**：组件统一按 `@vue-static-template/lulu/Lu<Name>.vue` 导入（静态组件编译期严格 0 B JS，纯无状态组件可直接内联进动态 `v-if` / `v-for`），并在根布局中通过副作用导入加载一次 `@vue-static-template/lulu/tokens.css`（渲染 Markdown / 文档正文时按需引入 `@vue-static-template/lulu/prose.css`）。
2. **编译期 `$slots.*` 剪枝与标准断点**：需搭配 `vite-plugin-vue-static >= 0.23.0` 以启用 `LuCard` / `LuLayout` 的编译期 `$slots.<name>` 死分支剪枝（未传入可选插槽时不输出空包裹 DOM）；`LuLayout`（`mobileBreakpoint?: 'sm' | 'md' | 'lg'`，默认 `'lg'`）与 `LuGrid` 均对齐标准响应式断点（`1024px` / `768px` / `640px`）。
3. **遵循零 VDOM SFC 边界**：页面与组件必须使用 `<script setup lang="ts">` 与 Vue 3.5 短写指令（`:attr` / `@event` / `#slot` / `v-model`），响应式原语与编译期宏从 `vite-plugin-vue-static`（独立 `.ts` 组合式函数从 `@vue-static-template/core/reactivity` 或 `vite-plugin-vue-static/reactivity`）导入，禁止从 `'vue'` 导入运行时 API；不使用 Options API、`reactive`、`onMounted` 或 `<Teleport>` / `<Transition>`。
4. **亮暗主题与全局/局部配置**：
   - 纯内容/文档站仅需 `auto` / `light` / `dark` 切换时，优先使用轻量入口 `@vue-static-template/lulu/composables/useColorMode`（或零响应式 DOM 绑定 `@vue-static-template/lulu/utils/color-mode` 的 `bindColorModeToggle()` + `buildColorModeInitScript()`），避免引入调色盘预设体积；
   - 需要品牌预设调色盘与圆角/高度动态调节时，使用 `@vue-static-template/lulu/composables/useTheme` 与 `buildThemeInitScript()`（与 `useColorMode()` 共享存储键与同步事件）；
   - 全局或局部密度、主色、圆角与 `--lu-*` 覆写使用 0 B JS 的 `<LuConfigProvider>`；`LuToc` 原生兼容 `usePage().headings`。
