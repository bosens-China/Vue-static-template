---
name: LuMenu
slug: lu-menu
title: 导航菜单
category: 导航
order: 16
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuMenu.vue'
usageCode: '<LuMenu mode="vertical" :items="[{ label: ''快速开始'', href: ''/docs/quick-start.html'' }]" active-href="/docs/quick-start.html" />'
summary: '零 JS 垂直/水平导航菜单，支持分组标题、图标徽标、外链与禁用态、左/底高亮指示条及 aria-current="page"。'
---

适用于文档站侧边栏、博客分类目录及官网顶部导航栏，输出标准 `<nav><ul><li>` 语义结构并自动标记 `aria-current="page"`（0 B JS）。

## 代码演示

:::demo menu-vertical
title: 垂直分组侧边栏菜单
description: 支持 groups 分组标题、左侧选中指示条、图标、徽标、禁用项及外链新窗口跳转。
:::

:::demo menu-horizontal
title: 水平顶栏导航菜单
description: 切换 mode="horizontal" 用于顶部导航，激活项呈现底部主色指示条，窄屏下自动支持横向滚动。
:::

## Props

| 名称         | 类型                         | 默认值       | 说明                                        |
| :----------- | :--------------------------- | :----------- | :------------------------------------------ |
| `mode`       | `'vertical' \| 'horizontal'` | `'vertical'` | 菜单排列方向                                |
| `groups`     | `readonly LuMenuGroup[]`     | `[]`         | 分组导航数据（包含可选 `title` 与 `items`） |
| `items`      | `readonly LuMenuItem[]`      | `[]`         | 扁平导航项数组（未传 `groups` 时生效）      |
| `activeHref` | `string`                     | `''`         | 自动比对高亮当前项的 `href`                 |
| `ariaLabel`  | `string`                     | `'导航菜单'` | 外层 `<nav>` 的无障碍标签                   |

## CSS Tokens

| Token                 | 默认值                  | 说明       |
| :-------------------- | :---------------------- | :--------- |
| `--lu-menu-font-size` | `13.5px`                | 菜单项字号 |
| `--lu-menu-radius`    | `var(--ui-radius, 4px)` | 菜单项圆角 |
