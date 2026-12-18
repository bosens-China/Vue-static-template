# @vue-static-template/core

面向静态出包（SSG）的纯 Vue 3 单文件组件编译内核，零虚拟 DOM（VDOM）与客户端水合注释，不绑定文件系统和 HTML 文档壳组装，默认输出可读的原生 HTML、CSS 和轻响应式 JS。

在线文档与游乐场：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/)

## 安装

```bash
pnpm add @vue-static-template/core
```

> 若希望在 Node.js 中直接编译本地 `.vue` 文件、加载 `.ts`/`.json` 静态数据、组装完整 HTML 文档或渲染邮件/报表模板，请使用 [`@vue-static-template/node`](../node/README.md)；构建多页站点请使用 [`vite-plugin-vue-static`](../vite-plugin/README.md)。

## 适用场景与入口

- **`@vue-static-template/core`（Node.js 入口）**：
  - `compileSfc()` / `compilePage()`：面向构建工具插件、自定义渲染管线和上层封装的纯编译 API。
  - `formatCode()`、`nodeRuntime`、`VueStaticCompileError`：提供轻量排版器、Node.js 编译运行时和编译诊断错误类型。
- **`@vue-static-template/core/browser`（浏览器安全入口）**：
  - 零 `node:*` 依赖，提供 `compileSfcBrowser()`、`compilePageBrowser()` 和 `browserRuntime`，适用于在线游乐场与边缘环境。
- **`@vue-static-template/core/client`（全局宏类型声明）**：
  - 在 `env.d.ts` 中添加 `/// <reference types="@vue-static-template/core/client" />` 即可获得 Volar 与 TypeScript 提示。

## 快速示例：纯内核编译单个 SFC

```ts
import { compileSfc } from '@vue-static-template/core'

const result = await compileSfc(
  `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <h1>{{ title }}</h1>
</template>`,
  'Hello.vue',
  { props: { title: 'Hello Vue Static' } },
)

console.log(result.html)
```

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
