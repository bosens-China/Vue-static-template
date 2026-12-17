# @vue-static-template/core

面向静态出包（SSG）和离线 HTML 渲染的 Vue 3 单文件组件编译内核，无虚拟 DOM（VDOM）与客户端水合注释，默认输出可读的原生 HTML、CSS 和轻响应式 JS。

在线文档与游乐场：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/)

## 安装

```bash
pnpm add @vue-static-template/core
```

## 适用场景与入口

- **`@vue-static-template/core`（Node.js 入口）**：
  - `renderHtmlDocument()` / `createNodeResolver()`：适合邮件 HTML 模板、报表/合同导出和离线脚本批量渲染，默认自动内联 CSS 并产出完整 HTML 文档。
  - `compilePage()` / `compileSfc()`：面向构建工具插件或自定义渲染管线的底层编译 API。
- **`@vue-static-template/core/browser`（浏览器安全入口）**：
  - 零 `node:*` 依赖，提供 `compileSfcBrowser()` 和 `compilePageBrowser()`，适用于在线游乐场与边缘环境。
- **`@vue-static-template/core/client`（全局宏类型声明）**：
  - 在 `env.d.ts` 中添加 `/// <reference types="@vue-static-template/core/client" />` 即可获得 Volar 与 TypeScript 提示。

## 快速示例：Node.js 渲染邮件 HTML 模板

```ts
import { renderHtmlDocument } from '@vue-static-template/core'

const { html } = await renderHtmlDocument({
  rootDir: process.cwd(),
  entryFile: 'emails/welcome.vue',
  props: {
    userName: '小明',
    verifyUrl: 'https://example.com/verify?token=abc',
  },
})
```

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
