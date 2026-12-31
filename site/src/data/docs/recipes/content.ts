import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const contentRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-frontmatter',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: 'Frontmatter 校验',
    summary:
      '在 markdown({ validateFrontmatter }) 中接入 Zod、Valibot 或自定义函数，让渲染与 getPages() 共用校验后的干净数据。',
    sections: [
      {
        id: 'recipe-fm-why',
        heading: '场景目标',
        paragraphs: [
          '缺字段或错误日期格式应当在解析入口直接报错，而不是等列表页排序时崩溃。`validateFrontmatter` 接收 `(data, context)`（含 `filePath`、`route`、`slug`），返回值会统一供应页面渲染、`usePage().frontmatter` 与 `getPages()`（完整签名见 [Markdown 扩展](../api/markdown.html)）。',
        ],
      },
      {
        id: 'recipe-fm-zod',
        heading: '完整示例（Zod）',
        paragraphs: [
          '校验失败直接抛错即可，框架会包装为带文件路径与路由的 `INVALID_FRONTMATTER` 诊断。若使用 Valibot 或手写校验，替换 `postSchema.parse(data)` 即可。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/schemas/post.ts',
            content: `import { z } from 'zod'

export const postSchema = z.object({
  title: z.string().min(1),
  date: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/, '日期格式应为 YYYY-MM-DD'),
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
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**放进 CI 提前拦截**：`vue-static check --full` 会执行相同的校验逻辑。',
          '**复用推导类型**：直接把 `PostFrontmatter` 传给 `usePage<PostFrontmatter>()` 和 `getPages<PostFrontmatter>()`。',
          '**避免慢 I/O**：钩子支持返回 `Promise`，但它会对每篇文章运行一次，不要在里面发起耗时网络请求。',
        ],
      },
    ],
  },
  {
    slug: 'recipe-feeds',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: 'RSS、Sitemap 和静态数据端点',
    summary:
      '用 src/pages/ 下的 .ts 文件端点输出 rss.xml、sitemap.xml 与 robots.txt，直接复用 getPages() 数据。',
    sections: [
      {
        id: 'recipe-feed-overview',
        heading: '场景目标',
        paragraphs: [
          '`src/pages/` 下的 `.ts` 文件默认导出字符串（或返回字符串/文件映射的函数），构建期即按文件名写入 `dist/`，开发期自动设置 `Content-Type`。站内搜索索引方案见 [静态搜索接入建议](./static-search.html)。',
        ],
      },
      {
        id: 'recipe-feed-examples',
        heading: 'RSS 与 Sitemap 示例',
        paragraphs: [
          '单文件直接返回字符串；一次产出多个文件（如 `sitemap.xml` 与 `robots.txt`）时返回 `{ [path]: content }` 对象。',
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

  return \`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>我的博客</title><link>\${SITE}</link>\${items}</channel></rss>\`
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
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**子目录部署请带完整前缀**：RSS 与 Sitemap 需要绝对 URL，部署在 `/repo/` 下时把 `SITE` 写成完整子路径地址。',
          '**XML 字段务必转义**：标题与摘要中可能含有 `&`、`<` 等字符，拼接前先做实体转义。',
        ],
      },
    ],
  },
  {
    slug: 'recipe-images',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '图片处理、防 CLS 和按需转码',
    summary:
      '核心不绑定 sharp。常规场景开启 imageDimensions: true 零依赖消除布局抖动，需要 WebP/AVIF 转码时搭配 vite-imagetools。',
    sections: [
      {
        id: 'recipe-images-default',
        heading: '零依赖防 CLS（默认推荐）',
        paragraphs: [
          '开启 `vueStatic({ imageDimensions: true })` 后，编译器会用纯 JS 图片头解析器（PNG、JPEG、GIF、WebP、AVIF、SVG）自动为省略尺寸的本地静态 `<img>` 补齐整数 `width` 和 `height`。完整选项见 [Vite 插件 API](../api/vite-plugin.html)。',
        ],
        table: {
          headers: ['规则码', '默认级别', '触发条件'],
          rows: [
            ['`LARGE_IMAGE_ASSET`', '`warn`', '图片超过 `largeImageThreshold`（默认 `500 KB`）'],
            [
              '`MISSING_IMAGE_DIMENSIONS`',
              '`off`',
              '检查本地 `<img>` 是否缺少整数 `width`/`height`',
            ],
            [
              '`OVERSIZED_IMAGE_DIMENSIONS`',
              '`off`',
              '检查本地 `<img>` 原始宽高是否超过 `4096 px`',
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
        heading: '进阶：搭配 vite-imagetools 按需转码',
        paragraphs: [
          '需要 WebP/AVIF 转码或多分辨率 `srcset` 时，安装 `vite-imagetools` 并在 `vite.config.ts` 中注册在 `vueStatic()` 之前，再配合原生 `<picture>` 输出（全程 0 B JS）。',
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
    <img :src="heroFallback" alt="站点主图" fetchpriority="high" decoding="async" />
  </picture>
</template>`,
        },
      },
      {
        id: 'recipe-images-pitfalls',
        heading: '避坑要点',
        paragraphs: [],
        bullets: [
          '**首屏主图不要加 `loading="lazy"`**：首屏大图建议改用 `fetchpriority="high"`，首屏外图片再加 `loading="lazy" decoding="async"`。',
          '**显式尺寸不会被覆盖**：手写了 `width` 或 `height` 的 `<img>` 会保持原值。',
        ],
      },
    ],
  },
]
