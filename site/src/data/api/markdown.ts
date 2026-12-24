import type { DocEntry } from '../doc-types.js'
import { markdownComponentsSections } from './markdown/components.js'

export const markdownApiDoc: DocEntry = {
  slug: 'markdown',
  group: '日常开发核心',
  badgeClass:
    'bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  title: '@vue-static-template/markdown',
  summary:
    '可选官方 Markdown 内容扩展包（独立依赖 marked 和 yaml，不绑定在核心编译器或 Vite 插件内）。通过 extensions: [markdown()] 接入 .md 页面、嵌套 layout.vue、YAML Frontmatter、标题锚点、相对链接和资源重写，以及构建期元信息查询 getPages()。',
  sections: [
    {
      id: 'markdown-extension',
      heading: 'markdown(options?)',
      badge: 'ContentExtension',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/markdown',
        content: `export function markdown(options?: MarkdownExtensionOptions): ContentExtension

export type MarkdownHtmlPolicy = 'sanitize' | 'escape' | 'allow' | boolean

export type MarkdownHighlightFn = (code: string, lang: string) => string | Promise<string>

export type MarkdownFrontmatterValidator = (
  data: Record<string, unknown>,
  context: MarkdownFrontmatterContext,
) => Record<string, unknown> | Promise<Record<string, unknown>>

export interface MarkdownExtensionOptions {
  frontmatter?: boolean
  gfm?: boolean
  headingIds?: boolean
  html?: MarkdownHtmlPolicy
  highlight?: false | MarkdownHighlightFn
  components?: MarkdownComponentsOption
  containers?: Record<string, MarkdownContainerMapping>
  extensions?: readonly string[]
  validateFrontmatter?: MarkdownFrontmatterValidator
  cache?: boolean | string
}

export interface MarkdownFrontmatterContext {
  filePath: string
  route: string
  slug: string
}`,
      },
      paragraphs: [
        "在 `vite.config.ts` 中传入 `vueStatic({ extensions: [markdown()] })` 即可让 `src/pages/` 下的 `.md` 文件直接参与约定式路由、嵌套 `layout.vue` 包裹和 `vue-static check --full` 检查。主入口仅导出 `markdown`、`getPages` 及公开类型（查询文章元信息推荐从 `@vue-static-template/markdown/content` 导入 `getPages`），并默认通过 `diagnosticCodes: ['INVALID_FRONTMATTER']` 向插件声明扩展诊断码。",
        'YAML Frontmatter 中的 `title`、`description`、`lang`、`canonical`、`meta` 和 `links` 会自动映射为 `PageMeta`；设为 `layout: false` 时跳过所有祖先布局输出独立 HTML；未写 `title` 时自动回退为正文第一个 `# H1` 标题。',
        '默认启用 `' +
          "`'sanitize'`" +
          '` 策略：自动移除高危标签（`script`、`iframe`、`object`、`embed`、`style`、`noscript`、`base`、`meta`、`applet`、`frame`、`frameset`、`animate`、`set`、`animateMotion`、`animateTransform`）、事件属性、`srcdoc` 和危险 URL 协议（先解码 HTML 实体再拦截 `javascript:`、`vbscript:`、`data:text/html`、`data:image/svg+xml` 和 `data:application/xhtml+xml`）。即使设为 `' +
          "`'escape'`" +
          '` 或 `false`，仍会拦截 Markdown 链接和图片语法里的危险协议。',
      ],
      table: {
        headers: ['选项', '类型和默认值', '说明'],
        rows: [
          [
            'frontmatter?',
            'boolean（默认 true）',
            '解析顶部 YAML Frontmatter 并映射 PageMeta 与 usePage().frontmatter',
          ],
          [
            'gfm?',
            'boolean（默认 true）',
            '启用 GitHub Flavored Markdown（表格、删除线和任务列表）',
          ],
          [
            'headingIds?',
            'boolean（默认 true）',
            '为标题生成确定性 Unicode id 属性并提取 headings 列表',
          ],
          [
            'html?',
            "'sanitize' | 'escape' | 'allow' | boolean（默认 'sanitize'）",
            "控制正文内原始 HTML 策略；'escape' 和 false 会转义原始 HTML，'allow' 和 true 原样保留",
          ],
          [
            'highlight?',
            'false | MarkdownHighlightFn（默认 false）',
            '可选同步或异步代码高亮回调（如接入 Shiki），返回渲染后的 HTML 字符串',
          ],
          [
            'components?',
            'MarkdownComponentsOption',
            '将 code、blockquote、table、img 和 a 编译期映射为 Vue SFC 组件（详见下方专节）',
          ],
          [
            'containers?',
            'Record<string, MarkdownContainerMapping>',
            '将自定义 :::name ... ::: 容器编译期映射为 Vue SFC 组件（详见下方专节）',
          ],
          [
            'validateFrontmatter?',
            '(data, context) => data | Promise<data>',
            '可选校验与归一化钩子，不绑定任何校验库（可接 Zod、Valibot 或手写函数）。返回值同时用于页面渲染、usePage().frontmatter 和 getPages()；抛出的错误会转换为带文件路径和路由的 INVALID_FRONTMATTER 诊断',
          ],
          [
            'extensions?',
            "readonly string[]（默认 ['.md']）",
            "指定由该扩展接管的文件扩展名列表（如 ['.md', '.mdx']）",
          ],
          [
            'cache?',
            'boolean | string（默认 false）',
            '可选跨构建持久化渲染缓存：true 写入 <root>/node_modules/.cache/vue-static/markdown，自定义路径（如 "./cache"）自动隔离写入 <dir>/.vue-static-markdown/vst-md-v1-<hash>.json，getCacheDirs() 仅忽略该隔离缓存子目录；单条缓存按 UTF-8 字节限制 2 MiB 并在裁剪前校验归属，按正文、渲染选项和依赖版本自动失效，损坏或只读目录静默回退重新渲染',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: 'vite.config.ts：接入官方 Markdown 扩展',
        content: `import { markdown } from '@vue-static-template/markdown'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      cleanUrls: true,
      extensions: [
        markdown({
          html: 'sanitize',
          headingIds: true,
        }),
      ],
    }),
  ],
})`,
      },
      tip: {
        title: '路由冲突与静态资源安全边界',
        body: '同一路由下若同时存在 foo.md 和 foo.vue，构建与 vue-static check 会报 ROUTE_CONFLICT。相对图片和媒体路径仅允许解析到项目根目录内的静态资源文件（通过 realpath 校验并拦截路径穿越和非媒体文件）。',
      },
    },
    ...markdownComponentsSections,
    {
      id: 'validate-frontmatter',
      heading: 'validateFrontmatter(data, context)',
      badge: '进阶按需',
      paragraphs: [
        '在 `markdown()` 选项里传入的可选钩子，每篇 `.md` 解析出 YAML 后先经过它并自动去重缓存，返回值就是页面渲染、`usePage().frontmatter` 和 `getPages()` 共同使用的 frontmatter。它不依赖任何校验库，`context` 提供 `filePath`、`route` 和 `slug`，可返回同步值或 `Promise`。',
        '校验失败直接抛错即可，框架会转换为带文件路径和路由的 `INVALID_FRONTMATTER` 诊断。完整的推荐写法见 Recipes「Frontmatter 校验」。',
      ],
      codes: [
        {
          lang: 'ts',
          title: 'validateFrontmatter：用 Zod 校验并补默认值',
          content: `import { markdown } from '@vue-static-template/markdown'
import { z } from 'zod'

const postSchema = z.object({
  title: z.string().min(1),
  date: z.string(),
  tags: z.array(z.string()).default([]),
})

markdown({
  validateFrontmatter(data, { route }) {
    return route.startsWith('/blog/') ? postSchema.parse(data) : data
  },
})`,
        },
      ],
    },
    {
      id: 'get-pages',
      heading: 'getPages(globPattern?, options?)',
      badge: 'Build-time Content Query',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/markdown/content',
        content: `export function getPages<
  Frontmatter extends object = Record<string, unknown>,
>(
  globPattern?: string,
  options?: GetPagesOptions,
): Promise<MarkdownPageEntry<Frontmatter>[]>

export interface MarkdownPageEntry<
  Frontmatter extends object = Record<string, unknown>,
> {
  path: string
  route: HrefStaticRoutePattern
  slug: string
  frontmatter: Frontmatter
  excerpt: string
  headings: ContentHeading[]
}

export interface GetPagesOptions {
  root?: string
  pagesDir?: string
  cleanUrls?: boolean
  base?: string | null
  frontmatter?: boolean
  gfm?: boolean
  headingIds?: boolean
  validateFrontmatter?: MarkdownFrontmatterValidator
}`,
      },
      paragraphs: [
        '从 `@vue-static-template/markdown/content` 导入的构建期内容索引查询函数，适合在 `src/data/*.ts` 数据模块或 `.paths.ts` 中聚合文章列表、标签归档和目录导航。',
        '返回值仅包含元信息（`path`、`route`、`slug`、`frontmatter`、`excerpt` 和 `headings`），默认不返回全文 HTML 或 Markdown 正文，避免把整站文章体积内联进列表页脚本。',
        "支持前导 `./` 或 `/` 的 glob 写法（如 `getPages('./blog/**/*.md')`），在 Vite 构建和开发期内通过共享上下文自动继承 `markdown()` 的自定义 `extensions`、`frontmatter`、`gfm`、`headingIds`、`html`、`cleanUrls` 和 `base` 配置，并与 `transformPage()` 共用渲染及 `components`/`containers` 管线缓存。",
      ],
      code: {
        lang: 'ts',
        title: 'src/data/articles.ts：查询博客文章元信息',
        content: `import { getPages } from '@vue-static-template/markdown/content'

interface PostMeta {
  title?: string
  date?: string
  tags?: string[]
}

const posts = await getPages<PostMeta>('./blog/**/*.md')

export default posts.sort((a, b) => (b.frontmatter.date ?? '').localeCompare(a.frontmatter.date ?? ''))`,
      },
    },
  ],
}
