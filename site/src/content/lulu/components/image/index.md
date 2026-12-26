---
name: LuImage
slug: lu-image
title: 图片与灯箱
category: 内容与文档
order: 30
tier: 默认 0 B JS（可按需增强）
importPath: '@vue-static-template/lulu/LuImage.vue'
usageCode: '<LuImage src="/cover.png" alt="封面" aspect-ratio="16/9" preview />'
summary: '响应式图片与图注容器，支持宽高比裁剪、圆角与按需启用的原生 dialog Top Layer 灯箱预览。'
---

用于展示文章配图、封面图与案例截图。`preview=false`（默认）时编译为 **0 B JS** 纯静态语义 `<figure>`；开启 `preview` 后点击图片弹出原生 `<dialog>` 高清灯箱，支持 `Esc`、点击遮罩与关闭按钮关闭，并支持**鼠标滚轮缩放**（`50%`–`400%`）。

## 代码演示

:::demo basic
title: 宽高比、填充模式与图注
description: 支持 16/9、4/3、1/1、auto 与自定义 CSS aspect-ratio，以及 cover / contain 裁剪模式。
:::

:::demo preview
title: 原生灯箱预览
description: 开启 preview 后可点击或通过键盘回车触发放大预览；灯箱内滚轮上滑放大、下滑缩小，双击切换 200% / 100%，放大后可拖拽平移。
:::

## 灯箱缩放

- **滚轮缩放**：向上滚动放大、向下滚动缩小，缩放范围 `50%`–`400%`，按滚动量平滑步进，并阻止背景页面滚动。
- **底部工具条**：缩小、当前百分比、放大与 `1:1` 重置按钮；也可使用键盘 `+` / `-` / `0`。
- **双击图片**：在 `200%` 与 `100%` 之间切换；放大后按住图片可拖拽平移。
- 每次打开与关闭灯箱都会自动重置为 `100%`。缩放逻辑仅在 `preview` 开启时随灯箱加载，`preview=false` 时仍为 **0 B JS**。

## Props

| 名称          | 类型                                                  | 默认值    | 说明                                   |
| :------------ | :---------------------------------------------------- | :-------- | :------------------------------------- |
| `src`         | `string`                                              | —         | 图片地址（必填）                       |
| `alt`         | `string`                                              | `''`      | 图片替代文本（无障碍与灯箱回退图注）   |
| `caption`     | `string`                                              | `''`      | 底部图注文本                           |
| `aspectRatio` | `'16/9' \| '4/3' \| '1/1' \| 'auto' \| (string & {})` | `'auto'`  | 容器宽高比                             |
| `fit`         | `'cover' \| 'contain'`                                | `'cover'` | 图片 `object-fit` 裁剪策略             |
| `radius`      | `string`                                              | `''`      | 自定义圆角（覆盖 `--lu-image-radius`） |
| `width`       | `string`                                              | `''`      | 容器宽度（如 `'420px'`）               |
| `height`      | `string`                                              | `''`      | 图片框高度                             |
| `loading`     | `'lazy' \| 'eager'`                                   | `'lazy'`  | 原生图片加载策略                       |
| `preview`     | `boolean`                                             | `false`   | 是否开启点击放大灯箱预览               |

## CSS Tokens

| 名称                | 默认值                              | 说明             |
| :------------------ | :---------------------------------- | :--------------- |
| `--lu-image-radius` | `calc(var(--ui-radius, 4px) + 2px)` | 图片框与灯箱圆角 |
| `--lu-image-border` | `var(--ui-light-border, #ededef)`   | 图片框边框色     |
