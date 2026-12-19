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
  <img src="https://img.shields.io/badge/vite-%5E8.0-646cff" alt="Vite 8" />
  <img src="https://img.shields.io/badge/node-%3E%3D20.19%20%7C%20%3E%3D22.12-339933" alt="Node >= 20.19 || >= 22.12" />
</p>

# Vue Static Template

面向静态出包（SSG）的 Vue 3 单文件组件编译器。用精简统一的 `.vue` 语法编写单页或多页站点，构建时剥离虚拟 DOM（VDOM）和水合注释，纯静态页面输出 0 B JS。

产物默认分层：HTML 和业务 JS 经内置轻量排版保持可读（可通过 `format` 回调接入 Prettier 或 Oxfmt），全部 CSS 默认经 Vite 8 原生 Lightning CSS 压缩（可设 `build.cssMinify: false` 展开）。

在线演示和文档：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/) · AI 文档索引：[llms.txt](https://bosens-china.github.io/Vue-static-template/llms.txt) · Agent Skill：`npx skills add bosens-China/Vue-static-template`（[SKILL.md](./skills/vue-static-template/SKILL.md)）

## 三层包一览

| 包名                                                                                   | 版本                                                                                                                                   | 适用场景                                                   |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [`vite-plugin-vue-static`](https://www.npmjs.com/package/vite-plugin-vue-static)       | [![npm](https://img.shields.io/npm/v/vite-plugin-vue-static?color=10b981)](https://www.npmjs.com/package/vite-plugin-vue-static)       | **推荐主入口**：接入 Vite 8 构建单页或多页静态站点         |
| [`@vue-static-template/node`](https://www.npmjs.com/package/@vue-static-template/node) | [![npm](https://img.shields.io/npm/v/@vue-static-template/node?color=0ea5e9)](https://www.npmjs.com/package/@vue-static-template/node) | 脱离 Vite 的 Node.js 编程式编译（邮件模板、PDF、离线报表） |
| [`@vue-static-template/core`](https://www.npmjs.com/package/@vue-static-template/core) | [![npm](https://img.shields.io/npm/v/@vue-static-template/core?color=64748b)](https://www.npmjs.com/package/@vue-static-template/core) | 纯编译内核，含零 Node.js 依赖的 `./browser` 浏览器编译入口 |

## 核心能力

| 能力                 | 说明                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **可读静态产物**     | 按 `assets/{css,js,images,fonts}`（Layout A）输出纯 HTML、CSS 和 JS；HTML 和业务 JS 默认可读，CSS 经 Lightning CSS 压缩，纯静态页 0 B JS                           |
| **精简 Vue 3 SFC**   | 脚本块固定使用 `<script setup lang="ts">`（纯静态模板可省略），搭配现代原生 `<style>`、`<style scoped>`、共享 CSS 导入和 Vite PostCSS 管线                         |
| **零 VDOM 轻响应式** | 纯本地 `ref()` 和 `computed()` 经编译期擦除生成细粒度 DOM 更新（0 B 运行时）；含外部组合式函数、`watch` 或 `watchEffect` 时按需共享约 1.5 KB 轻信号内核            |
| **多页和批量 SSG**   | 基于 `src/pages/` 约定路由，支持嵌套 `layout.vue`、`[slug].vue` 加 `.paths.{ts,js,json}` 批量渲染、`cleanUrls`、`.ts` 文件端点和 `files` 虚拟文件                  |
| **Vite 8 原生管线**  | 完整接入 Vite 8（Rolldown、Oxc 和 Lightning CSS），遵循 `build.target`、`build.minify`、`build.cssCodeSplit`、`build.cssMinify`、全局 CSS、UnoCSS 和任意 Vite 插件 |

## 快速上手（Vite 8 插件）

### 1. 安装依赖

```bash
pnpm add -D vite vite-plugin-vue-static unocss
```

### 2. 配置 `vite.config.ts`

```ts
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // 全部 CSS 默认按 build.cssCodeSplit: true 合并输出并经 Lightning CSS 压缩；需要展开可读 CSS 时设为 false
    // cssCodeSplit: false, // 设为 false 时全站样式合并为单份 assets/css/style-[hash].css
    // cssMinify: false,
    // minify: true, // 业务 JS 默认保持展开可读；需要压缩整份业务 JS 时设为 true
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      cleanUrls: false, // 设为 true 可输出 <route>/index.html
      hash: 'external', // 默认公共 CSS、vendor、全局 CSS 及图片字体带哈希，页面级入口与业务 JS 保持可读名；可选 'all' | 'none'
      // files: () => ({ 'rss.xml': '<rss version="2.0"></rss>' }),
    }),
  ],
})
```

### 3. 编写页面 `src/pages/index.vue`

```vue
<script setup lang="ts">
import { computed, definePageMeta, ref } from 'vite-plugin-vue-static'

definePageMeta({
  title: 'Hello Vue Static Template',
  description: '面向静态出包的 Vue 3 SFC 编译器',
  lang: 'zh-CN',
})

const count = ref(0)
const double = computed(() => count.value * 2)

function handleIncrement() {
  count.value++
}
</script>

<template>
  <main class="max-w-xl mx-auto py-16 px-6">
    <h1 class="text-3xl font-bold text-slate-900">Vue Static Template</h1>
    <p class="mt-4 text-slate-600">当前计数：{{ count }}（双倍：{{ double }}）</p>
    <button class="mt-6 px-4 py-2 rounded bg-emerald-600 text-white" @click="handleIncrement">
      点我加 1
    </button>
  </main>
</template>

<style scoped>
button {
  cursor: pointer;
}
</style>
```

> `defineProps`、`defineEmits` 和 `defineSlots` 保持 Vue 3 原生全局写法（无需导入）；`ref`、`computed`、`watch`、`watchEffect`、`effect`、`isRef`、`unref`、`toValue`、`useTemplateRef`、`useId` 和 `definePageMeta` 须从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入。本项目对齐 Vue 3 SFC 语法与 Volar、`eslint-plugin-vue` 和 Prettier 工具链，不劫持 `'vue'` 包：`.vue` 内从 `'vue'` 导入运行时符号会在编译期触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 仍允许），`.vue` 外交由 Vite 原生处理。纯本地 `ref` 和 `computed` 组件会在编译期擦除导入（0 B 运行时）；使用外部 `use*` 组合式函数、`watch` 或 `watchEffect` 时按需共享约 1.5 KB 的轻信号内核。如需省略导入，可搭配 `unplugin-auto-import`。

运行 `vite build` 即可在 `dist/` 中输出静态站点产物：HTML 位于根目录和路由目录，其余资源统一归口至 `assets/{css,js,images,fonts}/`（CSS 默认按 `build.cssCodeSplit: true` 输出为单页 `assets/css/pages/<page>.css` 或多页 `assets/css/common-[hash].css` 加 `assets/css/pages/<page>.css`，每页最多 1～2 个 `<link>`；JS 归口至 `assets/js/{pages,components,composables,utils,vendor}/`）。

## 脱离 Vite 编程式编译（`@vue-static-template/node`）

```bash
pnpm add @vue-static-template/node
```

无需 Vite 即可在 Node.js 中编译 `.vue` 文件或源码字符串。编译结果纯内存返回 `{ html, body, css, styles, scripts, files, npmImports, usedFiles, meta, warnings }`，并保留标准裸 ESM 依赖供 `<script type="importmap">` 或下游打包器消费：

```ts
import { compileFile } from '@vue-static-template/node'

const result = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  template: true, // 使用内置 HTML5 壳（也可传文件路径或原始 HTML 字符串）
  inlineCss: true, // 邮件和 PDF 等单文件场景自动内联全部 CSS
  props: { userName: '小明' },
})
```

## License

[MIT](./LICENSE)
