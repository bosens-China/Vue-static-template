---
name: LuPopover
slug: lu-popover
title: 气泡卡片
category: 浮层
order: 31
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuPopover.vue'
usageCode: '<LuPopover title="确认删除？" :confirm="true" confirm-variant="danger" @confirm="onDelete" />'
summary: '基于浏览器原生 HTML popover="auto" 的轻量浮层气泡，自动顶层渲染与外部关闭，内置气泡确认（Popconfirm）模式。'
---

基于浏览器原生 `popover="auto"` 与 Top Layer 实现，避免浮层被父容器 `overflow: hidden` 裁切，支持点击外部或按 `Esc` 自动关闭，并内置气泡二次确认（Popconfirm）模式。

## 代码演示

:::demo popover-basic
title: 富内容气泡与气泡二次确认（Popconfirm）
description: 点击外部区域或按 Esc 由浏览器原生关闭；开启 confirm 属性即可作为轻量气泡确认框使用。
:::

## Props

| 名称             | 类型                                     | 默认值       | 说明                                                                |
| :--------------- | :--------------------------------------- | :----------- | :------------------------------------------------------------------ |
| `open`           | `boolean`                                | `undefined`  | 受控展开状态（支持 `v-model:open`；未传入时为非受控模式）           |
| `showTrigger`    | `boolean`                                | `true`       | 是否渲染内置触发器（设为 `false` 时配合 `v-model:open` 由外部控制） |
| `title`          | `string`                                 | `''`         | 气泡标题                                                            |
| `description`    | `string`                                 | `''`         | 气泡说明文案                                                        |
| `triggerLabel`   | `string`                                 | `'打开气泡'` | 默认触发按钮文案（未传入 `#trigger` 插槽时生效）                    |
| `placement`      | `'top' \| 'bottom' \| 'left' \| 'right'` | `'bottom'`   | 相对触发器的优先展开方向（视口溢出时自动翻转并钳制）                |
| `width`          | `string`                                 | `'280px'`    | 气泡面板宽度                                                        |
| `confirm`        | `boolean`                                | `false`      | 开启气泡确认（Popconfirm）底部操作栏                                |
| `confirmText`    | `string`                                 | `'确定'`     | 确认按钮文案                                                        |
| `cancelText`     | `string`                                 | `'取消'`     | 取消按钮文案                                                        |
| `confirmVariant` | `'primary' \| 'danger' \| 'success'`     | `'primary'`  | 确认按钮语义变体                                                    |

## Events

| 事件名         | 参数                      | 说明                                                 |
| :------------- | :------------------------ | :--------------------------------------------------- |
| `@update:open` | `(open: boolean) => void` | 气泡展开状态变化时触发（供 `v-model:open` 双向同步） |
| `@open`        | `() => void`              | 气泡打开时触发                                       |
| `@close`       | `() => void`              | 气泡关闭时触发                                       |
| `@confirm`     | `() => void`              | 确认模式下点击确认按钮触发                           |
| `@cancel`      | `() => void`              | 确认模式下点击取消按钮触发                           |

## Slots

| 插槽名     | 说明                                        |
| :--------- | :------------------------------------------ |
| `#trigger` | 自定义触发元素（如 `LuButton`、`LuAvatar`） |
| `#default` | 气泡主体富内容区域                          |
| `#footer`  | 自定义确认模式底部操作区                    |

## CSS Tokens

| Token                  | 默认值                              | 说明             |
| :--------------------- | :---------------------------------- | :--------------- |
| `--lu-popover-padding` | `14px 16px`                         | 气泡面板内边距   |
| `--lu-popover-radius`  | `calc(var(--ui-radius, 4px) + 2px)` | 气泡面板圆角半径 |
