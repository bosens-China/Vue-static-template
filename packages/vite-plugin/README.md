# vite-plugin-vue-static

Vue Static Template 官方 **Vite 8** 插件（仅维护 Vite 8 主线，要求 `vite >= 8.4.0`），基于 [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core) 和 Vite 8（Rolldown、Oxc 和 Lightning CSS）将精简 Vue 3 SFC 编译为原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`）。

HTML 和业务 JS（`assets/js/{pages,components,composables,utils}/`）默认保持轻量排版可读、纯静态页面输出 0 B JS；可安全擦除的局部标量交互保持 0 B 共享运行时，涉及 Object、Array、`Map`、`Set` 深层 `ref`、引用逃逸、`watch` 或外部 `useXxx` 组合式函数时自动切换单份惰性深层 `Proxy` 信号内核（Tree-shaking 后 `gzip` 约 3.7 KB）；全部 CSS 默认经 Lightning CSS 压缩（可设 `build.cssMinify: false` 展开）。如需脱离 Vite 在 Node.js 中编程式编译邮件或报表，请使用 [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)。

快速上手：[文档指南](https://bosens-china.github.io/Vue-static-template/docs/quick-start.html) · API 参考：[`vite-plugin-vue-static`](https://bosens-china.github.io/Vue-static-template/api/vite-plugin.html) · 在线游乐场：[Playground](https://bosens-china.github.io/Vue-static-template/playground/index.html)

## 安装

要求 `vite >= 8.4.0`（支持 `8.4+`、`8.5+` 等 Vite 8.x 版本）：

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
  plugins: [
    UnoCSS(),
    vueStatic({
      // strictProps: true, // [param].paths.* 漏传必填 Props 时由告警升级为报错中止
      // strictStatic: ['minimal-*.html', 'blog/**'], // 设为 true 或路径列表时，产出客户端 <script> 即报 [STRICT_STATIC_VIOLATION]
      // reportStatic: true, // 构建期输出每页客户端 JS 与共享内核的组件归因摘要
    }),
  ],
})
```

