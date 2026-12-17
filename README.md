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
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933" alt="Node >= 20" />
</p>

# Vue Static Template

面向静态出包（SSG）的 Vue 3 单文件组件编译器，由 `@vue-static-template/core` 和 `vite-plugin-vue-static` 组成。用精简统一的 Vue 3 `.vue` 语法编写单页或多页站点，构建时默认输出经 Prettier 格式化的原生 HTML、CSS 和 JS，无虚拟 DOM（VDOM）、无水合注释，可直接阅读和二次交付。

在线演示与文档：[bosens-china.github.io/Vue-static-template](https://bosens-china.github.io/Vue-static-template/) · AI 文档索引：[llms.txt](https://bosens-china.github.io/Vue-static-template/llms.txt) / [SKILL.md](./SKILL.md)

## 核心能力

| 能力               | 说明                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **可读静态产物**   | 按 `assets/{css,js,images,fonts}`（Layout A）格式化输出纯 HTML、CSS 和 JS，按需挂载 `data-v-*`，无框架运行时与水合注释；纯静态页产出 0 B JS                              |
| **精简 Vue 3 SFC** | 唯一脚本块写法为 `<script setup lang="ts">`（纯静态模板可省略脚本块），搭配现代原生 `<style>`、`<style scoped>` 和 Vite PostCSS 管线                                     |
| **零 VDOM 轻响应** | 对 `ref()` 和 `computed()` 编译按 `ref` 拆分的细粒度原生 DOM 更新；初始值可静态求值的动态 `v-if` 和 `v-for` 预渲染首屏 HTML，消除首屏布局偏移                            |
| **多页与批量 SSG** | 基于 `src/pages/` 约定路由，支持嵌套 `layout.vue`、`[slug].vue` 加 `.paths.{ts,js,json}` 批量生成页面、`cleanUrls`、`staticFiles`（RSS、JSON 和 `llms.txt`）以及渐进过渡 |
| **UnoCSS 与拆包**  | 协同 `unocss/vite` 默认按 `unoStrategy: 'split'` 分层拆分样式（`uno.css` + 页面独占 CSS）；第三方 npm 包经 Tree-shaking 拆至 `assets/js/vendor/<pkg>.js`                 |
| **高亮与双端内核** | 内置编译期 `highlightCode`（Shiki 双主题）和 `renderMarkdown`（零浏览器 JS），并提供零 Node 依赖的 `@vue-static-template/core/browser` 浏览器编译入口                    |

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
  plugins: [
    UnoCSS(),
    vueStatic({
      cleanUrls: false, // 设为 true 可输出 <route>/index.html
      unoStrategy: 'split', // 默认共享 uno.css + 页面独占 CSS 分层
      // staticFiles: () => [{ fileName: 'rss.xml', content: '...' }],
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

## License

[MIT](./LICENSE)
