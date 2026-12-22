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
          '搜索索引是同一类静态数据端点：`src/pages/search-index.json.ts` 返回精简 JSON，浏览器在用户第一次打开搜索框时再 `fetch()`。100 页以内的轻量方案与 100 页以上的 Pagefind 方案，详见「静态搜索接入建议」。',
        ],
      },
    ],
  },
]
