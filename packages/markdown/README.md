# `@vue-static-template/markdown`

Vue Static Template（`vite-plugin-vue-static`）官方 Markdown 内容扩展包。独立依赖 `marked` 和 `yaml`，不污染核心编译器和插件体积。

文档指南：[博客目录与分页](https://bosens-china.github.io/Vue-static-template/framework/docs/recipe-blog.html) · API 参考：[`@vue-static-template/markdown`](https://bosens-china.github.io/Vue-static-template/framework/api/markdown.html)

## 安装

```bash
pnpm add -D @vue-static-template/markdown
```

## 规范入口

本包面向应用开发提供两个标准入口（主入口仅导出 `markdown`、`getPages` 及公开 TypeScript 类型）：

- `import { markdown } from '@vue-static-template/markdown'` — 在 `vite.config.ts` 中注册 `.md` 页面扩展
- `import { getPages } from '@vue-static-template/markdown/content'` — 在构建期数据模块与 `.paths.ts` 中查询文章元信息

### 1. 注册插件扩展（`markdown`）

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { markdown } from '@vue-static-template/markdown'

export default defineConfig({
  plugins: [
    vueStatic({
      extensions: [
        markdown({
          gfm: true,
          headingIds: true,
          html: 'sanitize',
          // 可选：跨构建持久化渲染缓存（true 写入 node_modules/.cache/vue-static/markdown）
          // cache: true,
          // 可选：接入 Zod、Valibot 或自定义函数校验并规范化 Frontmatter
          // validateFrontmatter: (data) => postSchema.parse(data),
        }),
      ],
    }),
  ],
})
```

### 2. 构建期查询文章元信息（`getPages`）

```ts
// src/data/articles.ts
import { getPages } from '@vue-static-template/markdown/content'

export default await getPages('/blog/**/*.md')
```

`getPages()` 仅返回轻量元信息（`path`、`route`、`slug`、`frontmatter`、`excerpt` 和 `headings`），不会把全文 HTML 正文打包进客户端 JS。

## 核心能力

- 在 `src/pages/` 下直接编写 `.md` 页面，自动继承嵌套 `layout.vue`，也可在 YAML Frontmatter 中设 `layout: false` 输出独立 HTML。
- 自动将 `title`、`description`、`lang`、`canonical`、`meta` 和 `links` 映射为 `PageMeta`，自定义字段通过 `usePage().frontmatter` 读取，标题大纲通过 `usePage().headings` 直接在布局中 0 B 渲染文章目录。
- 支持可选 `validateFrontmatter(data, { filePath, route, slug })` 钩子，页面渲染与 `getPages()` 共用同一份校验后的 Frontmatter，失败时报 `INVALID_FRONTMATTER`（扩展已通过 `diagnosticCodes` 声明该规则码，可直接用于 `diagnostics.rules`）。
- 正文以静态 HTML 注入布局 `<slot />`，代码块中的 `{{ count }}` 或 Vue 指令不会被二次当作模板解析。
- 原始 HTML 默认采用 `'sanitize'` 清理策略（可选 `'escape'` 或 `'allow'`），并自动重写相对图片资源和内部 `.md` 链接（对齐 `cleanUrls` 与 `base`）。
- 支持同步或异步 `highlight(code, lang)` 回调接入自定义代码高亮库（默认不绑定重型高亮依赖）。
- 统一缓存正文、`components`/`containers` 管线与 `validateFrontmatter` 校验结果；可选 `cache: true | '<dir>'` 启用跨构建磁盘缓存：`true` 写入 `node_modules/.cache/vue-static/markdown`，自定义路径 `cache: './dir'` 自动隔离写入 `<dir>/.vue-static-markdown/vst-md-v1-<hash>.json`，`getCacheDirs()` 仅忽略该隔离缓存子目录，单条缓存限制 UTF-8 2 MiB 并在裁剪前校验归属，按内容、选项和依赖版本自动失效，损坏或只读目录静默回退。

## 组件与容器映射（`components` / `containers`）

通过 `components`（支持 `code`、`blockquote`、`table`、`img` 和 `a`）和 `containers`（支持 `:::name ... :::` 自定义容器）在编译期将 Markdown 节点直接映射为零 VDOM 的 Vue SFC 组件：

```ts
markdown({
  highlight: (code, lang) => highlightToHtml(code, lang),
  components: {
    // 字符串简写：接收默认 props（code、lang、title?、highlightedHtml?）
    code: '@vue-static-template/lulu/LuCodeBlock.vue',
  },
  containers: {
    // 对象映射：自定义 props 转换函数
    tip: {
      component: '@vue-static-template/lulu/LuAlert.vue',
      props: ({ title }) => ({ variant: 'info', title }),
    },
  },
})
```

启用映射且命中时返回虚拟 SFC 参与编译（静态组件保持 0 B JS，交互组件自动去重拆为共享 chunk）；普通正文自动标记 `v-pre`，确保 `{{ count }}` 和 `v-if` 等示例原样输出，`getPages()` 仍只返回元信息。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
