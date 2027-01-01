---
name: LuRange
slug: lu-range
title: 滑块
category: 表单
order: 16
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuRange.vue'
usageCode: '<LuRange v-model="radius" label="圆角半径" :min="0" :max="16" unit="px" />'
summary: '基于原生 <input type="range"> 打造的 LuLu Edge 滑块，带主色进度轨道与实时等宽数值读数。'
---

基于原生 `<input type="range">` 构建的连续数值调节控件，适用于圆角像素、字号、并发数与阈值调节，实时同步主色进度轨道与等宽读数，支持鼠标拖动与键盘方向键步进。

## 代码演示

:::demo range-interactive
title: 步进调节与实时数值读数
description: 拖动滑块实时更新主色已填充轨道，并输出带单位的 tabular-nums 读数。
:::

## Props

| 名称         | 类型      | 默认值      | 说明                                                    |
| :----------- | :-------- | :---------- | :------------------------------------------------------ |
| `id`         | `string`  | `''`        | 自定义原生 `id`（留空自动生成唯一 ID）                  |
| `label`      | `string`  | `''`        | 滑块左侧字段标签                                        |
| `name`       | `string`  | `''`        | 原生表单字段名                                          |
| `min`        | `number`  | `0`         | 最小值                                                  |
| `max`        | `number`  | `100`       | 最大值                                                  |
| `step`       | `number`  | `1`         | 调节步长                                                |
| `modelValue` | `number`  | `undefined` | 受控数值（支持标准 `v-model` 双向绑定与父级响应式同步） |
| `value`      | `number`  | `50`        | 非受控初始数值                                          |
| `unit`       | `string`  | `''`        | 读数与刻度后缀单位（如 `'px'`、`'%'`）                  |
| `disabled`   | `boolean` | `false`     | 禁用滑块调节                                            |

## Events

| 事件名               | 参数                      | 说明                                   |
| :------------------- | :------------------------ | :------------------------------------- |
| `@update:modelValue` | `(value: number) => void` | 滑块值变更时同步派发（用于 `v-model`） |
| `@change`            | `(value: number) => void` | 滑块值变更时实时派发                   |

## CSS Tokens

| Token                     | 默认值 | 说明             |
| :------------------------ | :----- | :--------------- |
| `--lu-range-track-height` | `6px`  | 滑块进度轨道高度 |
