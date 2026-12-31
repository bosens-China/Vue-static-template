---
name: LuBadge
slug: lu-badge
title: 角标
category: 基础
order: 6
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuBadge.vue'
usageCode: '<LuBadge :count="12"><LuButton icon="bell" :icon-only="true" aria-label="通知" /></LuBadge>'
summary: '零运行时数字与红点角标，支持封顶截断（99+）、状态红点、附着定位以及无子元素时的独立行内模式。'
---

用于按钮、头像或导航项右上角的未读数与状态提醒。省略默认插槽时，通过 CSS `:empty +` 自动切换为独立行内徽标（0 B JS）。

## 代码演示

:::demo badge-basic
title: 附着角标、封顶数字、红点与独立使用
description: 支持配合按钮或头像附着显示，超过 max 自动显示 99+；无子节点时自动退化为独立行内徽标。
:::

## Props

| 名称       | 类型                                                           | 默认值      | 说明                                        |
| :--------- | :------------------------------------------------------------- | :---------- | :------------------------------------------ |
| `count`    | `number`                                                       | `undefined` | 显示的数值，超过 `max` 时自动显示 `${max}+` |
| `text`     | `string`                                                       | `''`        | 自定义短文本角标（优先级高于 `count`）      |
| `max`      | `number`                                                       | `99`        | 数字封顶上限                                |
| `dot`      | `boolean`                                                      | `false`     | 仅展示状态红点，不显示数字                  |
| `showZero` | `boolean`                                                      | `false`     | 当 `count` 为 `0` 时是否仍然展示            |
| `hidden`   | `boolean`                                                      | `false`     | 是否隐藏角标                                |
| `variant`  | `'danger' \| 'primary' \| 'success' \| 'warning' \| 'default'` | `'danger'`  | 语义背景色调                                |
| `offsetX`  | `number`                                                       | `0`         | 水平微调偏移量（`px`）                      |
| `offsetY`  | `number`                                                       | `0`         | 垂直微调偏移量（`px`）                      |

## Slots

| 插槽名     | 说明                                         |
| :--------- | :------------------------------------------- |
| `#default` | 被附着的目标元素（省略时渲染为独立行内徽标） |

## CSS Tokens

| Token               | 默认值 | 说明               |
| :------------------ | :----- | :----------------- |
| `--lu-badge-height` | `18px` | 角标高度与最小宽度 |
