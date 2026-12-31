# vite-plugin-vue-static

Vue Static Template 官方 **Vite 8** 插件（仅维护 Vite 8 主线，要求 `vite >= 8.4.0`），基于 [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core) 和 Vite 8（Rolldown、Oxc 和 Lightning CSS）将精简 Vue 3 SFC 编译为原生 HTML、CSS 和轻响应式 JS（Layout A：`assets/{css,js,images,fonts}/`）。

生产构建默认开启全量内容哈希（`hash: 'all'`）与压缩（`minifyHtml: true`、Vite 8 原生 `build.minify` 和 Lightning CSS `build.cssMinify: true`），纯静态页面输出 0 B JS；可安全擦除的局部标量交互保持 0 B 共享运行时，涉及 Object、Array、`Map`、`Set` 深层 `ref`、引用逃逸、`watch` 或外部 `useXxx` 组合式函数时自动切换单份惰性深层 `Proxy` 信号内核（Tree-shaking 后 `gzip` 约 3.7 KB）。如需输出非压缩、零哈希的可读产物，可通过关闭 `build.minify` / `build.cssMinify` / `minifyHtml` 并设置 `hash: 'external' | 'none'` 切换。如需脱离 Vite 在 Node.js 中编程式编译邮件或报表，请使用 [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)。

快速上手：[文档指南](https://bosens-china.github.io/Vue-static-template/framework/docs/quick-start.html) · API 参考：[`vite-plugin-vue-static`](https://bosens-china.github.io/Vue-static-template/framework/api/vite-plugin.html) · 在线游乐场：[Playground](https://bosens-china.github.io/Vue-static-template/framework/playground/)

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
    // 默认遵循 Vite 8 原生压缩；如需输出非压缩可读产物，取消下方注释：
    // minify: false,
    // cssMinify: false,
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      // hash: 'external', // 默认 'all' 全量哈希；设为 'external' 或 'none' 输出可读文件名
      // minifyHtml: false, // 默认 true 压缩生产 HTML；设为 false 输出排版可读 HTML
      // strictProps: true, // [param].paths.* 漏传必填 Props 时由告警升级为报错中止
      // strictStatic: ['minimal-*.html', 'blog/**'], // 设为 true 或路径列表时，产出客户端 <script> 即报 [STRICT_STATIC_VIOLATION]
      // reportStatic: true, // 构建期输出每页客户端 JS 与共享内核的组件归因摘要
      // imageDimensions: true, // 自动为本地静态 <img>（.vue 与 Markdown）补齐整数 width/height
      // timings: true, // 构建末段打印阶段耗时表（也可用 VUE_STATIC_TIMINGS=1）
    }),
  ],
})
```

在 `src/env.d.ts` 中引入全局宏和静态资源类型声明（覆盖 `defineProps`、`defineEmits`、`defineSlots`、`defineModel`、`*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和常见静态资源）：

```ts
/// <reference types="vite-plugin-vue-static/client" />
```

## 核心特性

- **路由与内容扩展**：支持 `src/pages/` 约定路由、嵌套 `layout.vue`、`(group)/` 分组、`[param].vue` 搭配 `.paths.{ts,js,json}` 批量渲染、`src/pages/*.ts` 文件端点和 `files` 虚拟文件。同时提供 `usePage()`、`href()`（自动生成 `.vue-static/routes.d.ts`）、`site` / `metaDefaults` SEO 配置，以及通过 `extensions` 接入 `@vue-static-template/markdown`。
- **Vite 8 原生管线**：遵循 `build.target`、`build.cssCodeSplit`、`build.cssMinify`、PostCSS、`unocss/vite` 和任意用户插件。默认 `cssCodeSplit: true` 下，多页站点按布局前缀分组提取 `assets/css/common-[hash].css` 并合并各页剩余样式至 `pages/<page>.css`，每页保持 1～2 个 `<link>`；支持 `<script setup>` 共享 CSS 导入及相对 `url(...)` 资源重写。
- **零 VDOM 组件库与延迟水合**：遵循 Vite `resolve.alias`，支持 `node_modules` 中的零 VDOM `.vue` 源码组件库和 `.css` 样式包（不引入 `vue` 运行时，不兼容依赖 `h()`、生命周期或 `<Teleport>` 的传统运行时 Vue UI 库）。首屏外重组件支持 `defineAsyncComponent` 配合 `hydrateOn*` 按时机激活。
- **归因报告与交付门禁**：`reportStatic: true` 追踪每页客户端 JS 与共享内核的组件归因链路；`strictStatic` 强制守护全站或指定页面 0 B 编译脚本；`strictProps: true` 在批量路由漏传必填 Props 时报错中止；`imageDimensions: true` 可选自动为本地静态 `<img>` 补齐整数 `width`/`height`（配按需开启的 `MISSING_IMAGE_DIMENSIONS` / `OVERSIZED_IMAGE_DIMENSIONS` 规则）；`timings: true`（或 `VUE_STATIC_TIMINGS=1`）输出构建阶段耗时。
- **默认生产哈希与按需可读命名**：默认 `hash: 'all'` 对全部 CSS、JS 与媒体加内容哈希并压缩交付；需要后端或 JSP 模板直接维护时，可设 `hash: 'external' | 'none'` 配合 `minifyHtml: false` 与 `build: { minify: false, cssMinify: false }` 输出零哈希、1:1 分块（`assets/js/{pages,components,composables,utils}/`）的排版可读产物。
- **开发热更新与诊断面板**：`vite dev` 支持分级缓存失效、纯 CSS 原地热更新（无 `full-reload`）和结构化 `checkSfc()` 错误遮罩层；内置零依赖编译面板 `/__vue-static/`（生产构建 0 B 注入），并提供 `vite-plugin-vue-static/oxlint` 规则拦截外部误导入编译期宏与 `vite-plugin-vue-static/tools` 编程式工具入口（`checkSite` 和 `inspectSite`）。
- **TypeScript 7.1 Content Mapper**：内置 `typescript.contentMapper`，在 `tsconfig.json` 配置 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 后，无需安装 `vue` 或 Volar 即可用原生 `tsc --noEmit --runExternalCode` 检查 `.vue` 模板、外部零 VDOM `.vue` 组件库与泛型组件；保留磁盘上已有的 `.vue-static/routes.d.ts`，冷启动时在内存中自动注入 `VueStaticInferredRouteMap`，并在 `tsc --watch` 与编辑器 LSP 中实时更新。

