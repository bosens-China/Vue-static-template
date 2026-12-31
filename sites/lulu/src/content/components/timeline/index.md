---
name: LuTimeline
slug: lu-timeline
title: 时间线
category: 内容与文档
order: 32
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuTimeline.vue'
usageCode: '<LuTimeline :items="[{ time: ''2026-12'', title: ''发布 v1.0'', variant: ''primary'' }]" />'
summary: '零 JS 语义化 <ol> 时间轴组件，适合版本更新日志、博客年份归档与产品演进历程，支持语义圆点色与紧凑模式。'
---

采用标准 `<ol>` + `<time>` 语义化结构与纯 CSS 导轨绘制，严格 **0 B JS**，支持节点跳转链接、状态徽章与 `compact` 紧凑归档布局。

## 代码演示

:::demo timeline-basic
title: 版本更新日志与语义节点
description: 通过 variant 区分主里程碑、新增特性、提醒与破坏性变更，支持可点击标题链接。
:::

:::demo timeline-compact
title: 紧凑归档模式
description: 开启 compact 适合博客文章年份归档与精简事件流。
:::

:::demo timeline-plain
title: 极简出版排印风
description: 设置 appearance="plain" 去除圆点外光晕与角标胶囊底色，适合专栏期刊、读书笔记与文档更新记录；也可通过 badge-appearance="plain" 仅简化角标。
:::

## Props

| 名称              | 类型                        | 默认值      | 说明                                                                                  |
| :---------------- | :-------------------------- | :---------- | :------------------------------------------------------------------------------------ |
| `items`           | `readonly LuTimelineItem[]` | `[]`        | 节点列表（`time`、`title`、`description`、`badge`、`variant`、`href`）                |
| `compact`         | `boolean`                   | `false`     | 紧凑间距与小号圆点模式                                                                |
| `appearance`      | `'default' \| 'plain'`      | `'default'` | 整体视觉风格；`plain` 去除圆点外光晕，并默认启用纯文字角标                            |
| `badgeAppearance` | `'subtle' \| 'plain'`       | `undefined` | 角标形态；未传时跟随 `appearance`（`plain` 时默认纯文字，其余为柔色胶囊），可单独覆写 |
| `ariaLabel`       | `string`                    | `'时间线'`  | `<ol>` 元素的无障碍标签                                                               |

## CSS Tokens

| 名称                | 默认值 | 说明                     |
| :------------------ | :----- | :----------------------- |
| `--lu-timeline-gap` | `22px` | 常规模式相邻节点垂直间距 |
