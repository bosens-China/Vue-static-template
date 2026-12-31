---
name: LuProgress
slug: lu-progress
title: 进度条
category: 反馈
order: 34
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuProgress.vue'
usageCode: '<LuProgress label="静态 HTML 展开" :value="100" variant="success" />'
summary: '基于原生 HTML <progress> 元素深度美化，支持语义色、标题及等宽对齐百分比数值。'
---

基于原生 `<progress>` 元素构建的零 JS 进度指示器，适用于构建进度、发布完成度、容量配额与表单完整度展示，百分比数值默认采用 `tabular-nums` 等宽对齐。

## 代码演示

:::demo semantic
title: 语义状态与数值展示
description: 支持 primary / success / warning / danger 四种语义色与自动百分比换算。
:::

:::demo custom-max
title: 自定义上限与精简条
description: 可自定义 max 基准值并按需隐藏文字与百分比标签。
:::

## Props

| 名称        | 类型                                              | 默认值      | 说明                   |
| :---------- | :------------------------------------------------ | :---------- | :--------------------- |
| `value`     | `number`                                          | `0`         | 当前进度数值           |
| `max`       | `number`                                          | `100`       | 进度上限基准值         |
| `label`     | `string`                                          | `''`        | 进度条左上角说明文字   |
| `variant`   | `'primary' \| 'success' \| 'warning' \| 'danger'` | `'primary'` | 语义填充颜色           |
| `showValue` | `boolean`                                         | `true`      | 是否显示右侧百分比数值 |

## CSS Tokens

| Token                  | 默认值  | 说明                 |
| :--------------------- | :------ | :------------------- |
| `--lu-progress-height` | `8px`   | 进度条轨道高度       |
| `--lu-progress-radius` | `999px` | 进度条轨道与填充圆角 |
