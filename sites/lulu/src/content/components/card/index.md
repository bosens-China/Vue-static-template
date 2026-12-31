---
name: LuCard
slug: lu-card
title: 卡片容器
category: 布局
order: 12
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuCard.vue'
usageCode: '<LuCard title="按需打包报告" subtitle="仅编译页面引入的组件">内容区</LuCard>'
summary: '单层级细描边内容容器，提供封面图、图标与徽标、整卡链接跳转、标题区、右上角操作位、四档内边距及底部扩展区。'
---

用于承载信息分组、表单区块、博客封面卡与官网特性入口卡片，提供细描边边框、封面图自动折叠、整卡链接跳转与可悬停反馈（0 B JS）。

## 代码演示

:::demo card-basic
title: 标准卡片与右上角扩展位
description: 支持通过 title / subtitle 快速配置头部，并通过 #extra 和 #footer 放置补充信息或操作。
:::

:::demo hoverable-borderless
title: 可悬停与无边框变体
description: 用于导航索引卡片（hoverable）或浅灰背景信息块（bordered=false）。
:::

:::demo card-cover-link
title: 封面图、图标徽标与整卡链接
description: 通过 #cover 渲染紧贴顶部的封面图，配合 icon、badge 与 href 构建博客封面卡和特性入口卡。
:::

## Props

| 名称        | 类型                                         | 默认值      | 说明                                                              |
| :---------- | :------------------------------------------- | :---------- | :---------------------------------------------------------------- |
| `title`     | `string`                                     | `''`        | 卡片主标题                                                        |
| `subtitle`  | `string`                                     | `''`        | 卡片副标题说明                                                    |
| `padding`   | `'none' \| 'sm' \| 'md' \| 'lg'`             | `'md'`      | 主体区域内边距规格                                                |
| `bordered`  | `boolean`                                    | `true`      | 是否显示 `1px` 细边框                                             |
| `hoverable` | `boolean`                                    | `false`     | 是否启用悬停主色描边与柔和阴影                                    |
| `href`      | `string`                                     | `''`        | 传入后整张卡片渲染为 `<a>` 可点击链接                             |
| `target`    | `'_self' \| '_blank' \| '_parent' \| '_top'` | `undefined` | 链接打开方式（仅 `href` 存在时生效）                              |
| `rel`       | `string`                                     | `''`        | 链接 `rel` 属性（`target="_blank"` 时默认 `noopener noreferrer`） |
| `icon`      | `LuIconName`                                 | `undefined` | 标题左侧内置 `LuIcon` 图标名                                      |
| `badge`     | `string`                                     | `''`        | 右上角轻量徽标文本（可被 `#extra` 覆盖）                          |

## Slots

| 插槽名     | 说明                                                                 |
| :--------- | :------------------------------------------------------------------- |
| `#cover`   | 卡片顶部全宽封面图区域（未传入时构建期基于 `$slots.cover` 自动剪枝） |
| `#header`  | 自定义卡片头部内容                                                   |
| `#extra`   | 头部右上角扩展操作位                                                 |
| `#default` | 卡片主体内容                                                         |
| `#footer`  | 卡片底部操作或说明区                                                 |

## CSS Tokens

| Token               | 默认值                              | 说明                                                   |
| :------------------ | :---------------------------------- | :----------------------------------------------------- |
| `--lu-card-radius`  | `calc(var(--ui-radius, 4px) + 2px)` | 卡片外框圆角                                           |
| `--lu-card-padding` | `20px`                              | 卡片主体内边距（`sm`: `14px 16px`，`lg`: `26px 28px`） |
