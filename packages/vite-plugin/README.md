# vite-plugin-vue-static

Vue Static Template 官方 **Vite 8** 插件，基于 [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core) 和 Vite 8（Rolldown、Oxc 和 Lightning CSS）将精简 Vue 3 SFC 编译为原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`）。

HTML 和业务 JS 默认轻量排版可读、纯静态页面输出 0 B JS；全部 CSS 默认经 Lightning CSS 压缩（可设 `build.cssMinify: false` 展开）。如需脱离 Vite 在 Node.js 中编程式编译邮件或报表，请使用 [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)。

快速上手：[文档指南](https://bosens-china.github.io/Vue-static-template/docs/quick-start.html) · API 参考：[`vite-plugin-vue-static`](https://bosens-china.github.io/Vue-static-template/api/vite-plugin.html) · 在线游乐场：[Playground](https://bosens-china.github.io/Vue-static-template/playground/index.html)

## 安装

```bash
pnpm add -D vite vite-plugin-vue-static unocss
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

在 `src/env.d.ts` 中引入全局宏和静态资源类型声明（覆盖 `defineProps`、`defineEmits`、`defineSlots`、`*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和常见静态资源）：

```ts
/// <reference types="vite-plugin-vue-static/client" />
```

## 核心特性

- `src/pages/` 约定式多页路由、多层嵌套 `layout.vue`、`(group)/` 分组、`[param].vue` 加 `.paths.{ts,js,json}` 批量渲染，以及 `src/pages/*.ts` 文件端点和 `files` 虚拟文件。
- 全面接入 Vite 8（Rolldown、Oxc 和 Lightning CSS）管线：直接遵循 `build.target`、`build.cssMinify`、PostCSS、`index.html` 全局样式、`unocss/vite` 和任意用户 Vite 插件；自动重写 CSS 中的相对 `url(...)` 资源，并支持 `<script setup>` 共享 CSS 导入（`assets/css/shared/`）以及 `?raw`、`?url`、`?inline` 和图片、字体导入。
- 自动遵循 Vite `resolve.alias`，支持引入 `node_modules` 中符合规范的 `.vue` 源码组件包和 `.css` 样式包。
- 分层哈希（默认 `hash: 'external'`）：第三方依赖由 Rolldown 自动 Tree-shaking 并压缩拆至 `assets/js/vendor/<pkg>-[hash].js`，HTML 和业务 JS（`assets/js/pages/`、`assets/js/components/`、`assets/js/composables/` 和 `assets/js/utils/`）默认保持轻量排版可读，文件名清晰无哈希。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
