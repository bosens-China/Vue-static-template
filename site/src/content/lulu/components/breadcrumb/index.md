---
name: LuBreadcrumb
slug: lu-breadcrumb
title: 面包屑导航
category: 导航
order: 15
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuBreadcrumb.vue'
usageCode: '<LuBreadcrumb :items="[{ label: ''首页'', href: ''/'' }, { label: ''组件'', href: ''/components/'' }, { label: ''按钮'' }]" />'
summary: '语义化 <nav aria-label="面包屑导航"> 层级路径指示器，支持自定义分隔符与最后一项 aria-current="page"。'
---

显示当前页面在系统层级结构中的位置，输出标准 `<nav><ol><li>` 无障碍结构，末项自动标记 `aria-current="page"`（0 B JS）。

## 代码演示

:::demo breadcrumb-basic
title: 标准层级路径与自定义分隔符
description: 末项自动不渲染链接并附加 aria-current="page"，支持斜杠或尖括号分隔符。
:::

## Props

| 名称        | 类型                          | 默认值         | 说明                                         |
| :---------- | :---------------------------- | :------------- | :------------------------------------------- |
| `items`     | `readonly LuBreadcrumbItem[]` | `[]`           | 路径节点数组（包含 `label` 与可选的 `href`） |
| `separator` | `string`                      | `'/'`          | 层级分隔符号                                 |
| `ariaLabel` | `string`                      | `'面包屑导航'` | 外层 `<nav>` 的无障碍标签                    |
