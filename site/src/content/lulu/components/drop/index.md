---
name: LuDrop
slug: lu-drop
title: 下拉菜单
category: 浮层
order: 21
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuDrop.vue'
usageCode: '<LuDrop trigger-label="更多操作" :items="items" @select="onSelect" />'
summary: '面向次级操作收纳的下拉菜单，支持三档尺寸、自定义触发器、↑/↓/Home/End 键盘导航、Esc 焦点回退与点击外部自动收起。'
---

用于收纳行级次要操作、导出选项和工具菜单，内置完整键盘导航与外部点击自动收起；表单值选择请使用 `LuSelect`。

## 代码演示

:::demo drop-basic
title: 尺寸、对齐方向与自定义触发器
description: 支持 sm / md / lg 尺寸、#trigger 自定义触发器以及 ↑/↓/Home/End/Esc 完整键盘导航。
:::

## Props

| 名称           | 类型                    | 默认值       | 说明                                                                |
| :------------- | :---------------------- | :----------- | :------------------------------------------------------------------ |
| `open`         | `boolean`               | `undefined`  | 受控展开状态（支持 `v-model:open`；未传入时为非受控模式）           |
| `showTrigger`  | `boolean`               | `true`       | 是否渲染内置触发器（设为 `false` 时配合 `v-model:open` 由外部控制） |
| `triggerLabel` | `string`                | `'更多操作'` | 默认触发按钮文案                                                    |
| `items`        | `readonly LuDropItem[]` | `[]`         | 菜单项数组（`value`、`label`、`hint?`、`disabled?`）                |
| `align`        | `'left' \| 'right'`     | `'left'`     | 菜单面板水平对齐方向                                                |
| `size`         | `'sm' \| 'md' \| 'lg'`  | `'md'`       | 默认触发按钮尺寸                                                    |

## Events

| 事件名         | 参数                      | 说明                                                     |
| :------------- | :------------------------ | :------------------------------------------------------- |
| `@update:open` | `(open: boolean) => void` | 下拉菜单展开状态变化时触发（供 `v-model:open` 双向同步） |
| `@select`      | `(value: string) => void` | 点击或回车选中菜单项时触发                               |

## Slots

| 插槽名     | 说明                                         |
| :--------- | :------------------------------------------- |
| `#trigger` | 自定义触发元素（如 `<LuButton>` 或图标按钮） |

## CSS Tokens

| Token                 | 默认值                  | 说明                 |
| :-------------------- | :---------------------- | :------------------- |
| `--lu-drop-min-width` | `196px`                 | 下拉菜单面板最小宽度 |
| `--lu-drop-radius`    | `var(--ui-radius, 4px)` | 触发器与菜单面板圆角 |
