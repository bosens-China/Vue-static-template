import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const contentRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-frontmatter',
    ...enDocMeta['recipe-frontmatter']!,
    sections: [
      {
        id: 'recipe-fm-why',
        heading: 'Goal',
        paragraphs: [
          'Catch missing fields or invalid dates when Markdown is parsed rather than crashing later while sorting post lists.',
          '`validateFrontmatter(data, context)` receives `filePath`, `route`, and `slug`, and its return value feeds page rendering, `usePage().frontmatter`, and `getPages()` (see [Markdown Extension](../api/markdown.html)).',
        ],
      },
      {
        id: 'recipe-fm-zod',
        heading: 'Complete Example (Zod)',
        paragraphs: [
          'Throw on validation errors and the plugin wraps them in an `INVALID_FRONTMATTER` diagnostic with the file path and route. Replace `postSchema.parse(data)` if you use Valibot or a custom function.',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/schemas/post.ts',
            content: `import { z } from 'zod'

export const postSchema = z.object({
  title: z.string().min(1),
  date: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/, 'Expected YYYY-MM-DD date'),
  description: z.string().max(160).optional(),
  tags: z.array(z.string()).default([]),
})

export type PostFrontmatter = z.infer<typeof postSchema>`,
          },
          {
            lang: 'ts',
            title: 'vite.config.ts',
            content: `import { markdown } from '@vue-static-template/markdown'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { postSchema } from './src/schemas/post'

export default defineConfig({
  plugins: [
    vueStatic({
      extensions: [
        markdown({
          validateFrontmatter(data, { route }) {
            return route.startsWith('/blog/') ? postSchema.parse(data) : data
          },
        }),
      ],
    }),
  ],
})`,
          },
        ],
      },
      {
        id: 'recipe-fm-pitfalls',
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Gate in CI early**: `vue-static check --full` runs the exact same frontmatter hook.',
          '**Share the inferred type**: Pass `PostFrontmatter` to both `usePage<PostFrontmatter>()` and `getPages<PostFrontmatter>()`.',
          '**Avoid slow I/O**: The hook may return a `Promise`, but it executes once per Markdown page—avoid network calls inside it.',
        ],
      },
    ],
  },
  {
    slug: 'recipe-feeds',
    ...enDocMeta['recipe-feeds']!,
    sections: [
      {
        id: 'recipe-feed-overview',
        heading: 'Goal',
        paragraphs: [
          'A `.ts` file under `src/pages/` default-exporting a string (or a function returning a string or file map) writes directly to `dist/` at build time with automatic `Content-Type` in dev. For search indexes, see [Static Site Search](./static-search.html).',
        ],
      },
      {
        id: 'recipe-feed-examples',
        heading: 'RSS & Sitemap Examples',
        paragraphs: [
          'Return a string for a single file, or return `{ [path]: content }` to emit multiple files such as `sitemap.xml` and `robots.txt` together.',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/rss.xml.ts',
            content: `import { posts } from '@/data/posts'

const SITE = 'https://example.com'
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')

export default function buildRss(): string {
  const items = posts
    .slice(0, 20)
    .map(
      (p) =>
        \`<item><title>\${esc(p.frontmatter.title)}</title><link>\${SITE}\${p.route}</link><pubDate>\${new Date(p.frontmatter.date).toUTCString()}</pubDate></item>\`,
    )
    .join('')

  return \`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>My Blog</title><link>\${SITE}</link>\${items}</channel></rss>\`
}`,
          },
          {
            lang: 'ts',
            title: 'src/pages/seo.ts',
            content: `import { posts } from '@/data/posts'

const SITE = 'https://example.com'

export default function buildSeoFiles(): Record<string, string> {
  const urls = ['/', '/blog/', ...posts.map((p) => p.route)]
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((u) => \`<url><loc>\${SITE}\${u}</loc></url>\`).join('') +
    '</urlset>'

  return {
    'sitemap.xml': sitemap,
    'robots.txt': \`User-agent: *\\nAllow: /\\nSitemap: \${SITE}/sitemap.xml\\n\`,
  }
}`,
          },
        ],
      },
      {
        id: 'recipe-feed-pitfalls',
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Include subpath base in absolute URLs**: RSS and Sitemap require full URLs; include `/repo` in `SITE` when deploying to a subpath.',
          '**Escape XML entities**: Titles and summaries can contain `&` or `<`; always escape before interpolating into XML.',
        ],
      },
    ],
  },
  {
    slug: 'recipe-images',
    ...enDocMeta['recipe-images']!,
    sections: [
      {
        id: 'recipe-images-default',
        heading: 'Zero-Dependency CLS Prevention (Default)',
        paragraphs: [
          'Enable `vueStatic({ imageDimensions: true })` to parse PNG, JPEG, GIF, WebP, AVIF, and SVG headers in pure JS and inject integer `width` and `height` onto local static `<img>` tags without `sharp`. See [Vite Plugin API](../api/vite-plugin.html).',
        ],
        table: {
          headers: ['Rule Code', 'Default Severity', 'Trigger'],
          rows: [
            [
              '`LARGE_IMAGE_ASSET`',
              '`warn`',
              'Image exceeds `largeImageThreshold` (default `500 KB`)',
            ],
            [
              '`MISSING_IMAGE_DIMENSIONS`',
              '`off`',
              'Local `<img>` is missing integer `width` / `height`',
            ],
            [
              '`OVERSIZED_IMAGE_DIMENSIONS`',
              '`off`',
              'Local `<img>` intrinsic dimensions exceed `4096 px`',
            ],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      imageDimensions: true,
      largeImageThreshold: 300 * 1024,
      diagnostics: {
        rules: { MISSING_IMAGE_DIMENSIONS: 'error' },
      },
    }),
  ],
})`,
        },
      },
      {
        id: 'recipe-images-imagetools',
        heading: 'Advanced: On-Demand Transcoding with vite-imagetools',
        paragraphs: [
          'When you need WebP/AVIF transcoding or responsive `srcset`, install `vite-imagetools`, register it before `vueStatic()` in `vite.config.ts`, and render a native `<picture>` element (0 B JS).',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/HeroPicture.vue',
          content: `<script setup lang="ts">
import heroAvif from '@/assets/hero.jpg?w=640;1280&format=avif&as=srcset'
import heroWebp from '@/assets/hero.jpg?w=640;1280&format=webp&as=srcset'
import heroFallback from '@/assets/hero.jpg?w=1280'
</script>

<template>
  <picture>
    <source type="image/avif" :srcset="heroAvif" sizes="(max-width: 768px) 100vw, 1280px" />
    <source type="image/webp" :srcset="heroWebp" sizes="(max-width: 768px) 100vw, 1280px" />
    <img :src="heroFallback" alt="Hero visual" fetchpriority="high" decoding="async" />
  </picture>
</template>`,
        },
      },
      {
        id: 'recipe-images-pitfalls',
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Do not lazy-load above-the-fold hero images**: Prefer `fetchpriority="high"` on the hero image and reserve `loading="lazy" decoding="async"` for below-the-fold images.',
          '**Explicit dimensions are preserved**: Any `<img>` with an author-supplied `width` or `height` keeps its explicit values.',
        ],
      },
    ],
  },
]
