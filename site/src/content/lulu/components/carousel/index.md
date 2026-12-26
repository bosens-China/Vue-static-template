---
name: LuCarousel
slug: lu-carousel
title: 轮播滑块
category: 数据与营销
order: 38
tier: 轻交互 · 原生 Scroll Snap
importPath: '@vue-static-template/lulu/LuCarousel.vue'
usageCode: '<LuCarousel :slides="[{ title: ''卡片一'', description: ''原生 scroll-snap 流畅吸附'' }]" />'
summary: '基于原生 CSS scroll-snap-type: x mandatory 的轻量轮播与横向滑块，支持左右箭头、圆点同步、键盘方向键、多列视图与悬停暂停 autoplay。'
---

底层完全依赖原生 CSS Scroll Snap 与触摸惯性，搭配极轻原生 JS 同步圆点指示器、箭头按钮与键盘导航，并遵循 `prefers-reduced-motion`。

## 代码演示

:::demo carousel-basic
title: 单栏轮播与循环切换
description: 支持触控/滚轮横向吸附、左右箭头、指示圆点与键盘方向键（← / → / Home / End）。
:::

:::demo carousel-multi
title: 多栏卡片滑块与自定义插槽
description: 通过 items-per-view="2"（移动端自动回落 1 列）结合默认插槽构建特性或案例横滑带。
:::

## Props

| 名称           | 类型                         | 默认值       | 说明                                                                            |
| :------------- | :--------------------------- | :----------- | :------------------------------------------------------------------------------ |
| `slides`       | `readonly LuCarouselSlide[]` | `[]`         | 内置卡片数据（`title`、`description`、`badge`、`image`、`alt`、`href`、`meta`） |
| `itemsPerView` | `1 \| 2 \| 3`                | `1`          | 桌面端可视列数（`<= 720px` 自动降为 `1`）                                       |
| `arrows`       | `boolean`                    | `true`       | 是否显示左右切换箭头                                                            |
| `dots`         | `boolean`                    | `true`       | 是否显示底部圆点指示器                                                          |
| `gap`          | `number`                     | `16`         | 相邻卡片间距（px）                                                              |
| `loop`         | `boolean`                    | `false`      | 首尾是否循环切换                                                                |
| `autoplay`     | `number`                     | `0`          | 自动切换间隔（ms，`0` 表示关闭；悬停/聚焦自动暂停）                             |
| `ariaLabel`    | `string`                     | `'内容轮播'` | 外层区域的无障碍标签                                                            |

## Slots

| 名称      | 说明                                             |
| :-------- | :----------------------------------------------- |
| `default` | 自定义轮播卡片内容（每个直属子元素自动吸附对齐） |

## CSS Tokens

| 名称                   | 默认值                              | 说明             |
| :--------------------- | :---------------------------------- | :--------------- |
| `--lu-carousel-radius` | `calc(var(--ui-radius, 4px) + 6px)` | 内置轮播卡片圆角 |
