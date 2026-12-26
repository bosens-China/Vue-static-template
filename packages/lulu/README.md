# `@vue-static-template/lulu`

面向 [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)（Vue Static Template）打造的零 VDOM Vue 3.5 SFC 组件库，基于 LuLu UI (Edge) 视觉与交互语义重构，覆盖基础、布局、导航、表单、内容与文档、数据与营销、浮层和反馈 8 大分类。

静态组件于构建期擦除为 0 B JS，交互组件按需编译为细粒度原生 DOM 绑定，无需运行时虚拟 DOM 或原子化 CSS 框架。

- 在线文档：https://bosens-china.github.io/Vue-static-template/components/

## 安装

需要 `vite >= 8.4.0` 和 `vite-plugin-vue-static >= 0.23.0`（无需额外安装 `vue`）：

```bash
pnpm add @vue-static-template/lulu
```

## 快速上手

在布局入口引入一次设计令牌 `tokens.css`，页面内按子路径按需导入组件：

```vue
<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { showLightTip } from '@vue-static-template/lulu/utils/light-tip'

function notify() {
  showLightTip('已保存配置', 'success')
}
</script>

<template>
  <LuButton variant="primary" @click="notify">保存</LuButton>
</template>
```

## 主题切换与首屏防闪烁

内置默认 `auto` 三态主题组合式函数 `useTheme()` 与首屏防闪烁脚本 `buildThemeInitScript()`；若站点只需纯亮暗切换（不引入调色盘预设），可使用轻量的 `useColorMode()` 或零响应式 `utils/color-mode`：

```ts
import { useColorMode } from '@vue-static-template/lulu/composables/useColorMode'
import { buildColorModeInitScript } from '@vue-static-template/lulu/utils/color-mode'

const { mode, isDark, toggleMode, toggleDark } = useColorMode()
```

需要完整品牌预设与圆角动态调节时使用 `useTheme()`：

```ts
import { useTheme } from '@vue-static-template/lulu/composables/useTheme'

const { mode, isDark, toggleMode, selectPreset, resetTheme } = useTheme()
```

通过 Vite 插件 `transformIndexHtml` 在首屏渲染前同步主题状态：

```ts
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'

export function injectThemeInit() {
  return {
    name: 'lulu-theme-init',
    transformIndexHtml() {
      return [
        { tag: 'script', children: buildThemeInitScript(), injectTo: 'head-prepend' as const },
      ]
    },
  }
}
```

## 子路径导出

- `@vue-static-template/lulu/tokens.css`：三层设计令牌（`--ui-*` / `--lu-*`）
- `@vue-static-template/lulu/prose.css`：共享 Markdown 与 API 表格排版样式
- `@vue-static-template/lulu/Lu<Name>.vue`：全部组件独立子路径按需导出
- `@vue-static-template/lulu/composables/*`：`useTheme`、`useColorMode`、`useLightTip` 和 `useClipboard`
- `@vue-static-template/lulu/utils/*`：`color-mode`（零响应式轻量深浅色切换）、剪贴板、校验、表单规则、主题、目录、分页与图标等纯工具函数
- `@vue-static-template/lulu/types`：纯 TypeScript 公开类型入口

## License

[MIT](./LICENSE)
