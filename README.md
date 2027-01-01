![Vue Static Template](./assets/hero.jpg)

<p align="center">
  <a href="https://www.npmjs.com/package/vite-plugin-vue-static">
    <img src="https://img.shields.io/npm/v/vite-plugin-vue-static?color=10b981&label=npm" alt="npm version" />
  </a>
  <a href="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml">
    <img src="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://bosens-china.github.io/Vue-static-template/">
    <img src="https://img.shields.io/badge/docs-GitHub%20Pages-10b981" alt="Live Docs" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/vite-%5E8.4-646cff" alt="Vite >= 8.4" />
  <img src="https://img.shields.io/badge/node-%3E%3D20.19%20%7C%20%3E%3D22.12-339933" alt="Node >= 20.19 || >= 22.12" />
</p>

# Vue Static Template

面向静态出包（SSG）的 Vue 3 单文件组件编译器。用熟悉的 Vue 3.5 `<script setup lang="ts">` 编写博客、官网、营销页和离线模板，构建期直接剥离虚拟 DOM（VDOM）与水合注释，默认输出全量哈希与压缩的静态 HTML、CSS 和按需原生 JS（纯静态页 0 B JS），也可关闭压缩输出经轻量排版的可读产物。

在线演示和文档：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/) · AI 文档索引：[llms.txt](https://bosens-china.github.io/Vue-static-template/llms.txt) · Agent Skills：`npx skills add bosens-China/Vue-static-template`（[vue-static-template](./skills/vue-static-template/SKILL.md) · [lulu-static](./skills/lulu-static/SKILL.md)）

## 快速上手

### 1. 一行命令创建站点

```bash
pnpm create vue-static my-site --template minimal   # 纯静态 0 B JS 模板；博客可用 --template blog
cd my-site && pnpm install && pnpm dev
```

已有 Vite 8 项目手动接入只需 5 行配置（UnoCSS、`i18n` 多语言路由、哈希策略、`strictStatic` 等进阶选项见[插件文档](https://bosens-china.github.io/Vue-static-template/framework/api/vite-plugin.html)）：

```ts
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [vueStatic()],
})
```

### 2. 纯静态页面（0 B JS）

页面根目录默认为 `src/pages/`（可通过 `pagesDir` 自定义）。不声明客户端交互事件或响应式状态时，构建产物不会输出任何 `.js` 或 `<script>`：

```vue
<!-- src/pages/index.vue -->
<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'

definePageMeta({
  title: 'Hello Vue Static Template',
  description: '零运行时纯静态页面',
  lang: 'zh-CN',
})

const features = ['0 B JS 纯静态输出', '默认压缩，可选可读产物', 'Vue 3.5 单文件语法']
</script>

<template>
  <main>
    <h1>Vue Static Template</h1>
    <ul>
      <li v-for="item in features">{{ item }}</li>
    </ul>
  </main>
</template>
```

### 3. 按需加入局部交互

需要交互时，从 `vite-plugin-vue-static` 导入 `ref` 和 `computed`。无逃逸的局部标量状态会在编译期擦除运行时（0 B 共享内核）：

```vue
<!-- src/components/Counter.vue -->
<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(0)
const double = computed(() => count.value * 2)

function handleIncrement() {
  count.value++
}
</script>

<template>
  <button type="button" @click="handleIncrement">
    当前计数：{{ count }}（双倍：{{ double }}）
  </button>
</template>
```

### 4. 校验并构建

```bash
pnpm typecheck # 脚手架内置：封装原生 TS 7.1 tsc --noEmit --runExternalCode
pnpm verify    # 脚手架内置：依次执行 check、typecheck、lint 和 build
# 或直接构建静态站点
pnpm exec vite build
```

> 说明：`--runExternalCode` 是 TypeScript 7.1 的显式安全开关，用于在受信任仓库中授权 `tsc` 运行 `tsconfig.json` 配置的本地 `vite-plugin-vue-static` Content Mapper；日常直接执行 `pnpm typecheck` 或 `pnpm verify` 即可。

构建产物按 Layout A 归口输出至 `dist/`：HTML 位于根目录和路由目录，CSS、JS、图片和字体统一归入 `assets/{css,js,images,fonts}/`。

## 语法与导入约定

- **三个明确导入来源**：`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel` 全局免导入；其余响应式原语与编译期宏按场景显式导入（`.vue` 内严禁从 `'vue'` 导入运行时符号，仅允许 `import type`）：
  - 站点 `.vue` 文件 → `'vite-plugin-vue-static'`
  - 独立组件库 `.ts` 组合式函数 → `'@vue-static-template/core/reactivity'`
  - Node.js 编程式编译 → `'@vue-static-template/node'`
- **单一规范写法**：仅支持 `<script setup lang="ts">` 和原生 `<style>` / `<style scoped>`，事件只写具名函数 `@click="fn"`；不劫持 `'vue'` 包，不引入 VDOM、生命周期钩子或 `reactive`。完整规则见[支持语法清单](https://bosens-china.github.io/Vue-static-template/framework/docs/syntax.html)。

## 脱离 Vite 编程式编译

邮件、PDF 和离线报表等无 Vite 场景可直接使用 `@vue-static-template/node`，纯内存返回 `{ html, body, css, styles, scripts, files, meta, warnings }`：

```ts
import { compileFile } from '@vue-static-template/node'

const result = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  template: true,
  inlineCss: true,
  strictProps: true,
  props: { userName: '小明' },
})
```

## 包一览与核心特性

| 包名                                                                                           | 版本                                                                                                                                           | 适用场景                                                                                    |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)               | [![npm](https://img.shields.io/npm/v/vite-plugin-vue-static?color=10b981)](https://www.npmjs.com/package/vite-plugin-vue-static)               | **推荐主入口**：接入 Vite 8 构建单页或多页静态站点                                          |
| [`create-vue-static`](https://www.npmjs.com/package/create-vue-static)                         | [![npm](https://img.shields.io/npm/v/create-vue-static?color=f59e0b)](https://www.npmjs.com/package/create-vue-static)                         | 零交互脚手架：`pnpm create vue-static my-site --template minimal\|blog`                     |
| [`@vue-static-template/lulu`](https://www.npmjs.com/package/@vue-static-template/lulu)         | [![npm](https://img.shields.io/npm/v/@vue-static-template/lulu?color=2a80eb)](https://www.npmjs.com/package/@vue-static-template/lulu)         | 官方零 VDOM UI 组件库（基于 LuLu UI Edge 语义重构，按需编译 0 B 起步）                      |
| [`@vue-static-template/markdown`](https://www.npmjs.com/package/@vue-static-template/markdown) | [![npm](https://img.shields.io/npm/v/@vue-static-template/markdown?color=8b5cf6)](https://www.npmjs.com/package/@vue-static-template/markdown) | 可选官方内容扩展：`.md` 页面、`validateFrontmatter`、`usePage().headings` 和 `getPages()`   |
| [`@vue-static-template/use`](https://www.npmjs.com/package/@vue-static-template/use)           | [![npm](https://img.shields.io/npm/v/@vue-static-template/use?color=14b8a6)](https://www.npmjs.com/package/@vue-static-template/use)           | 可选官方组合式函数与轻状态管理：`defineStore`、事件监听、元素观察、本地存储和可取消异步请求 |
| [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node)         | [![npm](https://img.shields.io/npm/v/@vue-static-template/node?color=0ea5e9)](https://www.npmjs.com/package/@vue-static-template/node)         | 脱离 Vite 的 Node.js 编程式编译（邮件模板、PDF 和离线报表）                                 |
| [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core)         | [![npm](https://img.shields.io/npm/v/@vue-static-template/core?color=64748b)](https://www.npmjs.com/package/@vue-static-template/core)         | 纯编译内核，含零 Node.js 依赖的 `./browser` 浏览器编译入口                                  |

- **三档按需响应式**：纯静态页 0 B JS；局部无逃逸标量 `ref` / `computed` 编译期 0 B 擦除；深层对象/集合、`watch` 或 `useXxx` 自动按需共享单份惰性深层 `Proxy` 内核（[响应式指南](https://bosens-china.github.io/Vue-static-template/framework/docs/reactivity.html)）。
- **细粒度 DOM 保活与编译期 `$slots.<name>` 剪枝**：动态 `v-if` 保留输入框焦点与选区，带 `:key` 的动态 `v-for` 零 VDOM 复用真实 DOM 节点，模板 `v-if="$slots.cover"` 按调用点静态求值并彻底剪枝空外壳 DOM（[语法指南](https://bosens-china.github.io/Vue-static-template/framework/docs/syntax.html)）。
- **Vite 8 原生管线、多语言静态路由与 TypeScript 7.1 Content Mapper**：复用 Rolldown、Oxc 和 Lightning CSS，内置 `i18n` 多语言目录路由（`href.locale()`、`usePage().alternates` 与 `hreflang`），支持 `bundleStrategy`（`'auto' | 'readable' | 'compact'`，压缩构建下自动合并亚 KB 胶水块）与安全 `minifyHtml`；在 `tsconfig.json` 中配置 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]` 后，无需安装 `vue` 或 Volar 即可通过 `pnpm typecheck` / `pnpm verify`（底层执行 `tsc --noEmit --runExternalCode`）获得原生 `.vue` 类型检查与 `.css` 副作用类型声明；支持 `strictStatic`、`strictProps`、`reportStatic`、`vue-static check` / `inspect` 及 `vite-plugin-vue-static/tools` 编程式接口（[构建文档](https://bosens-china.github.io/Vue-static-template/framework/docs/vite-build.html)）。

## License

[MIT](./LICENSE)
