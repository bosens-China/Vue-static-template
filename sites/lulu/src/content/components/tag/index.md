---
name: LuTag
slug: lu-tag
title: 标签
category: 基础
order: 3
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuTag.vue'
usageCode: '<LuTag variant="success" icon="check-circle">0 B JS</LuTag>'
summary: '克制的语义状态与分类标签，支持 subtle / outline / solid 三种表面层次与可选前置图标。'
---

适用于表格状态列、属性分类与筛选条件标识，支持 `subtle`、`outline` 与 `solid` 三种表面层次以及前置语义图标。

## 代码演示

:::demo appearances
title: 语义色与三种外观层次
description: 通过 variant 指定语义色，通过 appearance 区分柔和底色（subtle）、描边（outline）与实心（solid）。
:::

:::demo sizes-icons
title: 紧凑尺寸与图标组合
description: 配合 icon 属性在表格与列表里明确传达状态，避免仅凭颜色区隔信息。
:::

## Props

| 名称         | 类型                                                           | 默认值      | 说明             |
| :----------- | :------------------------------------------------------------- | :---------- | :--------------- |
| `variant`    | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | 语义色彩类型     |
| `appearance` | `'subtle' \| 'outline' \| 'solid'`                             | `'subtle'`  | 表面呈现风格     |
| `size`       | `'sm' \| 'md'`                                                 | `'md'`      | 高度与内边距规格 |
| `icon`       | `LuIconName`                                                   | `undefined` | 可选前置语义图标 |

## Slots

| 插槽名     | 说明         |
| :--------- | :----------- |
| `#default` | 标签文本内容 |

## CSS Tokens

| Token             | 默认值                  | 说明                             |
| :---------------- | :---------------------- | :------------------------------- |
| `--lu-tag-radius` | `var(--ui-radius, 4px)` | 标签圆角半径                     |
| `--lu-tag-height` | `26px`                  | 标签高度（`sm` 尺寸默认 `22px`） |
