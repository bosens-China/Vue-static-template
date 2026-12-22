# @vue-static-template/core

面向静态出包（SSG）的纯 Vue 3.5 单文件组件编译内核。无虚拟 DOM（VDOM）和水合注释，不绑定文件系统和 HTML 文档壳组装，默认输出人类可读的原生 HTML、CSS 和细粒度轻响应式 JS（自动消歧作用域标识符、分离动态 `v-if` 分支切换与局部更新、支持带 `:key` 动态 `v-for` 真实 DOM 节点复用及无状态子组件动态块内联）。

文档指南：[编译内核和浏览器编译](https://bosens-china.github.io/Vue-static-template/docs/core-and-browser.html) · API 参考：[`@vue-static-template/core`](https://bosens-china.github.io/Vue-static-template/api/core.html) · 在线游乐场：[Playground](https://bosens-china.github.io/Vue-static-template/playground/index.html)

## 安装

```bash
pnpm add @vue-static-template/core
```

> 若希望在 Node.js 中直接编译本地 `.vue` 文件、加载 `.ts` 和 `.json` 静态数据、组装完整 HTML 文档或渲染邮件和报表模板，请使用 [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)；构建多页站点请使用 [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)。

## 适用场景和入口

- **`@vue-static-template/core`（Node.js 入口）**：
  - `compileSfc()`、`compilePage()`、`checkSfc()` 和 `validateSfc()`：面向构建工具插件、自定义渲染管线和上层封装的纯编译与非抛出多错误诊断 API。
  - `createCompilePageCache()` 和 `createComponentIdentityRegistry()`：提供跨页编译缓存和组件身份去重注册表。
  - `resolvePageHref()` 和 `buildBrowserHrefHelperCode()`：纯路由链接解析引擎（支持 `cleanUrls`、`rootPrefix`、显式 `base` 和索引路由）。
  - `analyzeEntryRequiredProps()`、`findMissingRequiredProps()` 和 `validateEntryRequiredProps()`：基于 `defineProps`（含导入/重导出接口、联合与交叉类型及解构默认值）提取并校验入口必填 Props。
  - `formatCode()`、`nodeRuntime` 和 `VueStaticCompileError`：提供轻量排版器、Node.js 编译运行时和编译诊断错误类型。
- **`@vue-static-template/core/browser`（浏览器安全入口）**：
  - 零 `node:*` 和原生二进制依赖，提供 `compileSfcBrowser()`、`compilePageBrowser()`、`checkSfc()` 和 `browserRuntime`，适用于在线游乐场和边缘环境。
- **`@vue-static-template/core/reactivity`（惰性深层 `Proxy` 轻信号运行时）**：
  - 零外部依赖的轻响应式内核，导出 `ref`（支持普通 Object、Array、`Map` 和 `Set` 惰性深层追踪）、`shallowRef`（跳过深层代理）、`computed`（含两层异常恢复）、`watch`（支持 `deep: boolean | number`、`flush: 'post' | 'sync'` 和默认微任务批处理）、`watchEffect`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`，供未擦除组件与 `useXxx` 组合式函数在浏览器和单元测试中共用单份实例。
- **`@vue-static-template/core/dom`（按需共享 DOM 辅助运行时）**：
  - 零外部依赖的轻量 DOM 复用辅助模块（导出 `reconcileKeyed`），供带 `:key` 的动态 `v-for` 列表按需共享单份压缩 chunk，避免多组件重复内联；未使用的页面保持 0 B 影响。
- **`@vue-static-template/core/client`（全局宏与资源类型声明）**：
  - 在 `env.d.ts` 中添加 `/// <reference types="@vue-static-template/core/client" />`，即可补齐 Vue 全局宏、`*.vue`、`*.css`、`?raw`、`?url`、`?inline` 和静态资源模块的类型提示。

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
