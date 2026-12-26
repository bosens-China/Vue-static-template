---
name: LuAvatar
slug: lu-avatar
title: 头像
category: 基础
order: 5
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuAvatar.vue'
usageCode: '<LuAvatar name="林清岚" variant="primary" status="online" />'
summary: '零运行时用户头像组件，支持图片、中英文智能首字母缩写、内置图标兜底、圆形/方形与在线状态指示点。'
---

用于个人资料、评论列表与协作成员展示。未传入图片 `src` 时，自动根据 `name` 提取中文后两字或英文词首缩写，也可使用内置静态图标兜底（0 B JS）。

## 代码演示

:::demo avatar-basic
title: 尺寸阶梯、首字母兜底、图标与头像组
description: 支持 xs / sm / md / lg / xl 五档尺寸及自定义像素值，内置 online / busy / away / offline 状态点。
:::

## Props

| 名称      | 类型                                                           | 默认值      | 说明                                 |
| :-------- | :------------------------------------------------------------- | :---------- | :----------------------------------- |
| `src`     | `string`                                                       | `''`        | 头像图片地址                         |
| `alt`     | `string`                                                       | `''`        | 图片替代文本（默认回退为 `name`）    |
| `name`    | `string`                                                       | `''`        | 用户名，未传图片时自动生成首字母缩写 |
| `icon`    | `LuIconName`                                                   | `undefined` | 图标模式头像（内联 SVG）             |
| `size`    | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| number`               | `'md'`      | 头像尺寸预设或像素数值               |
| `shape`   | `'circle' \| 'square'`                                         | `'circle'`  | 圆形或圆角方形外观                   |
| `variant` | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | 文本 / 图标头像的语义背景色调        |
| `status`  | `'online' \| 'busy' \| 'away' \| 'offline'`                    | `undefined` | 右下角状态指示点                     |

## Slots

| 插槽名     | 说明                                      |
| :--------- | :---------------------------------------- |
| `#default` | 自定义头像内部文本（如 `+5`）或自定义图形 |

## CSS Tokens

| Token                | 默认值                                                   | 说明         |
| :------------------- | :------------------------------------------------------- | :----------- |
| `--lu-avatar-radius` | `50%`（`square` 为 `calc(var(--ui-radius, 4px) + 2px)`） | 头像圆角半径 |
