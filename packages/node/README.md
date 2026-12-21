# @vue-static-template/node

面向 Node.js 的独立编程式 Vue 3 静态编译器。零 Vite 依赖、纯内存编译不强制落盘，原生支持 `.ts`、`.mts` 和 `.json` 静态数据导入、`<script setup>` 共享 CSS 与静态资源导入、灵活的 HTML 文档壳组装以及属性和标签注入，并输出标准裸 ESM 模块规范。

文档指南：[Node.js 编程式编译](https://bosens-china.github.io/Vue-static-template/docs/node-compiler.html) · API 参考：[`@vue-static-template/node`](https://bosens-china.github.io/Vue-static-template/api/node.html)

> 若需要构建完整的单页或多页 Web 静态站点（路由、UnoCSS、Rolldown 拆包和热更新），请使用 [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)。

## 安装

```bash
pnpm add @vue-static-template/node
```

## 核心能力

- **`compileFile(entryFile, options?)`**：编译磁盘上的 `.vue` 文件（支持嵌套组件、布局、`.ts` 和 `.json` 静态数据、副作用 CSS、静态资源、`resolveAssetUrl` 自定义资源 URL 映射和 `?raw` / `?url` / `?inline` 导入，以及 `node_modules` 中的零 VDOM `.vue` 和 `.css` 包），返回纯内存产物对象 `NodeCompileResult`（含 `warnings` 编译期非致命诊断）。
- **`compileSource(source, options?)`**：直接编译内存中的 `.vue` 字符串，仍可相对于 `rootDir` 解析本地组件和静态数据导入。
- **入口必填 Props 诊断（`[MISSING_REQUIRED_PROP]` 与 `strictProps`）**：自动分析入口模板 `defineProps`（支持内联类型、本地或跨文件导入/重导出的接口、联合与交叉类型及解构默认值），将 `0`、`false`、`""` 和 `null` 视为已有效传参，仅对键缺失或 `undefined` 发出 `[MISSING_REQUIRED_PROP]` 告警（写入 `result.warnings` 并回调 `onWarn`）；批量邮件或报表任务可配置 `strictProps: true` 直接抛出 `VueStaticCompileError` 中止流水线。
- **`createCompiler(options?)`**：创建可复用的编译器实例，内置磁盘文件、静态数据模块和 `CompilePageCache`（复用 SFC AST、脚本分析和作用域样式编译结果），提供 `compile()`、`compileSource()` 和 `clearCache()`，适合批量渲染邮件、报表和自定义静态生成脚本（常规批处理复用实例时静态 `.ts` 模块内存零增长；切勿在 7×24 常驻 HTTP 服务中按请求调用 `clearCache()`）。
- **`createNodeResolver(options?)`**：内置 Node.js 解析器，支持 `.vue`、`.css`、静态资源、`.ts`、`.mts`、`.mjs`、`.js`、`.cjs`、`.json`、自定义 `alias`、`resolveAssetUrl`、默认 `@/` 别名和 `node_modules` 包（含 `"style"` 导出条件）。
- **`injectHtmlShell(shellHtml, params)`**：灵活组装 HTML5 文档壳，支持 `definePageMeta` 合并（含 `canonical` 和 `links`）、`htmlAttrs`、`head` 和 `body` 注入（`attrs`、`metas`、`links`、`styles`、`scripts`、`tags` 以及 `prepend` 和 `append` 位置控制）。
- **标准裸 ESM 产物**：默认保留裸包名（如 `import { debounce } from 'lodash-es'`），可搭配浏览器 `<script type="importmap">` 或交给 `tsdown`、`Rolldown`、`esbuild` 和 `Vite` 二次打包，也支持通过 `resolveImport` 自定义映射。
- **子路径入口**：提供 `@vue-static-template/node/client`（在 `env.d.ts` 中通过 `/// <reference types="@vue-static-template/node/client" />` 补齐全局宏、`*.vue`、`*.css` 和静态资源类型）与 `@vue-static-template/node/reactivity`（零依赖惰性深层 `Proxy` 轻响应式原语，含 `ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`effect` 和 `nextTick`）。

## 快速示例

### 1. 默认模式：输出纯 HTML 片段和内存产物映射

```ts
import { compileFile } from '@vue-static-template/node'

const result = await compileFile('src/Card.vue', {
  rootDir: process.cwd(),
  props: { title: 'Hello' },
  // 可选：将图片、字体和 ?url 资源映射为 CDN 或自定义路径（未传时默认内联为 Data URI）
  // resolveAssetUrl: (filePath) => `/static/${path.basename(filePath)}`,
})

console.log(result.html) // 纯 HTML 片段（无 <!doctype html>）
console.log(Object.keys(result.files)) // ['assets/css/pages/index.css', ...]
if (result.warnings?.length) {
  console.warn(result.warnings) // 编译期非致命告警
}
```

### 2. 完整 HTML 文档和邮件内联样式

```ts
import { compileFile } from '@vue-static-template/node'

const { html } = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  alias: { '#ui': 'emails/components' },
  props: { userName: '小明', verifyUrl: 'https://example.com/verify' },
  strictProps: true, // 漏传必填字段时直接抛出 VueStaticCompileError (MISSING_REQUIRED_PROP)
  template: true,
  inlineCss: true,
  htmlAttrs: { class: 'mail-root' },
  head: {
    metas: [{ name: 'x-apple-disable-message-reformatting', content: '' }],
  },
})
```

### 3. 批量编译和缓存复用

```ts
import { createCompiler } from '@vue-static-template/node'

const compiler = createCompiler({
  rootDir: process.cwd(),
  template: './index.html',
  resolveImport: (pkg) => `https://esm.sh/${pkg}`,
})

const pageA = await compiler.compile('pages/a.vue', { props: { name: 'A' } })
const pageB = await compiler.compile('pages/b.vue', { props: { name: 'B' } })
compiler.clearCache()
```

> **常驻进程缓存边界**：本包通过 Node.js 原生 ESM `import(data:...)` 执行 `.ts` 和 `.mts` 静态数据模块，并在调用 `clearCache()` 或单次无缓存 `compileFile()` 时递增版本戳。常规批处理复用 `createCompiler()`（不按请求调用 `clearCache()`）共享同一模块条目，内存零增长；CLI 构建与低频开发、测试重载也不受影响。请勿在 7×24 常驻 HTTP 服务进程中按请求调用 `clearCache()`（或对含 `.ts` 静态数据模块的模板按请求调用无缓存 `compileFile()`），因为 V8 进程级 ESM `ModuleMap` 无法驱逐旧 URL，内存会随重载次数增长。若常驻服务确需周期性热重载 `.ts` 数据模块，请将编译放入可定期回收的 `node:worker_threads` 工作线程中执行。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
