---
name: LuBackTop
slug: lu-back-top
title: 返回顶部
category: 导航
order: 22
tier: 轻交互 · 极轻 JS
importPath: '@vue-static-template/lulu/LuBackTop.vue'
usageCode: '<LuBackTop :visibility-height="320" />'
summary: '极轻 JS 悬浮返回顶部按钮，滚动超过阈值后平滑渐显，点击回顶自动遵循 prefers-reduced-motion，支持可选文字标签与无障碍焦点管理。'
---

适用于长篇文档、博客文章与产品落地页。监听滚动位置在超过阈值后渐显，隐藏时自动移出 Tab 焦点流（`tabindex="-1"` / `aria-hidden="true"`）。

## 代码演示

:::demo back-top-basic
title: 悬浮回顶按钮与文字样式
description: 向下滚动超过 240px 后，页面右下角会渐显返回顶部按钮；设置 show-text 可同时展示文字标签。
:::

## Props

| 名称               | 类型               | 默认值       | 说明                               |
| :----------------- | :----------------- | :----------- | :--------------------------------- |
| `visibilityHeight` | `number`           | `320`        | 滚动距离超过该阈值（px）后显示按钮 |
| `right`            | `number \| string` | `24`         | 距离视口右侧的距离                 |
| `bottom`           | `number \| string` | `24`         | 距离视口底部的距离                 |
| `label`            | `string`           | `'返回顶部'` | 无障碍 `aria-label` 与可选展示文案 |
| `showText`         | `boolean`          | `false`      | 是否同时显示文字标签               |

## CSS Tokens

| 名称                    | 默认值                              | 说明         |
| :---------------------- | :---------------------------------- | :----------- |
| `--lu-back-top-size`    | `40px`                              | 按钮宽高尺寸 |
| `--lu-back-top-radius`  | `999px`                             | 按钮圆角     |
| `--lu-back-top-z-index` | `calc(var(--ui-z-index, 100) + 10)` | 悬浮层级     |
