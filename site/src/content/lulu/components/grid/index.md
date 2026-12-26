---
name: LuGrid
slug: lu-grid
title: 响应式网格
category: 布局
order: 10
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuGrid.vue'
usageCode: '<LuGrid :cols="3" gap="md"><div>列 1</div><div>列 2</div><div>列 3</div></LuGrid>'
summary: '零 JS 响应式 CSS Grid 网格容器，支持多断点列数与 auto-fit 最小列宽自适应，窄屏自动降级不横向溢出。'
---

通过 CSS 变量与标准响应式媒体查询（`<= 1024px` / `<= 640px`，与 Tailwind / UnoCSS 断点对齐）驱动多列布局，全程 0 B JS，且列轨道均启用 `minmax(0, 1fr)` 防止超长内容撑爆视口。

## 代码演示

:::demo grid-responsive
title: 响应式断点列数控制
description: 通过 cols / smCols / mdCols / lgCols 精确指定不同屏幕宽度下的列数，桌面端三列在平板与手机端自动降级。
:::

:::demo grid-autofit
title: 自适应最小列宽（auto-fit）
description: 传入 minWidth（如 '220px'）自动按容器可用宽度排布列数，内部使用 min(100%, minWidth) 确保极端窄屏零溢出。
:::

## Props

| 名称       | 类型                                             | 默认值      | 说明                                           |
| :--------- | :----------------------------------------------- | :---------- | :--------------------------------------------- |
| `cols`     | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `3`         | 基础列数                                       |
| `smCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | 移动端（`<= 640px`）列数，默认 `1`             |
| `mdCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | 平板端（`<= 1024px`）列数，默认不超过 `2`      |
| `lgCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | 桌面端（`> 1024px`）列数，默认继承 `cols`      |
| `minWidth` | `string`                                         | `''`        | 开启 `auto-fit` 模式的最小列宽（如 `'260px'`） |
| `gap`      | `'none' \| 'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'`      | 网格行列间距规格                               |
| `align`    | `'stretch' \| 'start' \| 'center' \| 'end'`      | `'stretch'` | 交叉轴对齐方式                                 |

## Slots

| 插槽名     | 说明         |
| :--------- | :----------- |
| `#default` | 网格子项内容 |

## CSS Tokens

| Token           | 默认值                     | 说明                   |
| :-------------- | :------------------------- | :--------------------- |
| `--lu-grid-gap` | `var(--ui-space-md, 12px)` | 覆盖当前网格的统一间距 |
