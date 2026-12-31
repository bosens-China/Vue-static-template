---
name: LuAlert
slug: lu-alert
title: 警告提示
category: 反馈
order: 23
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuAlert.vue'
usageCode: '<LuAlert variant="info" title="按需导入提示">仅引入单一组件不会引入任何无关代码。</LuAlert>'
summary: '全周细描边语义公告条，支持 info / success / warning / danger 四种状态、内置语义图标与右侧操作区。'
---

用于页面顶部公告、表单区块说明和关键提示，通过语义图标与标题文字明确传达状态信息（0 B JS）。

## 代码演示

:::demo tones
title: 四种语义级别与操作插槽
description: 自动匹配 info / check-circle / alert-triangle / alert-circle 图标，适配浅色与深色画布。
:::

## Props

| 名称          | 类型                                           | 默认值   | 说明                                   |
| :------------ | :--------------------------------------------- | :------- | :------------------------------------- |
| `variant`     | `'info' \| 'success' \| 'warning' \| 'danger'` | `'info'` | 语义级别与图标类型                     |
| `title`       | `string`                                       | `''`     | 提示标题                               |
| `description` | `string`                                       | `''`     | 简短描述文本（未传 `#default` 时显示） |
| `showIcon`    | `boolean`                                      | `true`   | 是否显示左侧语义图标                   |

## Slots

| 插槽名     | 说明                                      |
| :--------- | :---------------------------------------- |
| `#default` | 提示正文内容（优先于 `description` 显示） |
| `#actions` | 右侧附加操作区                            |

## CSS Tokens

| Token                | 默认值                              | 说明           |
| :------------------- | :---------------------------------- | :------------- |
| `--lu-alert-radius`  | `calc(var(--ui-radius, 4px) + 2px)` | 警告条圆角半径 |
| `--lu-alert-padding` | `14px 16px`                         | 警告条内边距   |
