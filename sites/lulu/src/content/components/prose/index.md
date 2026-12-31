---
name: LuProse
slug: lu-prose
title: Markdown 排版
category: 内容与文档
order: 28
tier: 默认 0 B JS（可按需增强）
importPath: '@vue-static-template/lulu/LuProse.vue'
usageCode: '<LuProse :html="articleHtml" copyable zoomable />'
summary: '零依赖 Markdown 正文排版容器，内置 .lu-prose / .md-prose 双作用域样式，支持按需启用代码一键复制与图片原生灯箱。'
---

用于承载 Markdown 渲染后的 HTML 或手写文档内容，完整覆盖标题锚点、列表、任务清单、GFM 提示块、代码、响应式表格、脚注与折叠块。默认保持 **0 B JS**，仅在开启 `copyable` 或 `zoomable` 时通过事件委托注入轻量增强脚本。

## 代码演示

:::demo basic
title: 基础排版与 GFM 元素
description: 展示标题、引用、Callout 提示块、任务列表、表格与原生 details 折叠块。
:::

:::demo interactive
title: 代码复制与图片灯箱
description: 开启 copyable 与 zoomable 后，自动为裸 pre 代码块补充复制按钮并为图片绑定原生 dialog 灯箱。
:::

## Props

| 名称       | 类型                   | 默认值  | 说明                                         |
| :--------- | :--------------------- | :------ | :------------------------------------------- |
| `size`     | `'sm' \| 'md' \| 'lg'` | `'md'`  | 正文字号与行高档位                           |
| `maxWidth` | `string`               | `''`    | 正文最大宽度（如 `'720px'`）                 |
| `html`     | `string`               | `''`    | 可选的预渲染 HTML 字符串；不传时渲染默认插槽 |
| `copyable` | `boolean`              | `false` | 是否启用正文代码块事件委托一键复制           |
| `zoomable` | `boolean`              | `false` | 是否启用正文图片原生 `<dialog>` 灯箱预览     |

## Slots

| 名称      | 说明                                 |
| :-------- | :----------------------------------- |
| `default` | 自定义正文内容（未传 `html` 时渲染） |

## CSS Tokens

| 名称                     | 默认值                       | 说明         |
| :----------------------- | :--------------------------- | :----------- |
| `--lu-prose-font-size`   | `14.5px`                     | 正文基础字号 |
| `--lu-prose-line-height` | `1.72`                       | 正文行高     |
| `--lu-prose-text`        | `var(--ui-dark, #4c5161)`    | 正文文本颜色 |
| `--lu-prose-heading`     | `var(--ui-heading, #1e2433)` | 标题文本颜色 |
