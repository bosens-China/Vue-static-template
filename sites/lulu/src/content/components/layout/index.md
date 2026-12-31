---
name: LuLayout
slug: lu-layout
title: 页面与版心布局
category: 布局
order: 8
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuLayout.vue'
usageCode: '<LuLayout sider-width="260px"><template #sider>侧边栏</template><main>主内容区</main></LuLayout>'
summary: '零 JS 页面骨架（LuLayout）与居中限宽版心容器（LuContainer）：未传入插槽自动折叠、窄屏响应堆叠，并提供五档版心预设与语义标签切换。'
---

`LuLayout` 提供经典的 Header + Sider + Main + Footer 四区域页面骨架：可选插槽在构建期基于 `$slots.*` 自动静态剪枝（未传入 `#header` / `#sider` / `#footer` 时不输出任何空包裹 DOM），侧边栏采用原生轻量滚动容器（默认悬停/聚焦时渐显细滚动条，且不受全局 `scrollbar-width: thin` 覆盖，不再强制引入 `LuScrollbar` 样式）；`LuContainer`（独立导出 `@vue-static-template/lulu/LuContainer.vue`）用于约束正文、专题页或官网区块的最大宽度并保持水平居中，移动端自动收敛左右安全内边距（均默认 **0 B JS**）。

## 代码演示

:::demo layout-shell
title: 经典顶部 + 侧边栏 + 主体 + 底栏布局（LuLayout）
description: 侧边栏内置原生轻量滚动容器，支持左/右侧栏切换、标准响应式断点与发丝分割线。
:::

:::demo container-sizes
title: 五档版心宽度预设（LuContainer）
description: 提供 sm (680px)、md (960px)、lg (1200px)、xl (1440px) 与 full (100%) 五档预设，适配文章阅读与宽屏展示。
:::

:::demo container-padding
title: 内边距规格与语义标签（LuContainer）
description: 通过 padding 控制左右留白，通过 as 渲染为 div、section、main 或 article 语义元素。
:::

## LuLayout Props

| 名称                   | 类型                   | 默认值       | 说明                                                                                                                                                                                                             |
| :--------------------- | :--------------------- | :----------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `siderWidth`           | `string`               | `'264px'`    | 桌面端侧边栏宽度                                                                                                                                                                                                 |
| `siderPosition`        | `'left' \| 'right'`    | `'left'`     | 侧边栏位于左侧或右侧                                                                                                                                                                                             |
| `headerOffset`         | `string`               | `'0px'`      | 吸顶侧边栏距离视口顶部的偏移量（如已有 `64px` 外部顶栏时传 `'64px'`）                                                                                                                                            |
| `maxWidth`             | `string`               | `''`         | 可选居中容器最大宽度（如 `'1440px'`）                                                                                                                                                                            |
| `minHeight`            | `string`               | `''`         | 容器最小高度（如 `'calc(100vh - 64px)'`）                                                                                                                                                                        |
| `stickyHeader`         | `boolean`              | `true`       | 是否开启顶部栏吸顶                                                                                                                                                                                               |
| `stickySider`          | `boolean`              | `true`       | 是否开启侧边栏吸顶                                                                                                                                                                                               |
| `bordered`             | `boolean`              | `true`       | 是否渲染区域之间的 `1px` 发丝分割线                                                                                                                                                                              |
| `mobileBreakpoint`     | `'sm' \| 'md' \| 'lg'` | `'lg'`       | 窄屏堆叠与隐藏侧边栏断点（`'sm'`: `640px`、`'md'`: `768px`、`'lg'`: `1024px`）                                                                                                                                   |
| `hideSiderOnMobile`    | `boolean`              | `false`      | 低于 `mobileBreakpoint`（默认 `<= 1024px`）时自动隐藏静态侧边栏，便于改为抽屉唤出                                                                                                                                |
| `siderAriaLabel`       | `string`               | `'侧边导航'` | 侧边栏 `<aside>` 的无障碍区域名称                                                                                                                                                                                |
| `siderPersistKey`      | `string`               | `''`         | 侧边栏跨页滚动记忆键名（非空时输出同步首帧前恢复脚本，监听 `scroll`、捕获阶段 `click` 与 `pagehide` 保存位置并自动跳过折叠 `<details>` 内的隐藏高亮项防误滚顶，同时固定侧栏 View Transition；为空时严格 0 B JS） |
| `headerTransitionName` | `string`               | `''`         | 顶栏自定义 `view-transition-name` 标识（非空时在多页跳转期间固定吸顶顶栏避免交叉淡入闪烁）                                                                                                                       |

> **站点级壳层建议**：多页文档站在短页与长页之间切换时，建议在应用全局 CSS 中添加 `html { scrollbar-gutter: stable; }`（保留滚动条槽位，避免版心水平抖动）。`LuLayout` 与 `tokens.css` 不强制注入全局 `html` 样式，便于宿主站点按需控制。

## LuLayout Slots

| 插槽名          | 说明                                                                                      |
| :-------------- | :---------------------------------------------------------------------------------------- |
| `#header`       | 顶部导航区域（未传入时构建期自动剪枝，不输出空 `<header>`）                               |
| `#sider-header` | 侧边栏顶部固定非滚动区（未传入时构建期自动剪枝）                                          |
| `#sider`        | 左侧或右侧边栏主体滚动区（原生轻量滚动条；与 `#sider-header` 均未传入时不输出 `<aside>`） |
| `#default`      | 主体内容区域                                                                              |
| `#footer`       | 底部页脚区域（未传入时构建期自动剪枝，不输出空 `<footer>`）                               |

## LuContainer Props

> 独立子路径导出：`@vue-static-template/lulu/LuContainer.vue`。

| 名称      | 类型                                        | 默认值  | 说明                   |
| :-------- | :------------------------------------------ | :------ | :--------------------- |
| `size`    | `'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'`    | `'lg'`  | 版心最大宽度档位       |
| `padding` | `'none' \| 'sm' \| 'md' \| 'lg'`            | `'md'`  | 水平内边距规格         |
| `as`      | `'div' \| 'section' \| 'main' \| 'article'` | `'div'` | 渲染的语义化 HTML 标签 |

## LuContainer Slots

| 插槽名     | 说明                     |
| :--------- | :----------------------- |
| `#default` | 居中限宽容器内的主体内容 |

## CSS Tokens

| Token                           | 默认值                       | 说明                                               |
| :------------------------------ | :--------------------------- | :------------------------------------------------- |
| `--lu-layout-header-bg`         | `var(--ui-page-bg, #ffffff)` | `LuLayout` 顶栏区域背景色                          |
| `--lu-layout-sider-bg`          | `var(--ui-light, #f7f9fa)`   | `LuLayout` 侧边栏区域背景色                        |
| `--lu-layout-footer-bg`         | `var(--ui-light, #f7f9fa)`   | `LuLayout` 页脚区域背景色                          |
| `--lu-container-max-width`      | `1200px`                     | 覆盖 `LuContainer` 最大宽度                        |
| `--lu-container-padding`        | `24px`                       | 覆盖桌面端水平内边距（`sm`: `16px`，`lg`: `32px`） |
| `--lu-container-padding-mobile` | `16px`                       | 移动端（`<= 640px`）安全水平内边距                 |
