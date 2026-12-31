---
name: LuCollapse
slug: lu-collapse
title: 折叠面板
category: 内容与文档
order: 31
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuCollapse.vue'
usageCode: '<LuCollapse title="为什么使用原生 details？" accordion-group="faq" :open="true"><p>0 B JS 且支持原生手风琴互斥。</p></LuCollapse>'
summary: '基于原生 <details>/<summary> 的零 JS 手风琴折叠面板，支持原生 details[name] 互斥展开、键盘可访问性与旋转指示箭头。'
---

基于原生 `<details>` 与 `<summary>` 实现的内容折叠组件，适用于 FAQ、配置详情与长说明收起。多个面板共享同一 `accordionGroup` 时自动启用原生手风琴互斥（0 B JS）。

## 代码演示

:::demo collapse-variants
title: 默认、卡片与极简分割（支持原生手风琴互斥）
description: 点击标题栏即可展开或收起内容；共享 accordion-group 的面板自动互斥折叠，全程无需一字节 JavaScript。
:::

## Props

| 名称             | 类型                             | 默认值       | 说明                                               |
| :--------------- | :------------------------------- | :----------- | :------------------------------------------------- |
| `title`          | `string`                         | `'展开详情'` | 折叠标题文案                                       |
| `subtitle`       | `string`                         | `''`         | 标题右侧辅助摘要                                   |
| `open`           | `boolean`                        | `false`      | 初始是否默认展开                                   |
| `variant`        | `'default' \| 'card' \| 'ghost'` | `'default'`  | 容器边框与背景风格                                 |
| `accordionGroup` | `string`                         | `''`         | 原生 `<details name>` 分组名，同组面板自动互斥展开 |

## Slots

| 插槽名     | 说明                 |
| :--------- | :------------------- |
| `#header`  | 自定义折叠标题栏     |
| `#extra`   | 标题栏右侧扩展内容   |
| `#default` | 折叠展开后的主体内容 |

## CSS Tokens

| Token                  | 默认值                  | 说明                                   |
| :--------------------- | :---------------------- | :------------------------------------- |
| `--lu-collapse-radius` | `var(--ui-radius, 4px)` | 折叠面板外框圆角（`ghost` 变体为 `0`） |