在 `src/env.d.ts` 中引入全局宏和静态资源类型声明（覆盖 `defineProps`、`defineEmits`、`defineSlots`、`*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和常见静态资源）：

```ts
/// <reference types="vite-plugin-vue-static/client" />
```

## 核心特性

- `src/pages/` 约定式多页路由、多层嵌套 `layout.vue`、`(group)/` 分组、`[param].vue` 加 `.paths.{ts,js,json}` 批量渲染（配套 `definePaths<Props, Params>()`）、构建期上下文 `usePage()`、类型安全相对/子路径链接 `href()` 与 `.vue-static/routes.d.ts` 自动生成、SEO 全局配置（`site` 和 `metaDefaults`）、`extensions?: ContentExtension[]`（搭配官方独立包 `@vue-static-template/markdown` 直接编写 `.md` 页面），以及 `src/pages/*.ts` 文件端点和 `files` 虚拟文件。
- 全面接入 Vite 8（Rolldown、Oxc 和 Lightning CSS）管线：直接遵循 `build.target`、`build.cssCodeSplit`、`build.cssMinify`、PostCSS、`index.html` 全局样式、`unocss/vite` 和任意用户 Vite 插件；多页 `cssCodeSplit: true`（默认）下按保序布局前缀分组提取 `assets/css/common-[hash].css`（多套布局组按序输出 `common-2-[hash].css` 等，独立无布局页直接输出单份 `assets/css/pages/<page>.css`，每页严格 `<= 2` 个 `<link>`）；自动重写 CSS 中的相对 `url(...)` 资源，并支持 `<script setup>` 共享 CSS 导入以及 `?raw`、`?url`、`?inline` 和图片、字体导入。
- 自动遵循 Vite `resolve.alias`，支持引入 `node_modules` 中遵循本框架零 VDOM SFC 子集的 `.vue` 源码组件包和 `.css` 样式包（不引入 `vue` 运行时包，也不兼容依赖 VDOM `h()` / 生命周期 / `<Teleport>` 的传统运行时 Vue UI 库）。
- 页面客户端 JS 归因与交付门禁：支持通过 `reportStatic: true` 追踪每页产出业务脚本与引入 `vendor/reactivity-[hash].js` 的 `页面 -> layout.vue -> 子组件` 链路及原因；支持通过 `strictStatic`（`true` 或路径匹配数组）强制守护页面与组件 0 B 编译客户端 JS（自动忽略非脚本 `<script type="speculationrules">` 及 `index.html` 壳层手写内联脚本，且 `vite build` 与 `vue-static check --full` 口径一致）；同时为 `[param].paths.*` 批量路由提供必填 Props 缺失校验（`[MISSING_REQUIRED_PROP]` 与 `strictProps: true`）。
- 分层哈希与可读业务命名（默认 `hash: 'external'`）：第三方依赖由 Rolldown 自动 Tree-shaking 并压缩拆至 `assets/js/vendor/<pkg>-[hash].js`；HTML、页面 CSS 和业务 JS（`assets/js/{pages,components,composables,utils}/`）默认保持轻量排版可读且零十六进制哈希，同名组件、共享样式和静态变体采用确定性目录前缀或顺序编号（`shared.css`、`shared-2.css`、`<dir>-<comp>.js` 和 `<comp>-2.js`），便于后端和 JSP 模板直接接入。
- `vite dev` 分级缓存失效与纯 CSS 热更新：修改 `.vue` 或 `.css` 时不重跑 `.paths.ts`，仅样式内容变化时原地刷新 `<link rel="stylesheet">` 且不触发 `full-reload`（生产构建 0 B 注入）。

## Vite 8 版本策略与原生能力

本插件仅维护 **Vite 8** 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等后续 8.x 版本），不保留面向旧版 Vite 的兜底分支，直接复用 6 项 Vite 8 原生能力：

1. **Rolldown `output.codeSplitting.groups` 和 `OutputChunk.imports`**：`generateBundle` 零二次解析生成 `<link rel="modulepreload">` 与裸副作用 `vendor` 预筛选。
2. **Vite 顶层原生 Oxc `parseSync` 和 `minify`**：无 reviver 快速获取 AST 与 `res.module` / `res.errors` 元数据，并压缩第三方 `vendor` 产物。
3. **Rolldown 原生 Hook Filters**：`load` 和 `transform` 通过 `filter: { id }` 在 Rust 侧短路过滤无关模块。
4. **`OutputChunk.viteMetadata.importedCss`**：自动收集外部 `.ts` 模块和第三方 `vendor` 导入的 CSS。
5. **Vite Environment API 单实例 `ModuleRunner`**：开发和构建期复用 `RunnableDevEnvironment.runner.import`，统一加载 `.paths.ts`、`.ts` 静态端点和静态数据模块。
6. **`preprocessCSS` 和 Lightning CSS**：原生遵循 `build.cssMinify`、`build.cssTarget` 和 `css.lightningcss`。

## 产物格式化（可选接入 Oxfmt）

HTML 和业务 JS 默认由零依赖内置轻量排版器整理（`format: true`）。如需 Prettier 兼容风格且接近 30 倍提速的产物格式化，可按需安装 `oxfmt` 并传入 `format` 回调：

```ts
import { format as oxfmt } from 'oxfmt'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      format: async (code, parser) => {
        const { code: formatted } = await oxfmt(`output.${parser}`, code, {
          semi: false,
          singleQuote: true,
        })
        return formatted
      },
    }),
  ],
})
```

## 诊断配置与 `vue-static check`

插件内置 `diagnostics.rules` 与 `onDiagnostic` 回调，可按规则码覆写策略告警级别（`'error' | 'warn' | 'off'`），错误与告警默认携带代码片段（`frame`）、修复建议（`hint`）与文档链接（`docsUrl`）。同时提供无需写入 `dist/` 的独立校验命令：

```bash
# 快速语法、外部宏、动态路由伴生文件与静态路由冲突检查
pnpm exec vue-static check

# 全量内存检查（含 .paths.*、必填 Props、strictStatic 和静态链接/资源校验）
pnpm exec vue-static check --full

# 全量 TypeScript 类型检查（零 vue 依赖覆盖 .ts 与 .vue 模板，并自动同步 routes.d.ts）
pnpm exec vue-static typecheck

# 串联 SFC 检查与 TypeScript 类型检查
pnpm exec vue-static check --full --typecheck

# 输出结构化 JSON（便于 CI 和 AI 编程助手自动修复）
pnpm exec vue-static check --full --format json
```

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
