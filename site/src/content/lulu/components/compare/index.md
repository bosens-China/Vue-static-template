---
name: LuCompare
slug: lu-compare
title: 正反对比卡
category: 内容与文档
order: 34
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuCompare.vue'
usageCode: '<LuCompare :left="{ title: ''推荐做法'', tone: ''positive'', items: [''静态资源按需编译''] }" :right="{ title: ''避免做法'', tone: ''negative'', items: [''全量引入运行时''] }" />'
summary: '零 JS 桌面双栏 / 手机单栏正反对比卡片，内置符合 WCAG AA 的亮暗双主题语义绿色与红色配色，并支持 #left / #right 插槽自定义内容。'
---

适合在技术文档、教程与产品对比页中并排展示「推荐 vs 避免」「适合 vs 不适合」等对照结论，纯 CSS 实现（**0 B JS**）。

## 代码演示

:::demo compare-basic
title: 语义正反对比列表
description: 通过 left / right 对象的 tone 属性切换 positive / negative / neutral 视觉语义。
:::

:::demo compare-slots
title: 自定义插槽内容
description: 使用 #left 与 #right 插槽可在对比栏内放入任意代码说明、徽章或富文本段落。
:::

## Props

| 名称    | 类型              | 默认值 | 说明                                                                       |
| :------ | :---------------- | :----- | :------------------------------------------------------------------------- |
| `left`  | `LuCompareColumn` | —      | 左栏配置（`title`、`badge`、`tone`、`items`），默认 `tone` 为 `'positive'` |
| `right` | `LuCompareColumn` | —      | 右栏配置（`title`、`badge`、`tone`、`items`），默认 `tone` 为 `'negative'` |

## Slots

| 名称    | 说明                                          |
| :------ | :-------------------------------------------- |
| `left`  | 自定义左栏正文内容（覆盖 `left.items` 列表）  |
| `right` | 自定义右栏正文内容（覆盖 `right.items` 列表） |

## CSS Tokens

| 名称                  | 默认值                              | 说明           |
| :-------------------- | :---------------------------------- | :------------- |
| `--lu-compare-gap`    | `16px`                              | 双栏之间的间距 |
| `--lu-compare-radius` | `calc(var(--ui-radius, 4px) + 6px)` | 对比卡片圆角   |
