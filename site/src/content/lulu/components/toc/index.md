---
name: LuToc
slug: lu-toc
title: 文章目录
category: 导航
order: 20
tier: 轻量交互 · Scroll Spy
importPath: '@vue-static-template/lulu/LuToc.vue'
usageCode: '<LuToc :items="[{ id: ''intro'', title: ''简介'' }, { id: ''usage'', title: ''用法'', level: 3 }]" />'
summary: '通用文章目录组件，桌面端滚动实时高亮与 Hash 同步并自动滚动可视区，窄屏自动降级为原生 <details> 折叠目录。'
---

适用于文档、博客与长篇文章页面。桌面端监听滚动并同步当前章节高亮与地址栏 Hash，长目录自动滚入可视区；窄屏下（`<= 1024px`）降级为原生 `<details>` 折叠面板，点击条目后自动收起。

## 代码演示

:::demo toc-basic
title: 层级目录与 Scroll Spy 高亮
description: 支持 2/3 级标题缩进展示，桌面端吸顶展示，移动端自动折叠为原生 details 面板。
:::

## Props

| 名称                  | 类型                        | 默认值       | 说明                                                                                                    |
| :-------------------- | :-------------------------- | :----------- | :------------------------------------------------------------------------------------------------------ |
| `items`               | `readonly LuTocInputItem[]` | `[]`         | 目录条目数组，同时支持 `{ id, title, level?: 2 \| 3 }` 与 `usePage().headings` 的 `{ id, text, depth }` |
| `title`               | `string`                    | `'本页目录'` | 目录标题及无障碍 `aria-label`                                                                           |
| `minDepth`            | `number`                    | `2`          | 纳入目录的最小标题层级（默认跳过 `h1`）                                                                 |
| `maxDepth`            | `number`                    | `3`          | 纳入目录的最大标题层级                                                                                  |
| `activeOffset`        | `number`                    | `100`        | 触发章节激活的视口顶部偏移阈值（px）                                                                    |
| `sticky`              | `boolean`                   | `true`       | 是否在桌面端启用 `position: sticky` 吸顶                                                                |
| `collapsibleOnMobile` | `boolean`                   | `true`       | 是否在 `<= 1024px` 下切换为原生 `<details>` 折叠态                                                      |
| `syncHash`            | `boolean`                   | `true`       | 滚动切换章节时是否通过 `replaceState` 同步地址栏 Hash                                                   |

## CSS Tokens

| Token                 | 默认值                                                 | 说明                 |
| :-------------------- | :----------------------------------------------------- | :------------------- |
| `--lu-toc-width`      | `200px`                                                | 桌面端目录宽度       |
| `--lu-toc-top`        | `calc(var(--site-header-height, 60px) + 28px)`         | 吸顶顶部偏移距离     |
| `--lu-toc-max-height` | `calc(100vh - var(--site-header-height, 60px) - 56px)` | 目录内部最大滚动高度 |
| `--lu-toc-radius`     | `calc(var(--ui-radius, 4px) + 2px)`                    | 移动端折叠面板圆角   |
