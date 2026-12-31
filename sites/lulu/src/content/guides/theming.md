---
slug: theming
title: 主题定制与排版样式
group: 使用指南
order: 2
summary: 掌握三层原生 CSS 设计令牌（--ui-* -> --lu-*）、auto/light/dark 三态主题、轻量 useColorMode()、buildThemeInitScript()、LuConfigProvider 与 prose.css。
---

## 三层 CSS 设计令牌

全部 54 个组件统一由三层原生 CSS 自定义属性驱动，依靠浏览器原生继承实现全局换肤与局部覆写（运行时 **0 B JS**）：

```text
Layer 1 · Global Tokens (--ui-*)      品牌色板、语义色、圆角、控件高度、字号、间距与动效时长
   ↓ CSS 继承与 var() 引用
Layer 2 · Semantic Tokens (--ui-*)    画布与浮层表面、标题/正文/辅助字色、边框层级、焦点环与选中态
   ↓ var(--lu-xxx, var(--ui-yyy, fallback))
Layer 3 · Component Tokens (--lu-*)   各组件暴露的尺寸、圆角、内边距与表面覆写变量
```

- **覆写 `--ui-*`**：所有组件同步联动品牌色、圆角、控件高度与暗黑表面。
- **覆写 `--lu-*`**：仅精确调整目标组件（例如设置 `--lu-button-radius: 999px` 实现胶囊按钮而不影响输入框）。
- **派生变量说明**：`--ui-focus-ring` 与 `--ui-list-selected` 在 `:root` / `html.dark` 基于 `--ui-blue` 派生；全局修改 `:root` 时自动重算，局部容器覆写主色时建议使用 `<LuConfigProvider primary-color="...">` 自动同步派生。

## Auto / Light / Dark 三态主题与 `useTheme()`

`useTheme()` 默认采用 **`auto`（跟随系统）** 模式，支持 `auto` / `light` / `dark` 三态，并将状态同步到 `<html>` 的 `class="dark"`、`data-theme`、`data-lu-theme` 与 `data-theme-mode`，同时持久化到 `localStorage`（键名 `lulu-theme-mode`）。

```vue
<script setup lang="ts">
import { useTheme } from '@vue-static-template/lulu/composables/useTheme'
import type { LuThemeMode } from '@vue-static-template/lulu/types'

const { mode, isDark, setMode, toggleDark, toggleMode, selectPreset, setRadius, resetTheme } =
  useTheme()

function switchMode(next: LuThemeMode) {
  setMode(next)
}
</script>

<template>
  <!-- 单按钮日/月翻转：即使当前处于 auto，首次点击也会立即切换亮暗 -->
  <button type="button" @click="toggleDark">
    切换亮暗（当前：{{ isDark ? '深色' : '浅色' }}）
  </button>
  <!-- 三态循环：auto -> light -> dark -->
  <button type="button" @click="toggleMode">模式：{{ mode }}</button>
  <button type="button" @click="switchMode('auto')">跟随系统</button>
</template>
```

| 名称           | 类型                          | 说明                                                            |
| :------------- | :---------------------------- | :-------------------------------------------------------------- |
| `mode`         | `Ref<LuThemeMode>`            | 当前主题模式（`'auto' \| 'light' \| 'dark'`）                   |
| `isDark`       | `ComputedRef<boolean>`        | 当前实际生效是否为暗黑模式                                      |
| `setMode`      | `(next: LuThemeMode) => void` | 切换至指定主题模式                                              |
| `toggleDark`   | `() => void`                  | 按当前视觉明暗立即翻转 `light <-> dark`                         |
| `toggleMode`   | `() => void`                  | 按 `auto -> light -> dark` 三态循环切换                         |
| `selectPreset` | `(presetId: string) => void`  | 应用内置品牌色预设（如 `'lulu-blue'`、`'emerald'`、`'indigo'`） |
| `setRadius`    | `(px: number) => void`        | 动态调整全局基础圆角 `--ui-radius`                              |
| `resetTheme`   | `() => void`                  | 清除自定义变量覆盖并恢复默认 `auto` 模式                        |

