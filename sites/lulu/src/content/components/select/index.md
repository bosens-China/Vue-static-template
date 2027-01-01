---
name: LuSelect
slug: lu-select
title: 下拉选择
category: 表单
order: 15
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuSelect.vue'
usageCode: '<LuSelect v-model="env" name="env" aria-label="部署环境" :options="options" />'
summary: '基于原生 <select> 美化的下拉选择器，保留移动端系统滚轮体验与完整键盘可访问性。'
---

基于原生 `<select>` 美化的下拉选择框，适用于单选枚举项较多的场景，完整保留移动端系统滚轮与键盘导航，它是**纯原子选择控件**：需要标签、提示或校验时，请用 `<LuFormItem label="…">` 包裹，并由 `<LuForm :rules="rules">` 统一校验。

## 代码演示

:::demo select-basic
title: 三档尺寸、标准下拉与禁用项
description: 支持 sm / md / lg 尺寸与 options 数组声明，支持占位提示与单个选项禁用。
:::

## Props

| 名称          | 类型                        | 默认值      | 说明                                                                                   |
| :------------ | :-------------------------- | :---------- | :------------------------------------------------------------------------------------- |
| `id`          | `string`                    | `''`        | 自定义原生 `id`（留空自动生成唯一 ID）                                                 |
| `name`        | `string`                    | `''`        | 原生表单字段名                                                                         |
| `size`        | `'sm' \| 'md' \| 'lg'`      | `'md'`      | 选择框高度与字号尺寸                                                                   |
| `options`     | `readonly LuSelectOption[]` | `[]`        | 选项列表数据（`value`、`label`、`disabled?`）                                          |
| `modelValue`  | `string`                    | `undefined` | 受控选中值（支持标准 `v-model` 双向绑定与父级响应式同步）                              |
| `value`       | `string`                    | `''`        | 非受控默认选中项的值                                                                   |
| `placeholder` | `string`                    | `''`        | 未选择时的空值占位提示文案                                                             |
| `disabled`    | `boolean`                   | `false`     | 禁用下拉选择                                                                           |
| `required`    | `boolean`                   | `false`     | 必选约束                                                                               |
| `invalid`     | `boolean`                   | `false`     | 错误态：红色边框并设置 `aria-invalid`（错误文案由 `LuFormItem` / `LuForm` 渲染）       |
| `block`       | `boolean`                   | `false`     | 是否强制占满父容器宽度（默认在横向 Flex 筛选栏内保持紧凑宽度，在纵向表单列内自动拉满） |
| `width`       | `string`                    | `''`        | 自定义外层容器宽度（如 `'220px'`）                                                     |
| `ariaLabel`   | `string`                    | `''`        | 无外置 `<label>` 时的无障碍名称                                                        |

## Events

| 事件名               | 参数                      | 说明                                   |
| :------------------- | :------------------------ | :------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | 选中项变化时同步派发（用于 `v-model`） |
| `@change`            | `(value: string) => void` | 选中项变化时触发                       |

## CSS Tokens

| Token                | 默认值                             | 说明                                         |
| :------------------- | :--------------------------------- | :------------------------------------------- |
| `--lu-select-height` | `var(--ui-component-height, 40px)` | 下拉框高度（`sm` / `lg` 自动相对增减 `6px`） |
| `--lu-select-radius` | `var(--ui-radius, 6px)`            | 下拉框圆角                                   |