## Vite 8 版本策略与原生能力

本插件仅维护 **Vite 8** 主线（`peerDependencies: { "vite": "^8.4.0" }`，兼容 `8.4+`、`8.5+` 等后续 8.x 版本），不保留面向旧版 Vite 的兜底分支，直接复用 6 项 Vite 8 原生能力：

1. **Rolldown `output.codeSplitting.groups` 和 `OutputChunk.imports`**：`generateBundle` 零二次解析生成 `<link rel="modulepreload">` 与裸副作用 `vendor` 预筛选。
2. **Vite 顶层原生 Oxc `parseSync` 和 `minify`**：无 reviver 快速获取 AST 与 `res.module` / `res.errors` 元数据，并压缩第三方 `vendor` 产物。
3. **Rolldown 原生 Hook Filters**：`load` 和 `transform` 通过 `filter: { id }` 在 Rust 侧短路过滤无关模块。
4. **`OutputChunk.viteMetadata.importedCss`**：自动收集外部 `.ts` 模块和第三方 `vendor` 导入的 CSS。
5. **Vite Environment API 单实例 `ModuleRunner`**：开发和构建期复用 `RunnableDevEnvironment.runner.import`，统一加载 `.paths.ts`、`.ts` 静态端点和静态数据模块。
6. **`preprocessCSS` 和 Lightning CSS**：原生遵循 `build.cssMinify`、`build.cssTarget` 和 `css.lightningcss`。

## 产物格式化（可选接入 Oxfmt）

关闭对应压缩选项（`minifyHtml: false`、`build: { minify: false, cssMinify: false }`）时，产物默认由零依赖内置轻量排版器整理（`format: true`）。如需接入 Oxfmt 自定义产物风格，可按需安装 `oxfmt` 并传入 `format` 回调：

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

## 诊断配置、`vue-static` CLI 与原生 TypeScript 类型检查

插件内置 `diagnostics.rules`（含 `UNKNOWN_DIAGNOSTIC_RULE` 拼写校验并支持 `ContentExtension.diagnosticCodes`）与 `onDiagnostic` 回调，可按规则码覆写策略告警级别（`'error' | 'warn' | 'off'`），错误与告警默认携带代码片段（`frame`）、修复建议（`hint`）与文档链接（`docsUrl`）。

`vue-static` CLI 仅保留 `check` 和 `inspect` 两个子命令（项目缺少 Vite 配置或未注册 `vueStatic()` 时报 `MISSING_VUE_STATIC_PLUGIN`；开启 `--format json` 时所有日志自动重定向至 `stderr`，保证 `stdout` 为纯净 JSON）：

```bash
# 快速语法、外部宏、动态路由伴生文件与静态路由冲突检查
pnpm exec vue-static check

# 全量内存检查（含 .paths.*、必填 Props、strictStatic 和静态链接/资源校验）
pnpm exec vue-static check --full

# 输出结构化 JSON（便于 CI 和 AI 编程助手自动修复）
pnpm exec vue-static check --full --format json

# 监听文件变更并持续校验（--full --watch 同步监听受支持的图片扩展名，Ctrl+C 退出）
pnpm exec vue-static check --full --watch

# 原生 TypeScript 7.1 全量类型检查（需在 tsconfig.json 配置 contentMappers，零 vue/Volar 依赖）
pnpm exec tsc --noEmit --runExternalCode

# 查看各页面估算体积与组件响应式档位归因（默认精简输出；--verbose 恢复完整源码、产物与 usedFiles）
pnpm exec vue-static inspect
pnpm exec vue-static inspect --verbose --format json

# 输出阶段耗时表（check --full 和 inspect 均支持，兼容 --format json）
pnpm exec vue-static check --full --timings
pnpm exec vue-static inspect --timings
```

编程式调用推荐从独立子入口 `vite-plugin-vue-static/tools` 导入 `checkSite()` 和 `inspectSite({ includeCode? })`。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
