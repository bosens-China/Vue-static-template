---
slug: icons
title: 图标与自定义 SVG
group: 使用指南
order: 3
summary: 使用 LuIcon 按需静态内联 55+ 内置线性图标，并通过 defineIcon()、registerIcons() 或默认插槽扩展自定义 SVG。
---

## 编译期按需内联

`LuIcon` 与 `@vue-static-template/lulu/utils/icons` 采用编译期静态求值：页面中实际引用的图标会直接内联为原生 `<svg><path /></svg>`，未使用的图标路径不会进入 HTML 或任何客户端脚本（**严格 0 B JS**）。

```vue
<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuIcon name="zap" :size="18" />
  <LuButton variant="primary" icon="check">保存配置</LuButton>
</template>
```

完整的内置图标画廊、尺寸与语义色彩演示见 [LuIcon 图标组件](./lu-icon.html)。

## 单文件自定义图标：`defineIcon()`

项目私有图标可直接通过 `defineIcon(paths, viewBox?, filled?)` 声明 `LuIconDefinition` 对象，并传入 `LuIcon` 的 `:icon` 属性；若为实心品牌图标（与内置 `github` 同类），传入第三个参数 `true`（即 `filled: true`）即可自动切换为 `fill="currentColor"` 且关闭描边：

```ts
import { defineIcon } from '@vue-static-template/lulu/utils/icons'

export const RocketIcon = defineIcon([
  'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2',
  'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2',
])

// 实心品牌图标：自动使用 fill="currentColor" 并省略描边
export const BrandMarkIcon = defineIcon('M12 2L2 20h20L12 2Z', '0 0 24 24', true)
```

```vue
<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { BrandMarkIcon, RocketIcon } from './icons'
</script>

<template>
  <LuIcon :icon="RocketIcon" :size="20" label="发布" />
  <LuIcon :icon="BrandMarkIcon" :size="20" label="品牌标识" />
</template>
```

## 全局注册与类型补全：`registerIcons()`

若多个组件（如 `LuButton`、`LuMenu`、`LuAlert`）需通过 `icon="brand-logo"` 名称复用自定义图标，可在入口模块注册并扩展 `LuCustomIconRegistry`：

```ts
import { registerIcons } from '@vue-static-template/lulu/utils/icons'

registerIcons({
  'brand-logo': ['M4 12h16M12 4v16'],
})

declare module '@vue-static-template/lulu/utils/icons' {
  interface LuCustomIconRegistry {
    'brand-logo': true
  }
}
```

## 默认插槽透传原生 SVG

需要多色填充或非 `24×24` `viewBox` 时，直接通过默认插槽传入原生 `<svg>`：

```vue
<LuIcon :size="20" label="状态点">
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="8" r="5" />
  </svg>
</LuIcon>
```
