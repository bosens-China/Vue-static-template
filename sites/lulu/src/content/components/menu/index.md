---
name: LuMenu
slug: lu-menu
title: 导航菜单
category: 导航
order: 16
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuMenu.vue'
usageCode: '<LuMenu mode="vertical" :items="[{ label: ''快速开始'', href: ''../framework/docs/quick-start.html'' }]" active-href="../framework/docs/quick-start.html" />'
summary: '零 JS 垂直/水平导航菜单，支持分组标题、可折叠目录树（variant="tree" + collapsible）、条目计数、图标徽标、外链禁用态与 aria-current="page"。'
---

适用于文档站侧边栏、博客分类目录及官网顶部导航栏，输出标准 `<nav><ul><li>` 语义结构并自动标记 `aria-current="page"`（0 B JS）。开启 `variant="tree"` 与 `collapsible` 后可直接渲染原生 `<details>`/`<summary>` 可折叠二级目录树与缩进左侧导轨，同样保持 **0 B JS**。

## 代码演示

:::demo menu-vertical
title: 垂直分组侧边栏菜单
description: 支持 groups 分组标题、左侧选中指示条、图标、徽标、禁用项及外链新窗口跳转。
:::

:::demo menu-tree
title: 0 B JS 可折叠目录树（variant="tree" + collapsible）
description: 使用原生 <details> 实现分组展开/折叠与右侧条目计数，缩进左侧导轨配合无背景胶囊高亮指示条，适合文档站侧边栏。
:::

:::demo menu-horizontal
title: 水平顶栏导航菜单
description: 切换 mode="horizontal" 用于顶部导航，激活项呈现底部主色指示条，窄屏下自动支持横向滚动。
:::

## Props

| 名称          | 类型                         | 默认值       | 说明                                                                                      |
| :------------ | :--------------------------- | :----------- | :---------------------------------------------------------------------------------------- |
| `mode`        | `'vertical' \| 'horizontal'` | `'vertical'` | 菜单排列方向                                                                              |
| `variant`     | `'default' \| 'tree'`        | `'default'`  | 视觉变体：`'default'` 带悬停/激活底色胶囊，`'tree'` 为缩进导轨纯文字高亮文档树风格        |
| `collapsible` | `boolean`                    | `false`      | 垂直模式下将带 `title` 的分组渲染为原生 `<details>` 可折叠组（0 B JS）                    |
| `defaultOpen` | `boolean`                    | `true`       | 可折叠分组未显式指定 `group.open` 时的默认展开状态（含当前激活项的分组始终自动展开）      |
| `showCount`   | `boolean`                    | `false`      | 是否在分组标题右侧显示等宽条目计数（优先取 `group.count`，缺省时取 `group.items.length`） |
| `groups`      | `readonly LuMenuGroup[]`     | `[]`         | 分组导航数据（`{ title?, open?, count?, items }`）                                        |
| `items`       | `readonly LuMenuItem[]`      | `[]`         | 扁平导航项数组（未传 `groups` 时生效）                                                    |
| `activeHref`  | `string`                     | `''`         | 自动比对高亮当前项的 `href`                                                               |
| `ariaLabel`   | `string`                     | `'导航菜单'` | 外层 `<nav>` 的无障碍标签                                                                 |

> `LuMenuGroup` 支持按组配置 `open?: boolean`（显式覆盖 `defaultOpen` 展开态）与 `count?: number`（自定义右侧计数角标，例如分组含子分类统计时）。

## CSS Tokens

| Token                 | 默认值                  | 说明                                           |
| :-------------------- | :---------------------- | :--------------------------------------------- |
| `--lu-menu-font-size` | `14px`                  | 菜单项字号（`variant="tree"` 下默认 `13.5px`） |
| `--lu-menu-radius`    | `var(--ui-radius, 6px)` | 菜单项圆角                                     |
