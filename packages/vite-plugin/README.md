# vite-plugin-vue-static

Vue Static Template 官方 **Vite 8** 插件，基于 `@vue-static-template/core` 与 Vite 8（Rolldown + Oxc + Lightning CSS）将精简 Vue 3 SFC 编译为原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`）。HTML 与业务 JS 默认轻量排版可读、纯静态页面输出 0 B JS；全部 CSS 默认经 Lightning CSS 压缩（可经 `build.cssMinify: false` 关闭）。

如需脱离 Vite 在 Node.js 中编程式编译单个文件或源码（如邮件模板、自定义构建流水线），请使用独立包 `@vue-static-template/node`。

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
  build: {
    // 全部 CSS 默认经 Vite 8 原生 Lightning CSS 压缩；如需展开可读 CSS，设为 false 即可
    // cssMinify: false,
  },
  plugins: [UnoCSS(), vueStatic()],
})
```

在 `src/env.d.ts` 中引入全局宏类型声明：

```ts
/// <reference types="vite-plugin-vue-static/client" />
```

## 核心特性

- `src/pages/` 约定式多页路由、多层嵌套 `layout.vue`、`(group)/` 分组、`[param].vue` + `.paths.{ts,js,json}` 批量渲染，以及 `src/pages/*.ts` 文件端点与 `files` 虚拟文件。
- 全面接入 Vite 8（Rolldown + Oxc + Lightning CSS）管线：直接遵循 `build.target`、`build.cssMinify`（默认 `true` 压缩全部 CSS，设为 `false` 可输出展开可读 CSS）、PostCSS、`index.html` 全局样式（Tailwind v4 / 原生 CSS）、`unocss/vite` 以及任意用户 Vite 插件。
- 自动遵循 Vite `resolve.alias`，支持引入 `node_modules` 中符合规范的 `.vue` 源码组件包。
- 分层哈希（默认 `hash: 'external'`）：第三方依赖由 Rolldown 自动 Tree-shaking 并压缩拆至 `assets/js/vendor/<pkg>-[hash].js`，HTML 与业务 JS（`assets/js/pages/`、`assets/js/components/`）默认保持轻量排版可读，业务文件名清晰无哈希。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