## 首屏防闪烁：`buildThemeInitScript()`

静态多页站点为避免刷新时先闪现浅色再切到深色，组件库提供了零依赖辅助函数 `buildThemeInitScript()`。在 `vite.config.ts` 中通过 Vite `transformIndexHtml` 将其注入每个页面的 `<head>`，即可在首帧绘制前恢复亮暗状态、品牌预设与 `--ui-*` 自定义变量：

```ts
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'

function injectThemeInitScript(): Plugin {
  return {
    name: 'site-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildThemeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  plugins: [injectThemeInitScript(), vueStatic()],
})
```

## 轻量纯亮暗切换：`utils/color-mode` 与 `useColorMode()`

如果博客或文档站**只需要 `auto` / `light` / `dark` 切换**（不需要品牌调色盘预设或 CSS 代码片段生成器），可以改用更轻量的独立入口，避免将 `LU_THEME_PRESETS` 与调色逻辑打入页面产物；两者共享同一个 `lulu-theme-mode` 存储键、`html.dark` / `data-theme*` 属性与 `lulu-theme-updated` 同步事件，可与 `useTheme()` 无缝互通：

- **零响应式原生 DOM 绑定（`@vue-static-template/lulu/utils/color-mode`）**：不依赖 `@vue/reactivity`，通过 `bindColorModeToggle()` 直接绑定按钮点击、系统偏好与跨标签同步，并配套极简 `<head>` 防闪烁脚本 `buildColorModeInitScript()`。

```ts
import {
  bindColorModeToggle,
  buildColorModeInitScript,
} from '@vue-static-template/lulu/utils/color-mode'

// vite.config.ts 中可改用 buildColorModeInitScript() 生成极简防闪烁脚本
const cleanup = bindColorModeToggle(document.querySelector('#theme-btn'), {
  behavior: 'toggleDark', // 或 'cycle'（auto -> light -> dark）
})
```

- **轻量响应式组合式函数（`@vue-static-template/lulu/composables/useColorMode`）**：在 `.vue` 中需要响应式绑定文案或图标时使用，仅暴露 `mode`、`resolvedMode`、`isDark`、`modeLabel`、`setMode`、`toggleMode`、`toggleDark`。

```vue
<script setup lang="ts">
import { useColorMode } from '@vue-static-template/lulu/composables/useColorMode'

const { modeLabel, isDark, toggleDark, toggleMode } = useColorMode()
</script>

<template>
  <button type="button" @click="toggleDark">{{ isDark ? '深色' : '浅色' }}</button>
  <button type="button" @click="toggleMode">{{ modeLabel }}</button>
</template>
```

## 全局 CSS 覆写与常用令牌

在根布局中 `@vue-static-template/lulu/tokens.css` 之后导入自定义样式表，即可在 **0 B JS** 下完成品牌定制：

```css
/* theme.css —— 在 tokens.css 之后引入 */
:root {
  --ui-blue: #109966;
  --ui-dark-blue: #0a754d;
  --ui-radius: 6px;
  --ui-component-height: 38px;
  --ui-font: 14px;
  --lu-button-radius: 999px;
}

html.dark {
  --ui-blue: #34d399;
  --ui-dark-blue: #10b981;
  --ui-page-bg: #09090b;
  --ui-white: #111113;
}
```

