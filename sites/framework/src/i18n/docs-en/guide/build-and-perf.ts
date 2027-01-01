import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const buildAndPerfDocs: DocEntry[] = [
  {
    slug: 'vite-build',
    ...enDocMeta['vite-build']!,
    sections: [
      {
        id: 'layout-a-output',
        heading: 'Layout A Output Directory Structure',
        paragraphs: [
          'The plugin targets **Vite 8.4+** directly, reusing Rolldown `codeSplitting`, Oxc `parseSync`/`minify`, Environment API `ModuleRunner`, and Lightning CSS.',
          'Production builds emit Layout A: HTML files follow their route paths while CSS, JS, and media assets group under Vite `build.assetsDir` (default `assets/`, or e.g. `framework/assets` to isolate sub-sites). Outputs work both over `file://` and under any subpath `base`.',
        ],
        code: {
          lang: 'text',
          title: 'dist/ Layout A (default full hash + minification)',
          content: `dist/
├── index.html                        # 0 <script> tags, 0 hydration markers (minified HTML)
├── docs/
│   └── introduction.html
├── llms.txt                          # Virtual file emitted by files()
└── assets/
    ├── css/
    │   ├── common-[hash].css         # Shared multi-page layout prefix
    │   └── pages/docs-slug-[hash].css # Remaining page / batch-route styles
    ├── js/
    │   ├── pages/                    # Page entry scripts (omitted on static pages)
    │   ├── chunks/                   # Shared compact chunks (components/, composables/, utils/ when minify: false)
    │   └── vendor/                   # Minified, hashed third-party browser dependencies
    └── images/                       # Content-hashed deduplicated static assets`,
        },
      },
      {
        id: 'hash-and-bundling',
        heading: 'Hashing, Minification & Readable Mode',
        paragraphs: [
          'Production defaults optimize for CDN caching and small payloads: **full content hashing + full minification (HTML, CSS, JS)**. Disable minification and switch hashing if you deliver templates to backend/JSP teams for inspection. See [vueStatic() API](../api/vite-plugin.html#vue-static) for all options.',
        ],
        table: {
          headers: ['Setting', 'Default Behavior', 'When to Customize'],
          rows: [
            [
              '`build.assetsDir`',
              "Vite native option (default `'assets'`): houses Layout A CSS, JS, images, fonts, and `modulepreload` chunks",
              "Set per sub-site (e.g. `'framework/assets'`, `'lulu/assets'`) when assembling multiple sites into one `dist/`",
            ],
            [
              '`hash`',
              "`'all'`: content-hashes all emitted CSS, JS, and media files for immutable caching",
              "Use `'external'` to hash only shared/vendor files while keeping page entry names fixed; `'none'` disables all hashes",
            ],
            [
              '`build.cssCodeSplit` / `build.cssMinify`',
              '`true` / `true`: splits `common-[hash].css` + `pages/<page>-[hash].css` and minifies with Lightning CSS',
              'Set `cssCodeSplit: false` for a single `style-[hash].css`; set `cssMinify: false` for readable CSS',
            ],
            [
              '`build.minify` / `bundleStrategy`',
              "Follows Vite 8 minification + `bundleStrategy: 'auto'` (resolves to `'compact'` to merge tiny glue chunks)",
              "Set Vite `build: { minify: false }` for unminified 1:1 chunks (`'readable'`)",
            ],
            [
              '`minifyHtml` / `format`',
              '`minifyHtml: true` safely minifies production HTML (preserving `<pre>`, `<code>`, `<script>`); dev stays readable',
              'Set `minifyHtml: false` to emit indented HTML via `format: true` or a custom formatter',
            ],
          ],
        },
        bullets: [
          'Multi-page sites (`routes.length > 1`) enable `navigation` automatically, injecting `120 ms` `@view-transition` and `Speculation Rules` (disabled on single-page sites).',
          'Open `/__vue-static/` during `vite dev` to inspect per-page JS sizes and reactivity tiers; set `VUE_STATIC_TIMINGS=1` to log phase timings.',
        ],
      },
      {
        id: 'script-css-and-static-assets',
        heading: 'Static Asset Imports',
        paragraphs: [
          '`<script setup lang="ts">` natively supports image/font imports and `?raw`, `?url`, and `?inline` suffixes, following Vite `assetsInlineLimit` and content-hash deduplication while keeping static pages at **0 B JS**.',
          'Move `?worker`, `.wasm?init`, or `virtual:*` runtime imports into standalone `.ts` modules bundled by Vite 8. For image dimensions and transcoding, see [Images, CLS Prevention & Formats](./recipe-images.html).',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/about.vue',
          content: `<script setup lang="ts">
import '@/styles/prose.css'
import heroImg from '@/assets/hero.png'
import manualUrl from '@/docs/manual.pdf?url'
import demoCode from '@/components/Demo.vue?raw'
</script>

<template>
  <article>
    <img :src="heroImg" alt="Hero" />
    <a :href="manualUrl">Download PDF</a>
    <pre><code>{{ demoCode }}</code></pre>
  </article>
</template>`,
        },
      },
      {
        id: 'vite8-config-loader-and-files',
        heading: 'Vite 8 Native Config Loader & files() Endpoints',
        paragraphs: [
          "On Node.js 22+, Vite 8 loads `vite.config.ts` natively (`configLoader: native`): local `.ts` imports must include the `.ts` extension, and JSON imports require `with { type: 'json' }`.",
          'Generate site-wide endpoints (`llms.txt`, `rss.xml`, `robots.txt`, search indexes) inside `vueStatic({ files })` so dev mode serves the right `Content-Type` with zero client bundle leakage.',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import siteMeta from './src/data/site-meta.json' with { type: 'json' }
import { buildLlmsTxt, buildSearchIndexJson } from './src/data/static-endpoints.ts'

export default defineConfig({
  plugins: [
    vueStatic({
      files: () => ({
        'llms.txt': buildLlmsTxt(siteMeta),
        'assets/search-index.json': buildSearchIndexJson(),
      }),
    }),
  ],
})`,
        },
      },
      {
        id: 'build-diagnostics-and-gates',
        heading: 'Build Audits & Static Gates',
        paragraphs: [
          'At the end of `vite build`, an Oxc AST pass scans emitted outputs for size and bundling regressions and links warnings back to source files. Promote any rule to an error via `diagnostics.rules` or `strictStatic` (see [Diagnostics, CLI & Extensions](../api/diagnostics-and-cli.html)):',
        ],
        table: {
          headers: ['Check', 'Default Threshold / Behavior', 'Recommended Fix'],
          rows: [
            [
              'Inline constants & init props',
              'Warns above `16 KB` per file',
              'Move large data to a static JSON endpoint and `fetch()` on demand',
            ],
            [
              'Page script size (`LARGE_PAGE_SCRIPT`)',
              'Warns when a page entry, local closure, or component chunk exceeds `48 KB` (`largePageScriptThreshold`)',
              'Avoid capturing large static datasets in `computed`/handlers; fetch JSON lazily',
            ],
            [
              'Large image assets (`LARGE_IMAGE_ASSET`)',
              'Warns when emitted or `public/` images exceed `500 KB` (`largeImageThreshold`)',
              'Compress images or transcode to WebP / AVIF',
            ],
            [
              'Bare side-effect `vendor` imports',
              'Warns when build-only packages leak into browser module graphs',
              'Split build-time helpers and browser utilities into separate `.ts` files',
            ],
            [
              '`strictStatic` / `reportStatic`',
              'Emits `[STRICT_STATIC_VIOLATION]` if protected routes emit `<script>`',
              'Enable on pure static landing/doc routes and inspect attribution',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'best-practices',
    ...enDocMeta['best-practices']!,
    sections: [
      {
        id: 'static-dynamic-splitting',
        heading: 'Keep Reactive State in Leaf Islands',
        paragraphs: [
          'The single highest-leverage habit is **never putting reactive state inside large layouts or full-page templates**. Keep navigation shells, article bodies, and cards pure static (0 B JS), and extract only interactive controls into leaf child components.',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/pricing.vue',
          content: `<script setup lang="ts">
import BillingToggle from '@/components/BillingToggle.vue'
import PricingCard from '@/components/PricingCard.vue'

const plans = [
  { name: 'Starter', price: 'Free' },
  { name: 'Team', price: 'Custom' },
]
</script>

<template>
  <main>
    <header>
      <h1>Plans</h1>
      <!-- Only this leaf island emits ESM; everything else is 0 B static HTML -->
      <BillingToggle />
    </header>
    <PricingCard v-for="plan in plans" :title="plan.name" :price="plan.price" />
  </main>
</template>`,
        },
      },
      {
        id: 'avoid-runtime-prop-bloat',
        heading: 'Avoid Client Prop Serialization Bloat',
        paragraphs: [
          'If an interactive component reads large props (such as full source strings or highlighted HTML arrays) inside an event handler or `computed()`, the compiler must serialize those props into client JS.',
          'Instead, read rendered DOM content directly (e.g. `pre code` `textContent` for a copy button) or move large lists into a lazy-fetched static JSON endpoint.',
        ],
        code: {
          lang: 'vue',
          title: 'Read rendered DOM instead of serializing large code props',
          content: `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'

const panelHost = useTemplateRef<HTMLElement>('panelHost')

async function copyCode() {
  const text = panelHost.value?.querySelector('pre code')?.textContent ?? ''
  if (text) await navigator.clipboard.writeText(text)
}
</script>

<template>
  <div ref="panelHost">
    <pre><code>...</code></pre>
    <button type="button" @click="copyCode">Copy</button>
  </div>
</template>`,
        },
      },
      {
        id: 'split-node-and-browser-utils',
        heading: 'Separate Build-Time & Browser Modules',
        paragraphs: [
          'Never export build-time functions using `shiki`, `marked`, or `node:fs` alongside browser helpers in the same `.ts` file. Bundlers preserve bare side-effect imports conservatively, dragging build-only libraries into `assets/js/vendor/`.',
          'Keep highlighting and data loading in `.paths.ts` or build-only modules (such as `src/data/highlight.ts`), and ensure browser utilities import only Node-free modules.',
        ],
      },
      {
        id: 'mpa-navigation-performance',
        heading: 'Native Multi-Page Navigation Speed',
        paragraphs: [
          'Rather than injecting a client-side DOM router, Vue Static Template relies on browser-native primitives to minimize page transition latency:',
        ],
        bullets: [
          '**Automatic `modulepreload`**: Traces `pages` → `components` → `vendor` edges and injects `<link rel="modulepreload">` to flatten ESM waterfalls.',
          '**Tiered `Speculation Rules`**: Standard internal links warm on hover; use `data-prerender="eager"` on sequential "Next" links, `data-prefetch="eager"` on top nav links, and `data-no-prerender` on heavy interactive pages.',
          '**`120 ms` View Transitions**: Multi-page sites automatically bundle `@view-transition` into shared CSS alongside 1–2 render-blocking CSS links (`common-[hash].css` + `pages/<page>-[hash].css`).',
          '**Lazy JSON for search**: Emit search indexes over 16 KB via `files()` and `fetch()` only when the search modal opens; use Pagefind for 100+ page portals (see [Static Site Search](./static-search.html)).',
        ],
      },
      {
        id: 'zero-runtime-checklist',
        heading: 'Pre-Release 3-Point Check',
        paragraphs: [
          'Run `pnpm build` and check these three signals to verify zero runtime bloat:',
        ],
        bullets: [
          'Pure static HTML files contain no `<script>` tags and no `<!--[-->` hydration comments.',
          'Static cards, badges, and layout shells do not appear in `assets/js/chunks/` (`compact`) or `assets/js/components/` (`readable`).',
          '`assets/js/vendor/` contains only genuine browser libraries—never `shiki` or `marked`.',
        ],
      },
    ],
  },
]
