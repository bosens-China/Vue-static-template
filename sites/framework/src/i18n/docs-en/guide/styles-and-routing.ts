import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const stylesAndRoutingDocs: DocEntry[] = [
  {
    slug: 'css-and-unocss',
    ...enDocMeta['css-and-unocss']!,
    sections: [
      {
        id: 'global-css-and-cascade',
        heading: 'Global CSS & Cascade Order',
        paragraphs: [
          'Styles flow directly through Vite 8. Global `<link rel="stylesheet">` tags in `index.html` automatically have relative paths rewritten for every page depth.',
          'At build time, all CSS is emitted in a deterministic 5-layer cascade so base resets and page overrides never collide:',
        ],
        table: {
          headers: ['Layer', 'Source', 'Role'],
          rows: [
            ['1', '`index.html` global CSS', 'Shared CSS variables, font faces, and base reset'],
            ['2', 'UnoCSS utilities', 'Auto-scanned and merged when `unocss/vite` is enabled'],
            [
              '3',
              '`transitions` stylesheet',
              'Auto-generated `120 ms` `@view-transition` for multi-page sites',
            ],
            [
              '4',
              'Layout & shared CSS',
              'Shared styles collected from outer to inner `layout.vue`',
            ],
            [
              '5',
              'Page stylesheet',
              'Page-level shared CSS, child component CSS, and page `<style>`',
            ],
          ],
        },
        tip: {
          title: 'Import Site-Wide CSS in the Root layout.vue',
          body: 'Side-effect CSS imports inside your root `layout.vue` `<script setup>` land cleanly in the shared prefix `assets/css/common-[hash].css` and cache across pages.',
        },
      },
      {
        id: 'shared-css-vs-style-import',
        heading: 'Shared CSS Imports vs. Scoped @import',
        paragraphs: [
          'Only modern native `<style>` and `<style scoped>` are supported (no SCSS or Less). Choose the import form that matches the desired scope:',
        ],
        table: {
          headers: ['Syntax', 'Scope & Behavior', 'Output'],
          rows: [
            [
              "`import '@/styles/prose.css'`",
              'Inside `<script setup>`; supports aliases and npm packages',
              'Deduplicated across pages by path; keeps 0 B JS',
            ],
            [
              "`@import './local.css'`",
              'Inside `<style>` or `<style scoped>`',
              'Inlined per standard CSS/Vite semantics and participates in scoping',
            ],
          ],
        },
        code: {
          lang: 'vue',
          title: 'src/pages/layout.vue',
          content: `<script setup lang="ts">
import '@/styles/tokens.css'
</script>

<template>
  <main class="page-shell">
    <slot />
  </main>
</template>

<style scoped>
.page-shell {
  background: url('../assets/bg-grid.svg') repeat;
}
</style>`,
        },
        bullets: [
          'Relative `url(...)` references in CSS (images, fonts) are content-hashed, deduplicated, and rewritten relative to the emitted CSS file.',
          'CSS `v-bind()` inside `<style>` is disallowed; bind dynamic values via `:style="{ \'--accent\': accent }"` and read `var(--accent)` in CSS.',
        ],
      },
      {
        id: 'unocss-scanning',
        heading: 'Automatic UnoCSS Scanning',
        paragraphs: [
          'With `unocss/vite` enabled, the plugin scans all referenced `.vue`, `.ts`, `.js`, and `.html` sources (including `.vue` component packages in `node_modules`, skipping images/fonts), as well as expanded static HTML and emitted client JS.',
          'Generated utility rules merge directly into Layer 2 without extra network requests. Content inside `<pre>` blocks is skipped automatically so code examples never trigger false utility classes.',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [UnoCSS(), vueStatic()],
})`,
        },
      },
      {
        id: 'postcss-and-lightningcss',
        heading: 'Code Splitting & Lightning CSS Minification',
        paragraphs: [
          'Production builds follow Vite `build.cssCodeSplit` and run PostCSS + asset rewriting via `preprocessCSS` before merging. All CSS is minified by Lightning CSS by default (`build.cssMinify: true`).',
        ],
        bullets: [
          '**Split by default (`build.cssCodeSplit: true`)**: Single-page sites emit one `assets/css/pages/<page>-[hash].css`. Multi-page sites extract `common-[hash].css` per layout group (`common-2-[hash].css` for secondary layouts).',
          "Remaining page styles emit as `pages/<page>-[hash].css` so every page loads at most 1–2 `<link>` tags (`hash: 'external' | 'none'` omits page CSS hashes).",
          '**Single bundle (`build.cssCodeSplit: false`)**: Emits one `assets/css/style-[hash].css` for the entire site; custom `index.html` global CSS stays isolated in `assets/css/global-[hash].css`.',
          '**Readable CSS & HMR**: Set `build: { cssMinify: false }` to keep expanded CSS with source comments; `vite dev` hot-reloads CSS in place without full page reloads.',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  build: {
    // cssCodeSplit: false,
    cssMinify: false,
  },
  plugins: [vueStatic()],
})`,
        },
      },
    ],
  },
  {
    slug: 'layouts-and-routing',
    ...enDocMeta['layouts-and-routing']!,
    sections: [
      {
        id: 'file-based-routing',
        heading: 'File-Based Routing & (group)/ Directories',
        paragraphs: [
          'Any `.vue` file placed under `src/pages/` maps to a static HTML route without `App.vue` or a manual router table. `index.vue` is the home route and `404.vue` emits `404.html`.',
          'Parenthesized folders such as `(marketing)/` or `(portal)/` are omitted from the URL, while a `layout.vue` inside them still wraps only that group—ideal for giving sub-sections distinct shells.',
        ],
        code: {
          lang: 'text',
          title: 'Example src/pages/ layout',
          content: `src/pages/
├── (portal)/
│   ├── layout.vue            # Wraps only portal home and 404
│   ├── index.vue             # -> /index.html
│   └── 404.vue               # -> /404.html
├── (framework)/
│   ├── layout.vue            # Independent framework shell
│   └── docs/
│       ├── layout.vue        # Nested docs sidebar
│       ├── [slug].vue        # -> /docs/<slug>.html
│       └── [slug].paths.ts   # Build-time batch route data
└── rss.xml.ts                # -> /rss.xml`,
        },
        table: {
          headers: ['Source File', 'Default Output', 'cleanUrls Output'],
          rows: [
            ['`index.vue`', '`index.html`', '`index.html`'],
            ['`(marketing)/about.vue`', '`about.html`', '`about/index.html`'],
            ['`docs/[slug].vue` + `.paths.ts`', '`docs/<slug>.html`', '`docs/<slug>/index.html`'],
          ],
        },
      },
      {
        id: 'nested-layouts',
        heading: 'Nested layout.vue Shells',
        paragraphs: [
          'Every `layout.vue` wraps child routes in its directory from outermost to innermost using `<slot />`.',
          'Inside layouts, call [usePage()](../api/page-macros.html#use-page) for the current path and locale, and [href()](../api/page-macros.html#href) for type-safe internal links without manually joining `rootPrefix` or `.html`.',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/docs/layout.vue',
          content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()
const isIntro = page.params.slug === 'introduction'
const introHref = href('/docs/[slug]', { slug: 'introduction' })
</script>

<template>
  <div class="docs-shell">
    <nav class="docs-sider">
      <a :href="introHref" :aria-current="isIntro ? 'page' : undefined">Introduction</a>
    </nav>
    <main class="docs-body">
      <slot />
    </main>
  </div>
</template>`,
        },
      },
      {
        id: 'batch-paths',
        heading: 'Batch Routes ([param].vue & .paths.ts)',
        paragraphs: [
          'Share one template across many articles or docs pages by pairing `[slug].vue` with `[slug].paths.ts` (or `.paths.js` / `.paths.json`) and exporting [definePaths()](../api/routing-and-endpoints.html#define-paths).',
          "`.paths.ts` executes only in Node.js during dev and build, never entering browser bundles. Generated pages share `assets/css/pages/<batchSlug>-[hash].css` (`hash: 'external' | 'none'` omits the hash), and identical interactive entry scripts are deduplicated automatically.",
        ],
        code: {
          lang: 'ts',
          title: 'src/pages/docs/[slug].paths.ts',
          content: `import { definePaths } from 'vite-plugin-vue-static'

export default definePaths(async ({ locale }) => {
  const isEn = locale === 'en'
  return [
    {
      params: { slug: 'introduction' },
      props: { title: isEn ? 'Introduction' : '介绍' },
      meta: { title: isEn ? 'Introduction' : '介绍' },
    },
  ]
})`,
        },
      },
      {
        id: 'use-page-href-and-i18n',
        heading: 'Built-In i18n Routing',
        paragraphs: [
          'Pass `i18n` to `vueStatic()` to generate localized routes from `src/pages/` automatically (the default locale has no prefix; other locales emit under `/<locale>/`) with `<html lang>`, `hreflang`, and `page.alternates` wired up.',
          "Restrict individual pages with `definePageMeta({ locales: ['zh'] })` or `locales: false`. `href()` preserves the current locale prefix automatically and falls back safely if a target route is untranslated.",
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      site: 'https://example.com',
      i18n: {
        defaultLocale: 'zh',
        locales: ['zh', 'en'],
        htmlLangs: { zh: 'zh-CN', en: 'en-US' },
      },
    }),
  ],
})`,
        },
        bullets: [
          'Do not destructure `usePage()`. If a handler only needs the root prefix, extract `const rootPrefix = page.rootPrefix` so the entire page context is not serialized.',
          'To author pages directly in `.md`, install [@vue-static-template/markdown](../api/markdown.html) and register `extensions: [markdown()]`.',
        ],
      },
      {
        id: 'clean-urls-and-static-files',
        heading: 'cleanUrls & Non-HTML Static Files',
        paragraphs: [
          'Set `cleanUrls: true` to emit `<route>/index.html` for hosts that serve extensionless URLs. Non-HTML assets such as `robots.txt`, `rss.xml`, and `llms.txt` have three standard entry points:',
        ],
        table: {
          headers: ['Approach', 'Best For', 'Example'],
          rows: [
            [
              '`public/` directory',
              'Pre-built static files',
              '`public/favicon.svg` copied verbatim',
            ],
            [
              '`.ts` file endpoint',
              'Single generated file',
              '`src/pages/rss.xml.ts` default-exporting a string',
            ],
            [
              '`vueStatic({ files })`',
              'Batch virtual static files',
              '`llms.txt`, `assets/search-index.json`',
            ],
          ],
        },
      },
    ],
  },
]