| Token                   | 浅色默认值 | 暗黑默认值 | 说明                                         |
| :---------------------- | :--------- | :--------- | :------------------------------------------- |
| `--ui-blue`             | `#2a80eb`  | `#3b82f6`  | 品牌主色（按钮主色、链接、选中态与焦点高亮） |
| `--ui-dark-blue`        | `#0057c3`  | `#60a5fa`  | 主色悬停 / 按下交互色                        |
| `--ui-green`            | `#1cad70`  | `#22c55e`  | 成功语义色                                   |
| `--ui-orange`           | `#f59b00`  | `#f59e0b`  | 警告语义色                                   |
| `--ui-red`              | `#eb4646`  | `#ef4444`  | 危险 / 错误语义色                            |
| `--ui-page-bg`          | `#ffffff`  | `#09090b`  | 页面根画布底色                               |
| `--ui-white`            | `#ffffff`  | `#111113`  | 卡片、抽屉、弹窗与表单控件表面色             |
| `--ui-light`            | `#f7f9fa`  | `#131316`  | 次级表面 / 侧栏 / 表头背景色                 |
| `--ui-heading`          | `#1e2433`  | `#fafafa`  | 标题与强调字色                               |
| `--ui-dark`             | `#4c5161`  | `#d4d4d8`  | 正文默认字色                                 |
| `--ui-gray`             | `#767f90`  | `#a1a1aa`  | 辅助说明与占位符字色                         |
| `--ui-border`           | `#d0d0d5`  | `#27272a`  | 控件与容器主边框色                           |
| `--ui-light-border`     | `#ededef`  | `#1c1c20`  | 分割线与轻量描边色                           |
| `--ui-radius`           | `4px`      | 继承       | 全局基础圆角半径                             |
| `--ui-component-height` | `40px`     | 继承       | 按钮、输入框与选择器基准高度                 |
| `--ui-font`             | `14px`     | 继承       | 组件基准字号                                 |
| `--ui-space`            | `12px`     | 继承       | 默认组件间距                                 |
| `--ui-animate-time`     | `0.2s`     | 继承       | 过渡动效时长                                 |

## 局部覆盖：`LuConfigProvider`

`<LuConfigProvider>` 直接在容器上输出内联 CSS 变量与 `data-lu-theme` 作用域（严格 **0 B JS**），无需运行时 Context 即可支持嵌套局部换肤、强制亮/暗卡片或紧凑表单密度。传入 `primary-color` 时会自动同步派生 `--ui-dark-blue`、`--ui-focus-ring` 与 `--ui-list-selected`：

```vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import type { LuConfigOptions } from '@vue-static-template/lulu/types'

const compactTokens: LuConfigOptions['tokens'] = {
  '--lu-button-radius': '999px',
  '--lu-input-padding-x': '10px',
}
</script>

<template>
  <LuConfigProvider
    theme="dark"
    size="sm"
    :radius="6"
    primary-color="#109966"
    motion="fast"
    :tokens="compactTokens"
    surface
  >
    <LuButton variant="primary">紧凑胶囊按钮</LuButton>
    <LuInput placeholder="局部暗黑紧凑输入框" />
  </LuConfigProvider>
</template>
```

更多配置项与明暗嵌套演示请查阅 [LuConfigProvider 组件文档](./lu-config-provider.html)。

## Markdown 排版与 API 表样式：`prose.css`

面向文档站、博客与更新日志页面，组件库内置了 **0 B JS** 的共享排版样式表 `@vue-static-template/lulu/prose.css`（同时作用于 `.lu-prose` 与 `.md-prose`）：

```vue
<script setup lang="ts">
import '@vue-static-template/lulu/prose.css'
import LuProse from '@vue-static-template/lulu/LuProse.vue'
</script>

<template>
  <LuProse :html="articleHtml" :copyable="true" :zoomable="true" />
</template>
```

`prose.css` 开箱提供以下能力：

- **文章排版**：标题层级、锚点悬停显示与 `scroll-margin-top`（避开吸顶导航栏）、引用块、任务列表、脚注与 `<details>` 样式。
- **双主题代码块**：兼容 Shiki `github-light` / `github-dark`（`defaultColor: false`）自动切换，以及 `.md-code-wrap` 复制按钮布局。
- **移动端表格自适应**：普通数据表在 H5（`<= 768px`）保持横向滚动与首列吸顶；带有 `.md-table--api` 与 `data-api-col` / `data-label` 的 API 表格通过纯 CSS 自动转为纵向属性卡片（0 B JS）。

搭配 [LuProse](./lu-prose.html)、[LuCodeBlock](./lu-code-block.html)、[LuToc](./lu-toc.html) 与 [LuPager](./lu-pager.html) 可零 VDOM 组装完整的文档与博客阅读体验。
