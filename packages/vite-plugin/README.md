# vite-plugin-vue-static

Vue Static Template 官方 Vite 插件，基于 `@vue-static-template/core` 将精简 Vue 3 SFC 编译为格式化可读的原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`），纯静态页面输出 0 B JS。

在线文档与游乐场：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/)

## 安装

```bash
pnpm add -D vite vite-plugin-vue-static unocss
```

如需在构建期使用内置的 `highlightCode()` 或 `renderMarkdown()`，按需补充安装可选依赖：

```bash
pnpm add -D shiki marked
```

## 配置 `vite.config.ts`

```ts
import path from 'node:path'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [UnoCSS(), vueStatic()],
})
```

在 `src/env.d.ts` 中引入全局宏类型声明：

```ts
/// <reference types="vite-plugin-vue-static/client" />
```

## 核心特性

- `src/pages/` 约定式多页路由、多层嵌套 `layout.vue`、`(group)/` 分组和 `[param].vue` + `.paths.{ts,js,json}` 批量渲染。
- 协同 `unocss/vite` 默认按 `unoStrategy: 'split'` 拆分共享与页面独占原子样式，并接入 Vite PostCSS 管线。
- 自动遵循 Vite `resolve.alias`，支持引入 `node_modules` 中符合规范的 `.vue` 源码组件包。
- 自动将浏览器端第三方 npm 依赖 Tree-shaking 拆至 `assets/js/vendor/<pkg>.js`。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
