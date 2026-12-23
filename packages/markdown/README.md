# `@vue-static-template/markdown`

Vue Static Template（`vite-plugin-vue-static`）官方 Markdown 内容扩展包。独立依赖 `marked` 和 `yaml`，不污染核心编译器和插件体积。

文档指南：[博客目录与分页](https://bosens-china.github.io/Vue-static-template/docs/recipe-blog.html) · API 参考：[`@vue-static-template/markdown`](https://bosens-china.github.io/Vue-static-template/api/markdown.html)

## 安装

```bash
pnpm add -D @vue-static-template/markdown
```

## 快速上手

### 1. 注册插件扩展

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
- 支持可选 `validateFrontmatter(data, { filePath, route, slug })` 钩子，页面渲染与 `getPages()` 共用同一份校验后的 Frontmatter，失败时报 `INVALID_FRONTMATTER`。
- 正文以静态 HTML 注入布局 `<slot />`，代码块中的 `{{ count }}` 或 Vue 指令不会被二次当作模板解析。
- 原始 HTML 默认采用 `'sanitize'` 清理策略（可选 `'escape'` 或 `'allow'`），并自动重写相对图片资源和内部 `.md` 链接（对齐 `cleanUrls` 与 `base`）。
- 支持同步或异步 `highlight(code, lang)` 回调接入自定义代码高亮库（默认不绑定重型高亮依赖）。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
