---
name: LuTips
slug: lu-tips
title: 文字提示
category: 反馈
order: 24
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuTips.vue'
usageCode: '<LuTips content="悬停或键盘 Tab 聚焦即可显示" placement="top"><LuButton size="sm">悬停查看</LuButton></LuTips>'
summary: '纯 CSS 实现的悬停与键盘聚焦冒泡提示，零 JS 运行时，支持上下左右四方位弹出。'
---

适用于图标按钮解释、缩写全称说明与简短指标注释，纯 CSS 实现零运行时开销。若浮层内需要放置链接、表单或操作按钮，请改用 `LuPopover` 或 `LuDialog`。

## 代码演示

:::demo tips-placements
title: 四方位纯 CSS 提示
description: 无需任何 JavaScript 监听，鼠标悬停或键盘焦点进入时自动弹出。
:::

## Props

| 名称        | 类型                                     | 默认值  | 说明                                                                                                                                   |
| :---------- | :--------------------------------------- | :------ | :------------------------------------------------------------------------------------------------------------------------------------- |
| `content`   | `string`                                 | `—`     | 提示气泡文本（必填）                                                                                                                   |
| `placement` | `'top' \| 'bottom' \| 'left' \| 'right'` | `'top'` | 气泡相对触发元素的弹出方向                                                                                                             |
| `focusable` | `boolean`                                | `false` | 是否为外层容器添加 `tabindex="0"`；包裹 `<LuButton>` / `<a>` 等可聚焦元素时保持 `false` 避免双 Tab 停顿，包裹纯文本或图标时设为 `true` |

## Slots

| 插槽名     | 说明                   |
| :--------- | :--------------------- |
| `#default` | 触发文字提示的目标元素 |
