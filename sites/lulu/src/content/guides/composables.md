---
slug: composables
title: 组合式函数与工具
group: 使用指南
order: 4
summary: 查阅 @vue-static-template/lulu 内置的 4 个组合式函数（useTheme、useColorMode、useClipboard、useLightTip）及按需导出的无框架 DOM 工具。
---

## 组合式函数一览

所有组合式函数均通过子路径按需导入，内部基于 `@vue-static-template/core/reactivity` 驱动，与框架共享单份轻量信号内核：

| 子路径                                               | 导出符号         | 适用场景                                                          |
| :--------------------------------------------------- | :--------------- | :---------------------------------------------------------------- |
| `@vue-static-template/lulu/composables/useTheme`     | `useTheme()`     | 亮/暗/跟随系统模式、内置品牌色预设、圆角与控件高度定制            |
| `@vue-static-template/lulu/composables/useColorMode` | `useColorMode()` | 仅需 `auto` / `light` / `dark` 切换时的轻量明暗控制               |
| `@vue-static-template/lulu/composables/useClipboard` | `useClipboard()` | 剪贴板复制、自动还原 `copied` 状态与旧环境降级                    |
| `@vue-static-template/lulu/composables/useLightTip`  | `useLightTip()`  | 在事件回调中命令式弹出顶部轻提示（`success` / `danger` / `info`） |

### 复制文本与轻提示组合示例

```vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { useClipboard } from '@vue-static-template/lulu/composables/useClipboard'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const { copied, copy } = useClipboard({ timeout: 1500 })
const tip = useLightTip()

async function handleCopy() {
  const ok = await copy('pnpm add @vue-static-template/lulu')
  tip.show(ok ? '安装命令已复制' : '复制失败', ok ? 'success' : 'danger')
}
</script>

<template>
  <LuButton variant="primary" @click="handleCopy">
    {{ copied ? '已复制' : '复制安装命令' }}
  </LuButton>
</template>
```

## 零响应式原生 DOM 工具（`./utils/*`）

若希望页面保持 **0 B 响应式内核**（仅使用原生 DOM 事件与编译期标量擦除），可直接按子路径导入工具函数：

| 子路径                    | 核心导出                                                               | 用途                                                         |
| :------------------------ | :--------------------------------------------------------------------- | :----------------------------------------------------------- |
| `./utils/color-mode`      | `buildColorModeInitScript()`、`bindColorModeToggle()`                  | `<head>` 防闪烁脚本与原生明暗切换按钮绑定                    |
| `./utils/theme`           | `buildThemeInitScript()`、`LU_THEME_PRESETS`、`buildThemeCssSnippet()` | 含品牌色预设恢复的防闪烁脚本与 CSS 变量代码生成              |
| `./utils/clipboard`       | `copyText()`                                                           | 无响应式依赖的一键复制函数                                   |
| `./utils/light-tip`       | `showLightTip()`                                                       | 命令式顶部轻提示（零组件挂载开销）                           |
| `./utils/icons`           | `LU_ICON_PATHS`、`defineIcon()`、`registerIcons()`                     | 内置图标路径表与自定义图标注册                               |
| `./utils/form-rules`      | `required()`、`minLength()`、`pattern()` 等                            | 声明式表单校验规则构建器，配合 [LuForm](./lu-form.html) 使用 |
| `./utils/standard-schema` | `fromStandardSchema()`                                                 | 接入 Zod、Valibot、ArkType 等 Standard Schema 校验器         |
| `./utils/prose`           | `bindProseEnhancements()`                                              | 为静态 Markdown 容器按需挂载代码复制与图片灯箱               |

更多通用浏览器存储、防抖节流与 DOM 观察器组合式函数，请参阅独立包 [Hooks 组合式函数](../hooks/index.html)。
