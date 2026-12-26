---
name: LuEmpty
slug: lu-empty
title: 空状态
category: 反馈
order: 26
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuEmpty.vue'
usageCode: '<LuEmpty icon="search" title="未找到匹配组件" description="尝试更换关键词或清除筛选条件" />'
summary: '标准空数据与无搜索结果占位组件，内置 LuIcon 图标容器、标题说明与底部操作插槽。'
---

用于搜索无结果、列表为空及模块初始化时的统一占位反馈，支持紧凑模式与底部恢复操作（0 B JS）。

## 代码演示

:::demo empty-states
title: 基础空态与带操作按钮引导
description: 支持 compact 紧凑模式（用于弹窗/侧栏）与 #action 恢复按钮插槽。
:::

## Props

| 名称          | 类型         | 默认值       | 说明                                 |
| :------------ | :----------- | :----------- | :----------------------------------- |
| `title`       | `string`     | `'暂无数据'` | 空状态主标题                         |
| `description` | `string`     | `''`         | 补充引导说明                         |
| `icon`        | `LuIconName` | `'search'`   | 中心图标容器中展示的 `LuIcon` 图标名 |
| `compact`     | `boolean`    | `false`      | 紧凑内边距模式（适配抽屉或小容器）   |

## Slots

| 插槽名    | 说明                     |
| :-------- | :----------------------- |
| `#action` | 底部恢复或引导操作按钮区 |
