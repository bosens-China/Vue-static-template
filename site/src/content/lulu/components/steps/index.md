---
name: LuSteps
slug: lu-steps
title: 步骤条
category: 内容与文档
order: 33
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuSteps.vue'
usageCode: '<LuSteps :items="[{ title: ''安装依赖'' }, { title: ''配置插件'' }, { title: ''构建发布'' }]" :current="1" />'
summary: '零 JS 语义化 <ol> 步骤流程条，支持纵向与横向布局（移动端自动切换纵向）、01/02 编号圆点、自定义图标与状态角标。'
---

用于展示安装引导、任务流转或文章阅读步骤。基于语义化 `<ol>` 与纯 CSS 连接线实现，**0 B JS**，横向模式在 `<= 720px` 屏幕自动降级为纵向排列。

## 代码演示

:::demo steps-basic
title: 纵向步骤与状态徽章
description: 通过 current 自动推导完成、进行中、待处理状态，也可在单项中显式指定 status 为 error 或自定义图标。
:::

:::demo steps-horizontal
title: 横向流程与移动端自适应
description: 桌面端横向等分布局，窄屏下自动切换为纵向阅读流；设置 :numbered="false" 可切换为极简圆点样式。
:::

:::demo steps-plain
title: 极简排版变体与纯文字状态标签
description: 左侧使用 variant="plain" 去除圆点外光晕、底色填充与角标胶囊；右侧保留默认圆点，仅通过 badge-appearance="plain" 将状态标签改为纯文字。
:::

## Props

| 名称              | 类型                         | 默认值       | 说明                                                                                   |
| :---------------- | :--------------------------- | :----------- | :------------------------------------------------------------------------------------- |
| `items`           | `readonly LuStepItem[]`      | `[]`         | 步骤列表，每项含 `title` 及可选 `description`、`badge`、`status`、`icon`               |
| `direction`       | `'vertical' \| 'horizontal'` | `'vertical'` | 布局方向（横向在 `<= 720px` 自动转为纵向）                                             |
| `variant`         | `'default' \| 'plain'`       | `'default'`  | 整体视觉风格；`plain` 去除圆点外光晕与底色填充，并默认启用纯文字状态标签               |
| `badgeAppearance` | `'subtle' \| 'plain'`        | `undefined`  | 状态标签形态；未传时跟随 `variant`（`plain` 时默认纯文字，其余为柔色胶囊），可单独覆写 |
| `current`         | `number`                     | `undefined`  | 当前高亮步骤下标（从 `0` 开始，未传 `status` 时自动推导）                              |
| `numbered`        | `boolean`                    | `true`       | 是否显示 `01`、`02` 编号圆点                                                           |
| `ariaLabel`       | `string`                     | `'步骤流程'` | `<ol>` 元素的无障碍标签                                                                |

## CSS Tokens

| 名称                  | 默认值 | 说明                  |
| :-------------------- | :----- | :-------------------- |
| `--lu-steps-dot-size` | `32px` | 步骤编号/图标圆点尺寸 |
| `--lu-steps-gap`      | `22px` | 纵向模式步骤间距      |
