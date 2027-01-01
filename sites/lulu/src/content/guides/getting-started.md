---
slug: getting-started
title: LuLu 组件库快速上手
group: 使用指南
order: 1
summary: 安装 @vue-static-template/lulu，引入 tokens.css 并按子路径按需导入 54 个零 VDOM Vue 3 SFC 组件。
---

## 简介

**LuLu Static**（`@vue-static-template/lulu`）是 `vite-plugin-vue-static` 官方配套的零 VDOM 组件库，基于 LuLu UI (Edge) 视觉与交互语义重构，提供 **54 个按需导出组件**（覆盖基础、布局、导航、表单、内容与文档、数据与营销、浮层、反馈 8 大分类）。

- **零 VDOM 运行时**：无需安装 `vue` 运行时包，静态组件编译为 **0 B JS**，交互组件编译为细粒度原生 DOM 绑定。
- **子路径精准按需**：通过 `package.json#exports` 直接导入单个 `.vue` SFC，未用到的组件、图标与样式完全不进入最终构建产物。
- **原生 CSS 设计令牌**：不依赖 Tailwind、UnoCSS 或 CSS 预处理器，开箱支持亮/暗双色与局部令牌覆写。

> 若尚未完成 `vite-plugin-vue-static` 基础项目搭建与路由配置，请先参阅框架文档 [快速上手](../framework/docs/quick-start.html) 与 [SFC 语法约束](../framework/docs/syntax.html)。

## 安装

在已配置 `vite-plugin-vue-static`（`>= 0.23.0`）的项目中安装组件库：

```bash
pnpm add @vue-static-template/lulu
```

组件库以 `vite-plugin-vue-static` 作为 `peerDependencies`，仅内置轻量表单校验依赖 `async-validator`，无需额外安装 `vue` 或样式插件。

## 引入设计令牌与组件

在根布局（例如 `src/pages/layout.vue`）中通过副作用导入加载一次 `tokens.css`，随后在任意页面或组件中按子路径直接导入所需组件：

```vue
<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
</script>

<template>
  <LuSpace size="md" align="center">
    <LuButton variant="primary" icon="zap">开始构建</LuButton>
    <LuPopover title="确认部署？" :confirm="true" confirm-variant="primary">
      <template #trigger>
        <LuButton variant="default">气泡确认</LuButton>
      </template>
    </LuPopover>
  </LuSpace>
</template>
```

> 在根布局引入 `@vue-static-template/lulu/tokens.css` 后，Vite 会在默认 `build.cssCodeSplit: true` 模式下将其稳定提取至跨页共享的 `assets/css/common-[hash].css`，且保持 0 B JS。

## 零 VDOM 自动分层

无需手动标注服务端或客户端组件，编译器会自动按每个组件是否包含客户端交互状态进行分层输出：

| 编译层次                 | 代表组件                                                                                                                                                                                                                                                                                                                 | 产物特征                                                                                                                                                                           |
| :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **纯静态组件（0 B JS）** | `LuButton`、`LuIcon`、`LuTag`、`LuKbd`、`LuAvatar`、`LuBadge`、`LuDivider`、`LuCard`、`LuSpace`、`LuContainer`、`LuGrid`、`LuLayout`、`LuScrollbar`、`LuConfigProvider`、`LuMenu`、`LuPager`、`LuCollapse`、`LuRadio`、`LuCheckbox`（默认）、`LuProse`、`LuSteps`、`LuCompare`、`LuTimeline`、`LuStatistic`、`LuMarquee` | 仅输出语义化 HTML 与作用域 CSS，无外部 `<script>`；折叠面板、单/多选与表单分组优先利用 `<details name>` 与原生 `<input>`（`LuCheckbox` 仅在 `:indeterminate="true"` 时输出轻脚本） |
| **轻量交互组件**         | `LuPagination`、`LuTab`、`LuDialog`、`LuDrawer`、`LuPopover`、`LuSegmented`、`LuDrop`、`LuSwitch`、`LuInput`、`LuSelect`、`LuTable`、`LuForm`、`LuCommand`、`LuToc`、`LuBackTop`                                                                                                                                         | 编译为细粒度原生 DOM 绑定函数；弹窗、抽屉与气泡优先采用原生 `<dialog>` / Popover API 进入 Top Layer，仅按需共享轻信号内核                                                          |

## 图标按需内联与公共类型

- **按需图标**：`LuIcon` 在构建期仅内联实际用到的内置 SVG 路径；自定义图标 `defineIcon()` 与全局注册写法见 [图标与自定义 SVG](./icons.html)。

- **零运行时类型入口**：所有组件选项、表单校验规则与主题类型均可从 `@vue-static-template/lulu/types` 统一导入：

```ts
import type {
  FieldValidationRule,
  LuConfigOptions,
  LuMenuGroup,
  LuPagerLink,
  LuSelectOption,
  LuTableColumn,
  LuThemeMode,
} from '@vue-static-template/lulu/types'
```

## 下一步

- [主题定制与排版样式](./theming.html)：了解三层 CSS Token、暗黑模式、`buildThemeInitScript()`、`LuConfigProvider` 与 `prose.css`。
- [组件总览](./components.html)：浏览全部 8 大分类组件的可交互演示与 API 文档。
- [图标与自定义 SVG](./icons.html)：查看内置按需图标、`defineIcon()` 与全局注册表用法。
- [组合式函数与工具](./composables.html)：查阅 `useTheme`、`useColorMode`、`useClipboard`、`useLightTip` 与零依赖 DOM 工具。
- [Vue 组件改造和生态接入](../framework/docs/components.html)：查看如何基于相同零 VDOM 范式封装自定义组件。
