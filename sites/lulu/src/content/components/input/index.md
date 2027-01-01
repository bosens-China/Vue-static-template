---
name: LuInput
slug: lu-input
title: 输入框与文本域
category: 表单
order: 10
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuInput.vue'
usageCode: '<LuInput v-model="keyword" type="search" prefix-icon="search" clearable placeholder="搜索内容..." />'
summary: '纯原子单行输入框（LuInput）与多行文本域（LuTextarea）：v-model 双向绑定、@input 实时回调、一键清空、三档尺寸、字数上限与 invalid 错误态。'
---

`LuInput` 与 `LuTextarea` 均为**纯原子输入控件**（独立导出 `@vue-static-template/lulu/LuInput.vue` 与 `@vue-static-template/lulu/LuTextarea.vue`），只负责输入交互、清空、尺寸与 `invalid` 错误态。需要标签、提示或校验时，请用 `<LuFormItem label="…" hint="…">` 包裹，并由 `<LuForm :rules="rules">` 统一校验（详见 [表单与校验](./lu-form.html)）。

## 代码演示

:::demo basic-icons
title: 前缀图标与前后缀插槽（LuInput）
description: 通过 prefix-icon / suffix-icon 或 #prefix / #suffix 插槽应对搜索框、域名与单位输入。
:::

:::demo sizes-states
title: 三档尺寸与错误 / 禁用态（LuInput）
description: 支持 sm / md / lg 尺寸；invalid 高亮红框并设置 aria-invalid，错误文案请交给 LuFormItem。
:::

:::demo textarea-basic
title: 标准多行输入与上限标注（LuTextarea）
description: 自动展示字数上限，并支持纵向拖拽调整高度。
:::

:::demo textarea-states
title: 三档尺寸、校验错误与禁用状态（LuTextarea）
description: 支持 sm / md / lg 尺寸切换；invalid 高亮红框并设置 aria-invalid，错误文案请交给 LuFormItem。
:::

## LuInput Props

| 名称           | 类型                                                                                  | 默认值      | 说明                                                                             |
| :------------- | :------------------------------------------------------------------------------------ | :---------- | :------------------------------------------------------------------------------- |
| `id`           | `string`                                                                              | `''`        | 自定义原生 `id`（留空自动生成唯一 ID）                                           |
| `name`         | `string`                                                                              | `''`        | 原生表单字段名                                                                   |
| `type`         | `'text' \| 'email' \| 'password' \| 'search' \| 'url' \| 'number' \| 'tel'`           | `'text'`    | 原生 `<input>` 类型                                                              |
| `size`         | `'sm' \| 'md' \| 'lg'`                                                                | `'md'`      | 输入框高度尺寸                                                                   |
| `placeholder`  | `string`                                                                              | `''`        | 占位提示文案                                                                     |
| `modelValue`   | `string`                                                                              | `undefined` | 受控输入值（支持标准 `v-model` 双向绑定与父级响应式同步）                        |
| `value`        | `string`                                                                              | `''`        | 非受控初始输入值（保留原生 `form.reset()` 恢复语义）                             |
| `clearable`    | `boolean`                                                                             | `false`     | 有内容时显示一键清空按钮（清空后自动重新聚焦）                                   |
| `disabled`     | `boolean`                                                                             | `false`     | 禁用状态                                                                         |
| `readonly`     | `boolean`                                                                             | `false`     | 只读状态                                                                         |
| `required`     | `boolean`                                                                             | `false`     | 必填约束                                                                         |
| `invalid`      | `boolean`                                                                             | `false`     | 错误态：红色边框并设置 `aria-invalid`（错误文案由 `LuFormItem` / `LuForm` 渲染） |
| `minlength`    | `number`                                                                              | `undefined` | 原生最小字符长度约束                                                             |
| `maxlength`    | `number`                                                                              | `undefined` | 原生最大字符长度约束                                                             |
| `min`          | `number`                                                                              | `undefined` | 原生数值最小值约束（`type="number"` 等场景）                                     |
| `max`          | `number`                                                                              | `undefined` | 原生数值最大值约束（`type="number"` 等场景）                                     |
| `pattern`      | `string`                                                                              | `undefined` | 原生正则校验模式                                                                 |
| `ariaLabel`    | `string`                                                                              | `''`        | 无外置 `<label>` 时的无障碍名称                                                  |
| `autocomplete` | `string`                                                                              | `''`        | 原生浏览器自动填充提示（如 `'email'`、`'current-password'`）                     |
| `inputmode`    | `'none' \| 'text' \| 'tel' \| 'url' \| 'email' \| 'numeric' \| 'decimal' \| 'search'` | `undefined` | 移动端虚拟键盘类型提示                                                           |
| `prefixIcon`   | `LuIconName`                                                                          | `undefined` | 内置静态 SVG 前缀图标                                                            |
| `suffixIcon`   | `LuIconName`                                                                          | `undefined` | 内置静态 SVG 后缀图标                                                            |
| `width`        | `string`                                                                              | `''`        | 自定义外层容器宽度                                                               |

