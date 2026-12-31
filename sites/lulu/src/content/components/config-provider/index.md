---
name: LuConfigProvider
slug: lu-config-provider
title: 全局配置
category: 基础
order: 7
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuConfigProvider.vue'
usageCode: '<LuConfigProvider theme="dark" primary-color="#3b82f6" :radius="6"><LuButton variant="primary">按钮</LuButton></LuConfigProvider>'
summary: '基于原生 CSS 变量级联的零 JS 全局/局部配置容器，统一接管主题模式、主色、圆角与控件密度，并允许任意子组件局部覆盖。'
---

通过原生 CSS 自定义属性与 `data-lu-theme` 属性实现全站或局部配置继承，无需运行时 `provide / inject`，按「根级配置 → 局部嵌套 → 子组件自身样式」三层级联生效（0 B JS）。

## 代码演示

:::demo config-provider-scoped
title: 局部主题隔离与子组件单独覆盖
description: 在同一页面中并排渲染浅色翡翠绿与现代纯黑（#09090b）两块独立作用域，内部按钮仍可通过内联 CSS 变量或自身 props 单独覆盖。
:::

:::demo config-provider-density
title: 控件密度预设（sm / md / lg）与圆角统一调整
description: 通过 size 一键切换整块区域的控件高度与字号密度，个别按钮依旧可以通过自身的 size 属性脱离全局密度。
:::

## Props

| 名称                | 类型                               | 默认值      | 说明                                                                                               |
| :------------------ | :--------------------------------- | :---------- | :------------------------------------------------------------------------------------------------- |
| `theme`             | `'inherit' \| 'light' \| 'dark'`   | `'inherit'` | 继承全站主题，或强制开启局部亮色 / 暗色作用域                                                      |
| `size`              | `'sm' \| 'md' \| 'lg'`             | `undefined` | 全局密度预设（同步联动控件高度、字号与 `LuSpace` 基准间距）                                        |
| `primaryColor`      | `string`                           | `''`        | 品牌主色（覆写 `--ui-blue`，并自动派生 `--ui-dark-blue`、`--ui-focus-ring`、`--ui-list-selected`） |
| `primaryHoverColor` | `string`                           | `''`        | 手动指定品牌主色悬停态 `--ui-dark-blue`                                                            |
| `successColor`      | `string`                           | `''`        | 覆写成功语义色 `--ui-green`                                                                        |
| `warningColor`      | `string`                           | `''`        | 覆写警告语义色 `--ui-orange`                                                                       |
| `dangerColor`       | `string`                           | `''`        | 覆写危险语义色 `--ui-red`                                                                          |
| `radius`            | `number \| string`                 | `undefined` | 全局组件圆角半径（如 `6` 或 `'8px'`）                                                              |
| `componentHeight`   | `number \| string`                 | `undefined` | 覆写控件基准高度 `--ui-component-height`                                                           |
| `fontSize`          | `number \| string`                 | `undefined` | 覆写基准字号 `--ui-font`                                                                           |
| `space`             | `number \| string`                 | `undefined` | 覆写 `LuSpace` 全局默认间距 `--ui-space`                                                           |
| `motion`            | `'normal' \| 'fast' \| 'none'`     | `undefined` | 全局动效时长（`0.2s` / `0.1s` / `0s`）                                                             |
| `scrollbarSize`     | `number \| string`                 | `undefined` | 覆写后代 `LuScrollbar` 滑块宽度 `--ui-scrollbar-size`                                              |
| `zIndex`            | `number`                           | `undefined` | 覆写浮层基准层级 `--ui-z-index`                                                                    |
| `tokens`            | `Record<string, string \| number>` | `undefined` | 透传任意 `--ui-*`（可省前缀）或 `--lu-*` 组件级令牌                                                |
| `surface`           | `boolean`                          | `false`     | 是否为容器应用 `--ui-page-bg` 画布背景与 `--ui-dark` 文字色                                        |
| `tag`               | `'div' \| 'section'`               | `'div'`     | 渲染的语义化容器标签                                                                               |

## Slots

| 插槽名     | 说明                           |
| :--------- | :----------------------------- |
| `#default` | 受当前配置作用域影响的子树内容 |
