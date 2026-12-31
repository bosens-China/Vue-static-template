---
name: LuPagination
slug: lu-pagination
title: 分页
category: 导航
order: 18
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuPagination.vue'
usageCode: '<LuPagination v-model="page" :total="128" :page-size="10" />'
summary: '独立分页导航组件，自动计算边界钳制与省略号区间，支持自定义每页条数与总数统计。'
---

用于卡片网格、搜索结果流或长列表的分页导航，自动处理页码边界钳制与省略号折叠；表格场景也可直接在 `LuTable` 中开启内置分页（若仅需文档「上一篇 / 下一篇」翻页链接，请使用 0 B JS 的 [LuPager](./lu-pager.html)）。

## 代码演示

:::demo pagination-interactive
title: 完整分页、省略号折叠与三档尺寸
description: 点击页码或上下页按钮可即时观察页码窗口重算，并支持 sm / md / lg 尺寸。
:::

## Props

| 名称           | 类型                   | 默认值      | 说明                                                     |
| :------------- | :--------------------- | :---------- | :------------------------------------------------------- |
| `total`        | `number`               | `120`       | 数据总条数（响应式变化时自动重算总页数并钳制越界页码）   |
| `pageSize`     | `number`               | `10`        | 每页显示条数（支持响应式动态切换）                       |
| `modelValue`   | `number`               | `undefined` | 受控激活页码（从 `1` 开始，支持标准 `v-model` 双向绑定） |
| `currentPage`  | `number`               | `1`         | 非受控初始激活页码（从 `1` 开始）                        |
| `siblingCount` | `number`               | `1`         | 当前页左右保留的相邻页码数量                             |
| `size`         | `'sm' \| 'md' \| 'lg'` | `'md'`      | 分页按钮尺寸档位                                         |

## Events

| 事件名               | 参数                     | 说明                                 |
| :------------------- | :----------------------- | :----------------------------------- |
| `@update:modelValue` | `(page: number) => void` | 页码切换时同步派发（用于 `v-model`） |
| `@change`            | `(page: number) => void` | 页码切换时触发                       |

## CSS Tokens

| Token                       | 默认值                  | 说明                                          |
| :-------------------------- | :---------------------- | :-------------------------------------------- |
| `--lu-pagination-item-size` | `34px`                  | 页码按钮最小宽高（`sm` `28px` / `lg` `40px`） |
| `--lu-pagination-radius`    | `var(--ui-radius, 4px)` | 页码按钮圆角                                  |
