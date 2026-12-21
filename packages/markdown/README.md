# `@vue-static-template/markdown`

Official Markdown content extension for Vue Static Template (`vite-plugin-vue-static`).

## Usage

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
        }),
      ],
    }),
  ],
})
```

### Querying Page Metadata (`getPages`)

```ts
// src/data/articles.ts
import { getPages } from '@vue-static-template/markdown/content'

export default await getPages('/blog/**/*.md')
```

`getPages()` returns lightweight metadata (`path`, `route`, `slug`, `frontmatter`, `excerpt`, and `headings`) without bundling full article HTML bodies into client JavaScript.

### Features

- Write `.md` pages directly under `src/pages/` with optional nested `layout.vue` inheritance or standalone HTML output.
- Opt out of layouts per page via `layout: false` in YAML frontmatter.
- Automatic `title`, `description`, `lang`, `canonical`, `meta`, and `links` mapping to `PageMeta`, with all custom frontmatter fields exposed through `usePage().frontmatter`.
- Static HTML injection into layout `<slot />`: code examples containing `{{ count }}` or Vue directives are never re-parsed as Vue templates.
- Safe raw HTML policy (`'sanitize'` by default, or `'escape'` / `'allow'`).
- Relative image/media asset rewriting and internal `.md` link rewriting aligned with `cleanUrls` and `base`.
- Optional sync/async `highlight(code, lang)` callback for code blocks (no heavy highlighter bundled by default).

## License

[MIT](../../LICENSE)
