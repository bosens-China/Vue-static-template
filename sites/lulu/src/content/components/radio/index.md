---
name: LuRadio
slug: lu-radio
title: 单选框
category: 表单
order: 13
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuRadio.vue'
usageCode: '<LuRadio name="hash" value="external" label="仅外部资源哈希" :checked="true" />'
summary: '纯 CSS 缩放圆点动画的 LuLu Edge 单选框，原生支持同 name 互斥与方向键切换。'
---

适用于 2～5 个互斥选项的平铺选择（超过 5 项建议改用 `LuSelect`），支持单项与 `options` 组模式，依赖原生 `<input type="radio">` 零 JS 实现键盘方向键切换。

## 代码演示

:::demo group
title: 互斥单选组、禁用项与三档尺寸
description: 相同 name 属性自动构成原生单选组，支持 sm / md / lg 尺寸，零 JS 即具备完整键盘导航。
:::

## Props

| 名称           | 类型                         | 默认值         | 说明                                                   |
| :------------- | :--------------------------- | :------------- | :----------------------------------------------------- |
| `id`           | `string`                     | `''`           | 自定义原生 `id`（留空自动生成唯一 ID）                 |
| `label`        | `string`                     | `''`           | 单项模式下的选项文案                                   |
| `name`         | `string`                     | `''`           | 原生单选分组名（`options` 组模式未传时自动生成唯一名） |
| `value`        | `string`                     | `''`           | 单项模式下的提交值                                     |
| `size`         | `'sm' \| 'md' \| 'lg'`       | `'md'`         | 单选圆点与文案尺寸                                     |
| `checked`      | `boolean`                    | `false`        | 单项初始选中状态                                       |
| `options`      | `readonly LuRadioOption[]`   | `undefined`    | 传入选项数组时渲染单选组                               |
| `defaultValue` | `string`                     | `''`           | `options` 组模式下的默认选中值                         |
| `direction`    | `'horizontal' \| 'vertical'` | `'horizontal'` | `options` 组模式下的排列方向                           |
| `disabled`     | `boolean`                    | `false`        | 禁用状态                                               |
| `required`     | `boolean`                    | `false`        | 必选约束                                               |

## Slots

| 插槽名     | 说明                     |
| :--------- | :----------------------- |
| `#default` | 单项模式下自定义标签内容 |

## CSS Tokens

| Token             | 默认值 | 说明                                      |
| :---------------- | :----- | :---------------------------------------- |
| `--lu-radio-size` | `18px` | 单选圆环宽高（`sm` `15px` / `lg` `21px`） |
