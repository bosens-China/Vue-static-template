---
name: LuSpace
slug: lu-space
title: 间距
category: 布局
order: 11
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuSpace.vue'
usageCode: '<LuSpace size="md"><LuButton variant="primary">确定</LuButton><LuButton>取消</LuButton></LuSpace>'
summary: '零 JS 水平/垂直通用间距容器，替代重复手写的 flex + gap 样板样式，默认自动继承 LuConfigProvider 的全局间距配置。'
---

用于按钮组、表单行、工具条与纵向卡片堆叠的统一间距容器。省略 `size` 时自动继承 `--ui-space`，可由外层 `LuConfigProvider` 的 `space` 或 `size` 密度配置全局联动调节。

## 代码演示

:::demo space-directions
title: 水平 / 垂直间距档位与两端对齐工具栏
description: 支持 xs (4px)、sm (8px)、md (12px)、lg (18px)、xl (24px) 预设或任意像素值，并支持 justify="between" 快速构建工具栏。
:::

:::demo space-config-cascade
title: 跟随 LuConfigProvider 全局间距级联调节
description: 不传 size 时，LuSpace 直接响应外层 LuConfigProvider 的 space 或 size 密度配置，实现零 JS 全局松紧度切换。
:::

## Props

| 名称        | 类型                                                       | 默认值         | 说明                                                                          |
| :---------- | :--------------------------------------------------------- | :------------- | :---------------------------------------------------------------------------- |
| `direction` | `'horizontal' \| 'vertical'`                               | `'horizontal'` | 排列方向（水平或垂直）                                                        |
| `size`      | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| number \| string` | `undefined`    | 间距大小；留空时继承 `--ui-space` 全局配置                                    |
| `align`     | `'start' \| 'center' \| 'end' \| 'stretch' \| 'baseline'`  | `undefined`    | 交叉轴对齐方式（默认水平 `'center'`、垂直 `'stretch'`）                       |
| `justify`   | `'start' \| 'center' \| 'end' \| 'between' \| 'around'`    | `'start'`      | 主轴对齐方式                                                                  |
| `wrap`      | `boolean`                                                  | `undefined`    | 是否自动换行（默认水平 `true`、垂直 `false`）                                 |
| `block`     | `boolean`                                                  | `undefined`    | 是否以 `display: flex; width: 100%` 撑满宽度（默认水平 `false`、垂直 `true`） |

## Slots

| 插槽名     | 说明                     |
| :--------- | :----------------------- |
| `#default` | 需要保持统一间距的子元素 |
