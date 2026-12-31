---
name: LuMarquee
slug: lu-marquee
title: 无缝跑马灯
category: 数据与营销
order: 39
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuMarquee.vue'
usageCode: '<LuMarquee :items="[{ label: ''Vite 8'', icon: ''zap'' }, { label: ''0 B JS'', icon: ''package'' }]" :speed="24" />'
summary: '零 JS 纯 CSS @keyframes 无限无缝滚动条（Logo 墙 / 评价带），支持双份轨道无障碍标记、悬停暂停、边缘淡出遮罩与 prefers-reduced-motion 降级。'
---

适合用于官网合作伙伴 Logo 墙、能力徽章带与用户评价横向展示。内部通过双份轨道配合纯 CSS `@keyframes` 实现无缝循环（第二份自动标记 `aria-hidden="true"`），严格 **0 B JS**。

## 代码演示

:::demo marquee-basic
title: 能力徽章与反向滚动带
description: 支持左右滚动方向、自定义周期秒数、边缘淡出遮罩与悬停自动暂停。
:::

:::demo marquee-custom
title: 自定义插槽内容
description: 不传 items 时可通过默认插槽放入任意自定义卡片或用户评价。
:::

## Props

| 名称           | 类型                       | 默认值             | 说明                                                       |
| :------------- | :------------------------- | :----------------- | :--------------------------------------------------------- |
| `items`        | `readonly LuMarqueeItem[]` | `[]`               | 展示项数组（`label`、`subtitle`、`badge`、`icon`、`href`） |
| `speed`        | `number`                   | `28`               | 单轮滚动时长（秒）                                         |
| `direction`    | `'left' \| 'right'`        | `'left'`           | 滚动方向                                                   |
| `pauseOnHover` | `boolean`                  | `true`             | 鼠标悬停或焦点进入时暂停滚动                               |
| `fadeEdges`    | `boolean`                  | `true`             | 是否开启左右边缘渐变淡出遮罩                               |
| `gap`          | `number`                   | `16`               | 相邻卡片间距（px）                                         |
| `ariaLabel`    | `string`                   | `'无缝滚动展示带'` | 外层区域的无障碍标签                                       |

## Slots

| 名称      | 说明                                                 |
| :-------- | :--------------------------------------------------- |
| `default` | 自定义滚动项内容（内部自动复制第二份以实现无缝循环） |

## CSS Tokens

| 名称                  | 默认值                              | 说明         |
| :-------------------- | :---------------------------------- | :----------- |
| `--lu-marquee-radius` | `calc(var(--ui-radius, 4px) + 6px)` | 内置卡片圆角 |
