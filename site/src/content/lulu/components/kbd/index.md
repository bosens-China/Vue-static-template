---
name: LuKbd
slug: lu-kbd
title: 快捷键徽标
category: 基础
order: 4
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuKbd.vue'
usageCode: '<LuKbd>⌘</LuKbd><LuKbd>K</LuKbd>'
summary: '语义化原生 <kbd> 快捷键标识组件，提供柔和键帽立体底边与 sm / md 尺寸，用于命令面板与快捷键提示。'
---

基于原生 `<kbd>` 标签封装的键盘快捷键徽标，适用于命令搜索触发器、工具栏提示与文档操作说明（0 B JS）。

## 代码演示

:::demo shortcuts
title: 常用组合键与两种尺寸
description: 支持 sm（适配工具栏与搜索框）与 md（适配文档正文按键说明）。
:::

## Props

| 名称   | 类型           | 默认值 | 说明             |
| :----- | :------------- | :----- | :--------------- |
| `size` | `'sm' \| 'md'` | `'md'` | 键帽尺寸与内边距 |

## Slots

| 插槽名     | 说明         |
| :--------- | :----------- |
| `#default` | 按键名称文本 |
