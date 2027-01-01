---
name: LuCheckbox
slug: lu-checkbox
title: 复选框
category: 表单
order: 12
tier: 默认 0 B JS（半选态按需）
importPath: '@vue-static-template/lulu/LuCheckbox.vue'
usageCode: '<LuCheckbox name="agree" label="我已阅读并同意发布规范" required />'
summary: '纯 CSS 定制的 LuLu Edge 复选框，支持半选态（indeterminate）、禁用态及 LuForm 复选组最少勾选校验。'
---

支持单项勾选与 `options` 数组复选组两种模式，常规与复选组场景零运行时 JS；传入 `indeterminate` 时按需编译轻脚本用于用户点击后清除半选态（`aria-checked="mixed"`）。单项可配置 `required`；复选组包裹在带 `data-lu-min-checked` 属性的容器内即可由 `LuForm` 自动校验最少勾选数。

## 代码演示

:::demo checkbox-states
title: 常规、半选、三档尺寸与复选组
description: 原生 checkbox 零 JS 定制，支持 sm / md / lg 尺寸、键盘 Space 切换与聚焦环。
:::

## Props

| 名称            | 类型                          | 默认值         | 说明                                          |
| :-------------- | :---------------------------- | :------------- | :-------------------------------------------- |
| `id`            | `string`                      | `''`           | 自定义原生 `id`（留空自动生成唯一 ID）        |
| `label`         | `string`                      | `''`           | 单项模式下的选项文案                          |
| `name`          | `string`                      | `''`           | 原生表单字段名                                |
| `value`         | `string`                      | `'on'`         | 单项模式下的提交值                            |
| `size`          | `'sm' \| 'md' \| 'lg'`        | `'md'`         | 复选框图标与文案尺寸                          |
| `checked`       | `boolean`                     | `false`        | 单项初始勾选态                                |
| `indeterminate` | `boolean`                     | `false`        | 半选视觉态（同步设置 `aria-checked="mixed"`） |
| `options`       | `readonly LuCheckboxOption[]` | `undefined`    | 传入选项数组时渲染复选组                      |
| `defaultValues` | `readonly string[]`           | `[]`           | `options` 组模式下的默认勾选值列表            |
| `direction`     | `'horizontal' \| 'vertical'`  | `'horizontal'` | `options` 组模式下的排列方向                  |
| `disabled`      | `boolean`                     | `false`        | 禁用状态                                      |
| `required`      | `boolean`                     | `false`        | 必选约束                                      |

## Slots

| 插槽名     | 说明                                     |
| :--------- | :--------------------------------------- |
| `#default` | 单项模式下自定义富文本标签（可包含链接） |

## CSS Tokens

| Token                  | 默认值                  | 说明                                    |
| :--------------------- | :---------------------- | :-------------------------------------- |
| `--lu-checkbox-size`   | `18px`                  | 勾选框宽高（`sm` `15px` / `lg` `21px`） |
| `--lu-checkbox-radius` | `var(--ui-radius, 6px)` | 勾选框圆角                              |
