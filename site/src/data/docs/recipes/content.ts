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
      '在 markdown({ validateFrontmatter }) 里接入 Zod、Valibot 或自定义函数，页面渲染和 getPages() 共用同一份校验后的数据，错误带文件路径和路由。',
    sections: [
      {
        id: 'recipe-fm-why',
        heading: '把校验放在入口，而不是每个消费处',
        paragraphs: [
          '文章缺了 `date` 或把 `tags` 写成字符串，通常要等到列表页排序或渲染时才暴露。`validateFrontmatter` 是 `markdown()` 的一个可选钩子：每篇 `.md` 解析出 YAML 后先过一遍它，返回值就是后续所有地方看到的 frontmatter。',
          '钩子本身不依赖任何校验库，签名只有一个：`(data, context) => data | Promise<data>`。`context` 含 `filePath`、`route` 和 `slug`。校验失败时直接抛错即可，框架会转成 `INVALID_FRONTMATTER` 诊断，附上文件路径和路由。',
        ],
        table: {
          headers: ['能力', '说明'],
          rows: [
            ['校验与归一化', '返回值会替换原 frontmatter，可以补默认值、转换日期或裁剪未知字段'],
            [
              '单一事实来源',
              '`.md` 页面渲染、`usePage().frontmatter` 和 `getPages()` 使用同一份结果',
            ],
            ['零依赖', '内置不绑定 Zod 或 Valibot，换库只改一行'],
          ],
        },
      },
      {
        id: 'recipe-fm-zod',
        heading: '推荐写法：Zod',
        badge: '构建期',
        paragraphs: [
          '把 schema 放进独立的 `.ts` 模块，`vite.config.ts` 与 `src/data/posts.ts` 共用同一份类型。`parse` 抛出的 `ZodError` 会被包装进诊断信息。',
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
            // 只校验博客文章，其余页面原样放行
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
        id: 'recipe-fm-others',
        heading: 'Valibot 或手写函数',
        paragraphs: [
          '换成 Valibot 只需把 `postSchema.parse(data)` 改为 `v.parse(postSchema, data)`。不想引入依赖时，写一个返回数据或抛错的普通函数即可。',
        ],
        code: {
          lang: 'ts',
          title: '手写校验：无任何依赖',
          content: `import { markdown } from '@vue-static-template/markdown'

markdown({
  validateFrontmatter(data, { filePath }) {
    if (typeof data.title !== 'string' || data.title === '') {
      throw new Error(filePath + ' 缺少 title')
    }
    return { ...data, tags: Array.isArray(data.tags) ? data.tags : [] }
  },
})`,
        },
        tip: {
          title: '可以是异步的',
          body: '钩子允许返回 Promise，例如校验封面图是否存在或查询外部白名单。注意它会对每篇文章执行一次，不要在里面做耗时的网络请求。',
        },
      },
      {
        id: 'recipe-fm-verify',
        heading: '尽早暴露错误',
        paragraphs: [],
        bullets: [
          '`vue-static check --full` 会跑一遍同样的校验，适合放进 CI 或 `verify` 脚本。',
          '`vite dev` 中改坏 frontmatter 会在浏览器遮罩层和终端同时给出路径与路由。',
          '想把 frontmatter 类型传给 `usePage<PostFrontmatter>()` 和 `getPages<PostFrontmatter>()`，直接复用 `z.infer` 得到的类型即可。',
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
      '用 src/pages 下的 .ts 文件端点输出 rss.xml 与 sitemap.xml，复用 getPages() 的同一份文章数据；站内搜索方案见静态搜索接入建议。',
    sections: [
      {
        id: 'recipe-feed-rss',
        heading: 'RSS：src/pages/rss.xml.ts',
        paragraphs: [
          '`src/pages/` 下的 `.ts` 文件如果默认导出字符串（或返回字符串的函数），构建时就会按文件名写入 `dist/`，开发期按扩展名自动设置 `Content-Type`。它在 Node.js 中执行，可以放心使用任意构建期依赖。',
        ],
        code: {
          lang: 'ts',
          title: 'src/pages/rss.xml.ts',
          content: `import { posts } from '@/data/posts'

const SITE = 'https://example.com'

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';')
}

export default function buildRss(): string {
  const items = posts
    .slice(0, 20)
    .map(
      (post) => [
        '<item>',
        '<title>' + escapeXml(post.frontmatter.title) + '</title>',
        '<link>' + SITE + post.route + '</link>',
        '<pubDate>' + new Date(post.frontmatter.date).toUTCString() + '</pubDate>',
        '</item>',
      ].join(''),
    )
    .join('')

  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel><title>我的博客</title><link>' + SITE + '</link>' +
    items +
    '</channel></rss>'
  )
}`,
        },
      },
      {
        id: 'recipe-feed-sitemap',
        heading: 'Sitemap 和 robots.txt：一次产出多个文件',
        paragraphs: [
          '一个端点要产出多份文件时，默认导出 `{ [path]: content }` 映射即可（和 `vueStatic({ files })` 的格式相同）。下面的 `src/pages/seo.ts` 同时输出 `sitemap.xml` 和 `robots.txt`。',
        ],
        code: {
          lang: 'ts',
          title: 'src/pages/seo.ts',
          content: `import { posts } from '@/data/posts'

const SITE = 'https://example.com'

export default function buildSeoFiles(): Record<string, string> {
  const urls = ['/', '/blog/', ...posts.map((post) => post.route)]
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((url) => '<url><loc>' + SITE + url + '</loc></url>').join('') +
    '</urlset>'

  return {
    'sitemap.xml': sitemap,
    'robots.txt': 'User-agent: *\\nAllow: /\\nSitemap: ' + SITE + '/sitemap.xml\\n',
  }
}`,
        },
        tip: {
          title: '子目录部署时的 URL',
          body: 'RSS 与 Sitemap 需要绝对地址，所以示例里直接写站点根地址；若站点部署在 /repo/ 子路径，请把 SITE 改成包含子路径的完整前缀。页面内的相对链接仍交给 href() 处理。',
        },
      },
      {
        id: 'recipe-feed-search',
        heading: '站内搜索',
        paragraphs: [
          '搜索索引是同一类静态数据端点：`src/pages/search-index.json.ts` 返回精简 JSON，浏览器在用户第一次打开搜索框时再 `fetch()`。100 页以内轻量方案与 Pagefind 方案详见 [静态搜索接入建议](./static-search.html)。',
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
      '核心不绑定 sharp 等原生二进制依赖。常规场景用原生 <img> + loading="lazy" + 可选 imageDimensions: true 零依赖消除布局抖动，需要 WebP/AVIF 转码或响应式 srcset 时直接搭配 vite-imagetools 和 <picture>。',
    sections: [
      {
        id: 'recipe-images-default',
        heading: '默认推荐：原生 <img> + imageDimensions: true',
        paragraphs: [
          '绝大多数博客、官网和文档站不需要重型图片管线。开启 `vueStatic({ imageDimensions: true })` 后，插件会在构建和开发期使用零依赖纯 JS 图片头解析器（支持 PNG、含 EXIF 方向的 JPEG、GIF、WebP、AVIF 和 SVG），为省略了尺寸的 `.vue` 静态 `<img>` 和 Markdown 本地图片自动补齐整数 `width` 和 `height` 属性。',
          '显式写了 `width` 或 `height` 的图片保持原样，首屏主图建议省略 `loading="lazy"`（可按需加 `fetchpriority="high"`），首屏外的图片加上 `loading="lazy"` 和 `decoding="async"`。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'vite.config.ts：开启零 CLS 尺寸自动补齐',
            content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      // 默认 false；开启后零依赖自动为本地静态 <img> 补齐整数 width/height
      imageDimensions: true,
    }),
  ],
})`,
          },
          {
            lang: 'vue',
            title: 'src/components/GalleryCard.vue：首屏外懒加载图片（0 B JS）',
            content: `<script setup lang="ts">
import coverImg from '@/assets/cover.png'
</script>

<template>
  <!-- 开启 imageDimensions: true 后自动补齐 width 和 height -->
  <img :src="coverImg" alt="产品封面" loading="lazy" decoding="async" class="w-full h-auto" />
</template>`,
          },
        ],
      },
      {
        id: 'recipe-images-diagnostics',
        heading: '体积和尺寸诊断规则',
        paragraphs: [
          "`LARGE_IMAGE_ASSET` 默认开启告警；`MISSING_IMAGE_DIMENSIONS` 和 `OVERSIZED_IMAGE_DIMENSIONS` 默认关闭（`'off'`），按需在 `diagnostics.rules` 中打开，避免给无需强制尺寸审计的小项目增加扫描开销。",
        ],
        table: {
          headers: ['规则码', '默认级别', '触发条件与说明'],
          rows: [
            [
              '`LARGE_IMAGE_ASSET`',
              '`warn`',
              '构建产物或 `public/` 中的图片超过 `largeImageThreshold`（默认 `500 KB`）',
            ],
            [
              '`MISSING_IMAGE_DIMENSIONS`',
              '`off`',
              '显式开启后，检查本地 `<img>` 是否缺少整数 `width` 或 `height` 属性',
            ],
            [
              '`OVERSIZED_IMAGE_DIMENSIONS`',
              '`off`',
              '显式开启后，检查本地 `<img>` 原始像素宽或高是否超过 `4096 px`',
            ],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts：按需开启图片审计门禁',
          content: `vueStatic({
  imageDimensions: true,
  largeImageThreshold: 300 * 1024,
  diagnostics: {
    rules: {
      LARGE_IMAGE_ASSET: 'warn',
      MISSING_IMAGE_DIMENSIONS: 'error',
      OVERSIZED_IMAGE_DIMENSIONS: 'warn',
    },
  },
})`,
        },
      },
      {
        id: 'recipe-images-imagetools',
        heading: '进阶：搭配 vite-imagetools 和 <picture> 按需转码',
        paragraphs: [
          '核心编译器刻意不绑定 `sharp`、`libvips` 等原生二进制依赖，避免拉高安装体积、拖慢 CI 或引入平台编译失败。当站点确实需要构建期 WebP/AVIF 转码、缩放或多分辨率 `srcset` 时，直接按 Vite 生态标准接入 `vite-imagetools`，再配合原生 `<picture>` 元素输出。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '按需安装 vite-imagetools',
            content: 'pnpm add -D vite-imagetools',
          },
          {
            lang: 'ts',
            title: 'vite.config.ts：注册 imagetools 插件',
            content: `import { defineConfig } from 'vite'
import { imagetools } from 'vite-imagetools'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [imagetools(), vueStatic({ imageDimensions: true })],
})`,
          },
          {
            lang: 'vue',
            title: 'src/components/HeroPicture.vue：输出 AVIF、WebP 和回退图',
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
        ],
        tip: {
          title: '保持纯静态 0 B JS',
          body: '以上写法全部在构建期完成，不会引入客户端图片懒加载脚本或运行时组件。',
        },
      },
    ],
  },
]
