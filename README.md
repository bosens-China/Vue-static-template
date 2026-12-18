![Vue Static Template](./assets/hero.jpg)

<p align="center">
  <a href="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml">
    <img src="https://github.com/bosens-China/Vue-static-template/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://bosens-china.github.io/Vue-static-template/">
    <img src="https://img.shields.io/badge/demo-GitHub%20Pages-10b981" alt="Live Demo" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/vite-%5E8.0-646cff" alt="Vite 8" />
  <img src="https://img.shields.io/badge/node-%3E%3D20.19%20%7C%20%3E%3D22.12-339933" alt="Node >= 20.19 || >= 22.12" />
</p>

# Vue Static Template

面向静态出包（SSG）的 Vue 3 单文件组件编译器，采用三层包架构：`@vue-static-template/core`（纯编译内核）、`@vue-static-template/node`（独立 Node.js 编程式编译）和 `vite-plugin-vue-static`（Vite 8 站点插件）。用精简统一的 Vue 3 `.vue` 语法编写单页或多页站点，HTML 和业务 JS 默认经内置轻量排版保持可读（支持通过 `format` 回调接入 Prettier / Oxfmt），CSS 默认开启 Vite 8 原生 Lightning CSS 压缩（可经 `build.cssMinify: false` 展开），无虚拟 DOM（VDOM）和水合注释。

在线演示与文档：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/) · AI 文档索引：[llms.txt](https://bosens-china.github.io/Vue-static-template/llms.txt) / [SKILL.md](./skills/vue-static-template/SKILL.md)

## 核心能力

| 能力                | 说明                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **可读静态产物**    | 按 `assets/{css,js,images,fonts}`（Layout A）输出纯 HTML、CSS 和 JS；HTML 与业务 JS 默认轻量排版可读、按需挂载 `data-v-*`、纯静态页 0 B JS；CSS 默认经 Lightning CSS 压缩（`build.cssMinify: false` 可展开）        |
| **精简 Vue 3 SFC**  | 唯一脚本块写法为 `<script setup lang="ts">`（纯静态模板可省略脚本块），搭配现代原生 `<style>`、`<style scoped>` 和 Vite PostCSS 管线                                                                                |
| **零 VDOM 轻响应**  | 对 `ref()` 和 `computed()` 编译按 `ref` 拆分的细粒度原生 DOM 更新；初始值可静态求值的动态 `v-if` 和 `v-for` 预渲染首屏 HTML，消除首屏布局偏移                                                                       |
| **多页与批量 SSG**  | 基于 `src/pages/` 约定路由，支持嵌套 `layout.vue`、`[slug].vue` 加 `.paths.{ts,js,json}` 批量生成页面、`cleanUrls`、`.ts` 文件端点与 `files` 虚拟文件，以及渐进过渡                                                 |
| **Vite 8 原生管线** | 全面接入 Vite 8（Rolldown + Oxc + Lightning CSS），遵循 `build.target`、`build.cssMinify`、PostCSS 与任意 Vite 插件；支持全局 CSS / UnoCSS、分层哈希（`hash`）与第三方依赖拆包 `assets/js/vendor/`                  |
| **三层架构与双端**  | 纯内核 `@vue-static-template/core`（含零 Node.js 依赖的 `./browser`）、无 Vite 编程式编译包 `@vue-static-template/node`（纯内存产物、`template`/`inlineCss`/裸 ESM），以及编译期 `highlightCode` / `renderMarkdown` |

## 快速上手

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
    // 全部 CSS 默认经 Vite 8 原生 Lightning CSS 压缩；需要输出展开可读 CSS 时设为 false
    // cssMinify: false,
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      cleanUrls: false, // 设为 true 可输出 <route>/index.html
      hash: 'external', // 默认非用户产物带哈希、业务 JS/CSS 保持清晰文件名；可选 'all' / 'none'
      // files: () => ({ 'rss.xml': '<rss version="2.0"></rss>' }),
    }),
  ],
})
```

### 3. 编写页面 `src/pages/index.vue`

```vue
<script setup lang="ts">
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

运行 `vite build` 即可在 `dist/` 中输出结构清晰的静态站点产物（HTML 位于根目录及路由目录，其余资源归口至 `assets/{css,js,images,fonts}/`）。

## 脱离 Vite 编程式编译（`@vue-static-template/node`）

无需 Vite 即可在 Node.js 中编译 `.vue` 文件或源码字符串，纯内存返回 `{ html, body, css, styles, scripts, files, npmImports, usedFiles, meta }`，并保留标准裸 ESM 依赖供 `<script type="importmap">` 或下游打包器消费：

```ts
import { compileFile } from '@vue-static-template/node'

const result = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  template: true, // 使用内置 HTML5 壳（也可传文件路径或原始 HTML 字符串）
  inlineCss: true, // 邮件/PDF 等单文件场景自动内联全部 CSS
  props: { userName: '小明' },
})
```

## License

[MIT](./LICENSE)
