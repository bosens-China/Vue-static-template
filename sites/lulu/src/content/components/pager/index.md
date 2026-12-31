---
name: LuPager
slug: lu-pager
title: 上下篇翻页
category: 导航
order: 21
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuPager.vue'
usageCode: '<LuPager :prev="{ title: ''快速开始'', href: ''/framework/docs/quick-start.html'' }" :next="{ title: ''主题定制'', href: ''/lulu/theming.html'' }" />'
summary: '零 JS「上一篇 / 下一篇」双栏翻页卡片，桌面双栏手机单栏，默认给下一篇挂载 data-prerender="eager" 适配预渲染。'
---

用于文档站与博客文章底部的连续阅读导航，支持双栏卡片、单侧缺省对齐与 `vite-plugin-vue-static` 的 `data-prerender="eager"` 预渲染标记（0 B JS；若需要带页码跳转的列表分页，请使用 [LuPagination](./lu-pagination.html)）。

## 代码演示

:::demo pager-basic
title: 双栏上一篇 / 下一篇卡片
description: 支持展示标题与可选摘要说明，桌面端等宽双栏排列，窄屏下自动折叠为单列。
:::

:::demo pager-edge
title: 首篇仅下一篇（右侧对齐）
description: 当 prev 为 null 时，桌面端保留右侧对齐，移动端自动移除空白占位。
:::

## Props

| 名称        | 类型                  | 默认值         | 说明                                                      |
| :---------- | :-------------------- | :------------- | :-------------------------------------------------------- |
| `prev`      | `LuPagerLink \| null` | `null`         | 上一篇链接数据（`{ title, href, label?, description? }`） |
| `next`      | `LuPagerLink \| null` | `null`         | 下一篇链接数据（`{ title, href, label?, description? }`） |
| `prevLabel` | `string`              | `'上一篇'`     | 左侧默认引导文案                                          |
| `nextLabel` | `string`              | `'下一篇'`     | 右侧默认引导文案                                          |
| `prerender` | `boolean`             | `true`         | 是否为 `next` 链接添加 `data-prerender="eager"`           |
| `ariaLabel` | `string`              | `'上下篇导航'` | 外层 `<nav>` 的无障碍标签                                 |

## CSS Tokens

| Token                | 默认值                              | 说明                       |
| :------------------- | :---------------------------------- | :------------------------- |
| `--lu-pager-gap`     | `16px`                              | 左右两张翻页卡片之间的间距 |
| `--lu-pager-padding` | `16px 18px`                         | 翻页卡片内边距             |
| `--lu-pager-radius`  | `calc(var(--ui-radius, 4px) + 2px)` | 翻页卡片圆角               |
