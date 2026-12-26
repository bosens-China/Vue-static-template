---
name: LuStatistic
slug: lu-statistic
title: 指标统计卡
category: 数据与营销
order: 37
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuStatistic.vue'
usageCode: '<LuStatistic label="静态页面 JS 体积" value="0" suffix="B" trend="down" trend-text="-100%" variant="success" />'
summary: '零 JS 大号等宽数字指标展示卡，内置 tabular-nums 对齐、语义趋势徽章、居中/左对齐及 #prefix / #suffix / #footer 插槽。'
---

适合用于官网首屏数据墙、博客阅读统计与报表看板中的关键指标（KPI）展示，采用 `font-variant-numeric: tabular-nums` 保证数字等宽对齐，**0 B JS**。

## 代码演示

:::demo statistic-basic
title: 指标卡片与趋势徽章
description: 结合网格排列多个指标，支持 prefix、suffix、上升/下降/持平趋势徽章与底部插槽。
:::

:::demo statistic-variants
title: 语义配色、居中与无边框样式
description: 通过 variant 突出强调指标，支持 align="center" 与 :bordered="false" 适配不同视觉层次。
:::

:::demo statistic-plain
title: 极简出版排版与纯文字趋势
description: 设置 appearance="plain" 去除卡片背景、边框与趋势胶囊底色；也可保留卡片容器并单独通过 trend-appearance="plain" 将趋势改为纯文字。
:::

## Props

| 名称              | 类型                                                           | 默认值      | 说明                                                                                                         |
| :---------------- | :------------------------------------------------------------- | :---------- | :----------------------------------------------------------------------------------------------------------- |
| `label`           | `string`                                                       | `''`        | 指标标题说明                                                                                                 |
| `value`           | `string \| number`                                             | `''`        | 核心指标数值                                                                                                 |
| `prefix`          | `string`                                                       | `''`        | 数值前缀文本                                                                                                 |
| `suffix`          | `string`                                                       | `''`        | 数值单位后缀文本                                                                                             |
| `trend`           | `'up' \| 'down' \| 'neutral'`                                  | `undefined` | 趋势方向语义                                                                                                 |
| `trendText`       | `string`                                                       | `''`        | 趋势变化文案（如 `+12.4%`）                                                                                  |
| `description`     | `string`                                                       | `''`        | 趋势旁的补充描述                                                                                             |
| `variant`         | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | 数值语义强调色                                                                                               |
| `appearance`      | `'card' \| 'subtle' \| 'plain'`                                | `undefined` | 容器表面风格；未传时按 `bordered` 推导（`true` 为 `card`，`false` 为 `subtle`），显式传入时优先于 `bordered` |
| `trendAppearance` | `'subtle' \| 'plain'`                                          | `undefined` | 趋势标签形态；未传时跟随 `appearance`（`plain` 时默认纯文字，其余为柔色胶囊），可单独覆写                    |
| `bordered`        | `boolean`                                                      | `true`      | 是否显示外边框（兼容快捷开关，仅在未传 `appearance` 时生效）                                                 |
| `align`           | `'left' \| 'center'`                                           | `'left'`    | 内容对齐方式                                                                                                 |

## Slots

| 名称     | 说明                                 |
| :------- | :----------------------------------- |
| `prefix` | 自定义数值前缀（覆盖 `prefix` prop） |
| `suffix` | 自定义数值后缀（覆盖 `suffix` prop） |
| `footer` | 底部附加区域（为空时自动折叠）       |

## CSS Tokens

| 名称                   | 默认值                              | 说明         |
| :--------------------- | :---------------------------------- | :----------- |
| `--lu-stat-padding`    | `20px`                              | 卡片内边距   |
| `--lu-stat-radius`     | `calc(var(--ui-radius, 4px) + 6px)` | 卡片圆角     |
| `--lu-stat-value-size` | `32px`                              | 核心数值字号 |
