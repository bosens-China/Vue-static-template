---
name: LuDemoBlock
slug: lu-demo-block
title: 示例演示容器
category: 内容与文档
order: 35
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuDemoBlock.vue'
usageCode: '<LuDemoBlock title="基础用法" :code="src"><LuButton>点击</LuButton></LuDemoBlock>'
summary: '面向文档站与组件展厅的通用演示容器，支持折叠源码、一键复制、徽标标签以及自定义 #actions / #code 插槽。'
---

将交互演示舞台与可折叠源码视图打包在一起，适合文档站、设计系统展示页以及需要「预览 + 编译产物」双视图切换的场景。

## 代码演示

:::demo basic
title: 基础演示容器
description: 内置标题、描述、徽标、语言标识、一键复制与源码折叠交互。
:::

:::demo custom-code
title: 自定义工具栏与源码插槽
description: 通过 #actions 与 #code 插槽自由替换源码渲染器（如嵌套 LuCodeBlock 或多标签页）。
:::

## Props

| 名称              | 类型      | 默认值       | 说明                                 |
| :---------------- | :-------- | :----------- | :----------------------------------- |
| `title`           | `string`  | `'示例演示'` | 演示块标题                           |
| `description`     | `string`  | `''`         | 标题下方说明文本                     |
| `anchorId`        | `string`  | `''`         | 标题锚点 `id`（用于目录跳转）        |
| `badge`           | `string`  | `''`         | 标题右侧状态徽标文本                 |
| `code`            | `string`  | `''`         | 原始源码文本（用于复制与无高亮兜底） |
| `highlightedHtml` | `string`  | `''`         | 预渲染的 Shiki 高亮 HTML             |
| `lang`            | `string`  | `''`         | 工具栏左侧显示的语言标识             |
| `defaultExpanded` | `boolean` | `false`      | 初始是否展开源码区域                 |
| `copyable`        | `boolean` | `true`       | 是否显示复制按钮                     |

## Slots

| 名称      | 说明                                                         |
| :-------- | :----------------------------------------------------------- |
| `default` | 演示舞台内容区                                               |
| `actions` | 工具栏左侧自定义操作扩展                                     |
| `code`    | 自定义源码展示区（覆盖默认 `highlightedHtml` / `code` 视图） |

## CSS Tokens

| 名称                | 默认值                              | 说明           |
| :------------------ | :---------------------------------- | :------------- |
| `--lu-demo-border`  | `var(--ui-border, #d0d0d5)`         | 容器边框色     |
| `--lu-demo-radius`  | `calc(var(--ui-radius, 4px) + 2px)` | 容器圆角       |
| `--lu-demo-bg`      | `var(--ui-page-bg, #ffffff)`        | 演示舞台背景色 |
| `--lu-demo-padding` | `24px 20px`                         | 演示舞台内边距 |
