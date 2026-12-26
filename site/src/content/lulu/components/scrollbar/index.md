---
name: LuScrollbar
slug: lu-scrollbar
title: 滚动条
category: 布局
order: 14
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuScrollbar.vue'
usageCode: '<LuScrollbar height="240px" size="thin"><div>可滚动列表内容</div></LuScrollbar>'
summary: '零 JS 现代极细自定义滚动条容器，自动跟随亮色与现代纯黑暗色令牌，原生保留浏览器滚轮与触控惯性。'
---

基于原生 CSS `scrollbar-width`、`scrollbar-color` 与 `::-webkit-scrollbar` 伪元素实现的滚动容器，零运行时脚本，完整保留系统滚轮与触控惯性，自动适配亮暗双色主题。

## 代码演示

:::demo scrollbar-basic
title: 纵向滚动、悬停显色与常驻模式
description: 默认悬停或区域聚焦时柔和浮现滑块，减少视觉干扰；传入 always 可常驻显示，size 支持 thin 与 md 两档宽度。
:::

:::demo scrollbar-horizontal
title: 横向滚动条（axis="x"）
description: 适用于横向卡片条、标签栏或宽表格外层容器，自动限制纵向溢出并保持触控板顺滑滚动。
:::

## Props

| 名称         | 类型                                     | 默认值      | 说明                                                                    |
| :----------- | :--------------------------------------- | :---------- | :---------------------------------------------------------------------- |
| `height`     | `string`                                 | `''`        | 容器固定高度（如 `'240px'`、`'100%'`）                                  |
| `maxHeight`  | `string`                                 | `''`        | 容器最大高度（内容超出时触发滚动）                                      |
| `axis`       | `'y' \| 'x' \| 'both'`                   | `'y'`       | 允许滚动的坐标轴方向                                                    |
| `size`       | `'thin' \| 'md'`                         | `'thin'`    | 滑块粗细（`thin` 跟随 `--ui-scrollbar-size` 默认 `6px`，`md` 为 `8px`） |
| `always`     | `boolean`                                | `false`     | 是否常驻显示滚动滑块（默认悬停或聚焦显色）                              |
| `overscroll` | `'auto' \| 'contain'`                    | `'contain'` | 滚动触底时是否阻止滚动链穿透至父页面                                    |
| `tag`        | `'div' \| 'nav' \| 'section' \| 'aside'` | `'div'`     | 渲染的语义化容器标签                                                    |
| `ariaLabel`  | `string`                                 | `''`        | 为 `nav` / `section` / `aside` 提供无障碍区域名称                       |

## Slots

| 插槽名     | 说明             |
| :--------- | :--------------- |
| `#default` | 滚动容器内部内容 |
