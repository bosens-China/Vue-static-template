---
name: LuSegmented
slug: lu-segmented
title: 分段控制器
category: 表单
order: 27
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuSegmented.vue'
usageCode: '<LuSegmented v-model="period" :options="options" />'
summary: '基于原生单选组（radio）构建的现代分段切换器，原生支持键盘方向键切换、图标项、禁用项与通栏模式。'
---

适用于视图模式切换（网格 / 列表）、统计周期切换（日 / 周 / 月）等互斥选项场景。底层使用原生 `<input type="radio">` 与 `role="radiogroup"`，支持键盘方向键切换与选项级禁用。

## 代码演示

:::demo segmented-basic
title: v-model 双向绑定、图标选项与通栏排布
description: 支持标准 v-model 父子响应式同步、单项 disabled、sm / md / lg 三档尺寸以及 block 通栏等宽模式。
:::

## Props

| 名称           | 类型                           | 默认值       | 说明                                                      |
| :------------- | :----------------------------- | :----------- | :-------------------------------------------------------- |
| `options`      | `readonly LuSegmentedOption[]` | `[]`         | 分段选项数组（`value`、`label`、`icon?`、`disabled?`）    |
| `modelValue`   | `string`                       | `undefined`  | 受控选中值（支持标准 `v-model` 双向绑定与父级响应式同步） |
| `defaultValue` | `string`                       | `''`         | 非受控初始选中值（为空时默认选中第一项）                  |
| `size`         | `'sm' \| 'md' \| 'lg'`         | `'md'`       | 控件高度与内边距档位                                      |
| `block`        | `boolean`                      | `false`      | 是否撑满父容器并等宽分布                                  |
| `disabled`     | `boolean`                      | `false`      | 是否整体禁用                                              |
| `name`         | `string`                       | `''`         | 原生 `radio` 分组名（默认自动生成唯一 ID）                |
| `ariaLabel`    | `string`                       | `'分段选项'` | 无障碍组标签                                              |

## Events

| 事件名               | 参数                      | 说明                                   |
| :------------------- | :------------------------ | :------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | 选中值变化时同步派发（用于 `v-model`） |
| `@change`            | `(value: string) => void` | 切换选中项时触发                       |

## CSS Tokens

| Token                   | 默认值                  | 说明                                          |
| :---------------------- | :---------------------- | :-------------------------------------------- |
| `--lu-segmented-radius` | `var(--ui-radius, 4px)` | 分段选项圆角（外轨自动加 `2px` 保持同心圆角） |