## LuInput Events

| 事件名               | 参数                      | 说明                                           |
| :------------------- | :------------------------ | :--------------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | 输入内容或点击清空时同步派发（用于 `v-model`） |
| `@input`             | `(value: string) => void` | 每次输入或清空时实时触发                       |
| `@change`            | `(value: string) => void` | 失焦提交值变化或清空时触发                     |
| `@clear`             | `() => void`              | 点击一键清空按钮时触发                         |

## LuInput Slots

| 插槽名    | 说明                 |
| :-------- | :------------------- |
| `#prefix` | 自定义前缀文本或元素 |
| `#suffix` | 自定义后缀文本或元素 |

## LuTextarea Props

> 独立子路径导出：`@vue-static-template/lulu/LuTextarea.vue`。

| 名称          | 类型                   | 默认值      | 说明                                                                             |
| :------------ | :--------------------- | :---------- | :------------------------------------------------------------------------------- |
| `id`          | `string`               | `''`        | 自定义原生 `id`（留空自动生成唯一 ID）                                           |
| `name`        | `string`               | `''`        | 原生表单字段名                                                                   |
| `size`        | `'sm' \| 'md' \| 'lg'` | `'md'`      | 内边距与字号尺寸档位                                                             |
| `placeholder` | `string`               | `''`        | 占位提示文案                                                                     |
| `modelValue`  | `string`               | `undefined` | 受控文本内容（支持标准 `v-model` 双向绑定）                                      |
| `value`       | `string`               | `''`        | 非受控初始文本内容（保留原生 `form.reset()` 恢复语义）                           |
| `clearable`   | `boolean`              | `false`     | 有内容时在右上角显示一键清空按钮                                                 |
| `rows`        | `number`               | `4`         | 默认可见文本行数                                                                 |
| `maxlength`   | `number`               | `undefined` | 最大允许字符数（传入时自动展示上限标注）                                         |
| `disabled`    | `boolean`              | `false`     | 禁用状态                                                                         |
| `readonly`    | `boolean`              | `false`     | 只读状态                                                                         |
| `required`    | `boolean`              | `false`     | 必填约束                                                                         |
| `invalid`     | `boolean`              | `false`     | 错误态：红色边框并设置 `aria-invalid`（错误文案由 `LuFormItem` / `LuForm` 渲染） |
| `width`       | `string`               | `''`        | 自定义外层容器宽度                                                               |
| `ariaLabel`   | `string`               | `''`        | 无外置 `<label>` 时的无障碍名称                                                  |

## LuTextarea Events

| 事件名               | 参数                      | 说明                                       |
| :------------------- | :------------------------ | :----------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | 内容变更或清空时同步派发（用于 `v-model`） |
| `@input`             | `(value: string) => void` | 每次输入或清空时实时触发                   |
| `@change`            | `(value: string) => void` | 失焦提交值变化或清空时触发                 |
| `@clear`             | `() => void`              | 点击清空按钮时触发                         |

## CSS Tokens

| Token                   | 默认值                             | 说明                                               |
| :---------------------- | :--------------------------------- | :------------------------------------------------- |
| `--lu-input-height`     | `var(--ui-component-height, 40px)` | 输入框高度（`sm` / `lg` 自动相对增减 `6px`）       |
| `--lu-input-radius`     | `var(--ui-radius, 6px)`            | 输入框圆角                                         |
| `--lu-input-padding-x`  | `11px`                             | 输入框左右内边距（`sm` `9px` / `lg` `14px`）       |
| `--lu-textarea-radius`  | `var(--ui-radius, 6px)`            | 文本域圆角                                         |
| `--lu-textarea-padding` | `10px 12px`                        | 文本域内边距（`sm` `7px 10px` / `lg` `12px 14px`） |
