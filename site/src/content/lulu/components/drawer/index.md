---
name: LuDrawer
slug: lu-drawer
title: 抽屉
category: 浮层
order: 19
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuDrawer.vue'
usageCode: '<LuDrawer title="外观设置" placement="right" trigger-icon="palette"><p>配置项内容</p></LuDrawer>'
summary: '基于原生 <dialog> Top Layer 实现的侧滑抽屉，支持左右滑出、三档宽度、纯图标触发器、Esc 关闭与点击遮罩退出。'
---

基于原生 `<dialog>` Top Layer 实现的侧边滑出面板，无 `z-index` 层级冲突，主体区域采用原生轻量滚动容器（`overflow-y: auto` + `overscroll-behavior: contain`，不强制引入 `LuScrollbar` 样式开销），适用于导航菜单、详情查看与设置表单。

## 代码演示

:::demo drawer-placements
title: 右侧滑出、左侧导航与 v-model:open 受控抽屉
description: 支持 placement="right" / "left"、sm / md / lg 尺寸预设、图标按钮触发，以及通过 v-model:open 与 :show-trigger="false" 受控展开。
:::

## Props

| 名称               | 类型                                          | 默认值       | 说明                                                                |
| :----------------- | :-------------------------------------------- | :----------- | :------------------------------------------------------------------ |
| `open`             | `boolean`                                     | `undefined`  | 受控展开状态（支持 `v-model:open`；未传入时为非受控模式）           |
| `showTrigger`      | `boolean`                                     | `true`       | 是否渲染内置触发器（设为 `false` 时配合 `v-model:open` 由外部控制） |
| `title`            | `string`                                      | `'抽屉面板'` | 抽屉标题                                                            |
| `description`      | `string`                                      | `''`         | 标题下方副标题说明                                                  |
| `placement`        | `'right' \| 'left'`                           | `'right'`    | 滑出方向                                                            |
| `size`             | `'sm' \| 'md' \| 'lg'`                        | `'md'`       | 抽屉宽度预设                                                        |
| `width`            | `string`                                      | `''`         | 自定义抽屉宽度（传入后覆盖 `size` 与 `--lu-drawer-width`）          |
| `showFooter`       | `boolean`                                     | `false`      | 是否显示默认底部操作栏                                              |
| `confirmText`      | `string`                                      | `'确定'`     | 确认按钮文案                                                        |
| `cancelText`       | `string`                                      | `'取消'`     | 取消按钮文案                                                        |
| `confirmVariant`   | `'primary' \| 'danger'`                       | `'primary'`  | 确认按钮语义风格                                                    |
| `closeOnBackdrop`  | `boolean`                                     | `true`       | 点击遮罩层是否关闭抽屉                                              |
| `triggerLabel`     | `string`                                      | `'打开抽屉'` | 默认触发按钮文案                                                    |
| `triggerVariant`   | `'default' \| 'primary' \| 'ghost' \| 'text'` | `'default'`  | 默认触发按钮语义风格                                                |
| `triggerSize`      | `'sm' \| 'md' \| 'lg'`                        | `'md'`       | 默认触发按钮尺寸                                                    |
| `triggerIcon`      | `LuIconName`                                  | `undefined`  | 默认触发按钮前置图标                                                |
| `triggerIconOnly`  | `boolean`                                     | `false`      | 是否以纯图标按钮形式渲染触发器                                      |
| `triggerAriaLabel` | `string`                                      | `''`         | 触发按钮的无障碍标签                                                |

## Events

| 事件名         | 参数                      | 说明                                                 |
| :------------- | :------------------------ | :--------------------------------------------------- |
| `@update:open` | `(open: boolean) => void` | 抽屉展开状态变化时触发（供 `v-model:open` 双向同步） |
| `@open`        | `() => void`              | 抽屉打开时触发                                       |
| `@close`       | `() => void`              | 抽屉关闭时触发                                       |
| `@confirm`     | `() => void`              | 点击底部确认按钮时触发                               |
| `@cancel`      | `() => void`              | 点击取消按钮、遮罩或按 `Esc` 时触发                  |

## Slots

| 插槽名     | 说明                 |
| :--------- | :------------------- |
| `#trigger` | 自定义触发元素       |
| `#header`  | 自定义抽屉头部区域   |
| `#default` | 抽屉主体内容         |
| `#footer`  | 自定义抽屉底部操作栏 |

## CSS Tokens

| Token                 | 默认值                                  | 说明                       |
| :-------------------- | :-------------------------------------- | :------------------------- |
| `--lu-drawer-width`   | `420px`（`sm`: `340px`，`lg`: `560px`） | 抽屉面板宽度               |
| `--lu-drawer-padding` | `20px`                                  | 抽屉头部、主体与底栏内边距 |
