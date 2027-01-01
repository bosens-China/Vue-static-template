---
name: LuLoading
slug: lu-loading
title: 加载态
category: 反馈
order: 33
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuLoading.vue'
usageCode: '<LuLoading :overlay="true" label="正在编译静态产物..."><p>内容区</p></LuLoading>'
summary: '纯 CSS 旋转弧线与可选局部容器遮罩，提供三档尺寸及无障碍 role="status" 播报。'
---

基于纯 CSS 旋转弧线与 `role="status"` 实现的加载指示器。行内异步状态使用默认内联模式，局部区域刷新可开启 `overlay` 遮罩模式，表格数据加载也可直接使用 `LuTable` 的 `loading` 属性（0 B JS）。

## 代码演示

:::demo inline
title: 内联加载与尺寸档位
description: 支持 sm / md / lg 三档旋转环直径，可选品牌主色或中性灰色。
:::

:::demo overlay
title: 局部容器遮罩层
description: 开启 overlay 后对默认插槽区域施加半透明磨砂遮罩，无需手动定位。
:::

## Props

| 名称      | 类型                   | 默认值        | 说明                              |
| :-------- | :--------------------- | :------------ | :-------------------------------- |
| `size`    | `'sm' \| 'md' \| 'lg'` | `'md'`        | 旋转环直径尺寸                    |
| `label`   | `string`               | `'加载中...'` | 辅助提示文字                      |
| `loading` | `boolean`              | `true`        | 控制加载指示器与遮罩是否显示      |
| `overlay` | `boolean`              | `false`       | 是否对插槽内容施加局部半透明遮罩  |
| `primary` | `boolean`              | `true`        | 是否使用品牌主色 `--ui-blue` 着色 |

## Slots

| 插槽名     | 说明                               |
| :--------- | :--------------------------------- |
| `#default` | `overlay` 为 `true` 时的被覆盖内容 |
