---
name: LuDivider
slug: lu-divider
title: 分割线
category: 布局
order: 13
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuDivider.vue'
usageCode: '<LuDivider label="基本配置" />'
summary: '纯 CSS 语义分割线，支持水平/垂直方向、实线/虚线/点线样式以及左中右对齐文本标签（0 B JS）。'
---

用于分隔章节内容或行内操作项，支持水平 / 垂直方向、多种线条样式与嵌入式标签文本（0 B JS）。

## 代码演示

:::demo divider-basic
title: 水平分割、文字对齐与垂直行内分隔
description: 支持实线、虚线与点线样式；设置 orientation="vertical" 可用于文本或操作项之间的行内分隔。
:::

## Props

| 名称          | 类型                              | 默认值         | 说明                                           |
| :------------ | :-------------------------------- | :------------- | :--------------------------------------------- |
| `orientation` | `'horizontal' \| 'vertical'`      | `'horizontal'` | 分割线方向                                     |
| `variant`     | `'solid' \| 'dashed' \| 'dotted'` | `'solid'`      | 线条样式                                       |
| `align`       | `'left' \| 'center' \| 'right'`   | `'center'`     | 水平分割线文字对齐位置                         |
| `label`       | `string`                          | `''`           | 分割线内置文案（也可通过 `#default` 插槽传入） |
| `spacing`     | `'sm' \| 'md' \| 'lg'`            | `'md'`         | 上下或左右间距档位                             |

## Slots

| 插槽名     | 说明                     |
| :--------- | :----------------------- |
| `#default` | 自定义分割线中间标签内容 |
