import type { ApiPageDoc } from '../types.js'

export const markdownApiPage: ApiPageDoc = {
  slug: 'markdown',
  group: '官方扩展与底层包',
  title: '@vue-static-template/markdown',
  summary:
    '可选官方 Markdown 内容扩展包（独立依赖 marked 和 yaml）。通过 extensions: [markdown()] 接入 .md 页面、Frontmatter、编译期组件映射与构建期元信息查询 getPages()。',
  importHint: "import { markdown } from '@vue-static-template/markdown'",
  items: [
    {
      id: 'markdown',
      name: 'markdown(options?)',
      badge: 'ContentExtension',
      summary:
        '创建 Markdown 内容扩展实例，让 `src/pages/` 下的 `.md` 文件参与目录路由、嵌套布局和 `vue-static check --full` 检查。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function markdown(options?: MarkdownExtensionOptions): ContentExtension`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 MarkdownExtensionOptions 完整接口',
        content: `type MarkdownHtmlPolicy = 'sanitize' | 'escape' | 'allow' | boolean
type MarkdownHighlightFn = (code: string, lang: string) => string | Promise<string>
type MarkdownFrontmatterValidator = (
  data: Record<string, unknown>,
  context: MarkdownFrontmatterContext,
) => Record<string, unknown> | Promise<Record<string, unknown>>

interface MarkdownExtensionOptions {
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

interface MarkdownFrontmatterContext {
  filePath: string
  route: string
  slug: string
}`,
      },
      details: [
        'YAML Frontmatter 中的 `title`、`description`、`lang`、`canonical`、`meta` 和 `links` 自动映射为 `PageMeta`；设为 `layout: false` 跳过祖先布局；未写 `title` 时回退为正文首个 `# H1`。',
        "默认启用 `html: 'sanitize'`，自动剥离高危标签（`script`、`iframe`、`object`、`style` 等）、事件属性、`srcdoc` 和危险 URL 协议；即使设为 `'escape'` 或 `false`，仍会拦截 Markdown 链接与图片中的危险协议。",
        '同路由同时存在 `foo.md` 与 `foo.vue` 时触发 `ROUTE_CONFLICT`；相对图片和媒体路径仅允许解析到项目根目录内（经 `realpath` 防路径穿越）。',
      ],
      tables: [
        {
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`frontmatter?`',
              '`boolean`（默认 `true`）',
              '解析顶部 YAML Frontmatter 并注入 `PageMeta` 和 `usePage().frontmatter`',
            ],
            ['`gfm?`', '`boolean`（默认 `true`）', '启用表格、删除线与任务列表等 GFM 语法'],
            [
              '`headingIds?`',
              '`boolean`（默认 `true`）',
              '为标题生成确定性 Unicode `id` 并提取 `headings`',
            ],
            [
              '`html?`',
              "`'sanitize' | 'escape' | 'allow' | boolean`（默认 `'sanitize'`）",
              '控制正文原始 HTML 安全策略',
            ],
            [
              '`highlight?`',
              '`false | MarkdownHighlightFn`（默认 `false`）',
              '可选同步或异步代码高亮回调（如接入 Shiki）',
            ],
            [
              '`components?`',
              '`MarkdownComponentsOption`',
              '将 `code`、`blockquote`、`table`、`img` 和 `a` 编译期映射为 Vue SFC',
            ],
            [
              '`containers?`',
              '`Record<string, MarkdownContainerMapping>`',
              '将自定义 `:::name ... :::` 容器编译期映射为 Vue SFC',
            ],
            [
              '`validateFrontmatter?`',
              '`MarkdownFrontmatterValidator`',
              '校验与归一化 Frontmatter，失败自动转为 `INVALID_FRONTMATTER` 诊断',
            ],
            [
              '`extensions?`',
              "`readonly string[]`（默认 `['.md']`）",
              '指定扩展接管的文件后缀列表',
            ],
            [
              '`cache?`',
              '`boolean | string`（默认 `false`）',
              '持久化渲染缓存（`true` 写入 `node_modules/.cache/vue-static/markdown`，字符串路径自动隔离至 `.vue-static-markdown/` 子目录）',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: 'vite.config.ts 接入 Markdown 扩展',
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
          cache: true,
        }),
      ],
    }),
  ],
})`,
        },
      ],
      seeAlso: [
        {
          label: 'Recipes · 博客目录、上一篇/下一篇与分页',
          path: 'framework/docs/recipe-blog.html',
        },
        { label: 'usePage().headings 构建期目录', path: 'framework/api/page-macros.html#use-page' },
      ],
    },
    {
      id: 'markdown-components',
      name: 'components 与 containers',
      badge: '编译期组件映射',
      summary:
        '将 Markdown 元素（`code`、`blockquote`、`table`、`img`、`a`）或自定义 `:::name` 容器在编译期直接映射为零 VDOM Vue SFC 组件。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type MarkdownComponentKey = 'code' | 'blockquote' | 'table' | 'img' | 'a'

type MarkdownComponentMapping<Ctx> =
  | string
  | {
      component: string
      props?: (ctx: Ctx) => Record<string, unknown>
    }

type MarkdownContainerMapping =
  | string
  | {
      component: string
      props?: (ctx: MarkdownContainerContext) => Record<string, unknown>
    }`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看各元素与容器上下文类型',
        content: `interface MarkdownCodeComponentContext {
  code: string
  lang: string
  meta: string
  title?: string
  attrs: Record<string, string | boolean>
  highlightedHtml?: string
}
interface MarkdownBlockquoteComponentContext { html: string; text: string }
interface MarkdownTableComponentContext { html: string }
interface MarkdownImgComponentContext { src: string; alt: string; title?: string }
interface MarkdownLinkComponentContext { href: string; title?: string; text: string; isExternal: boolean }
interface MarkdownContainerContext {
  name: string
  title?: string
  params: string
  attrs: Record<string, string | boolean>
  body: string
}`,
      },
      details: [
        '支持字符串简写（使用默认 props）或 `{ component, props }` 对象自定义 props 转换；路径支持 `@/` 别名和 npm 包子路径。',
        '普通正文自动通过 `v-pre` 隔离，确保文档示例里的 `{{ count }}` 或 `v-if` 不会触发模板求值（最终 HTML 不保留 `v-pre`）。',
        '纯静态映射组件保持 0 B JS（兼容 `strictStatic: true`）；交互映射组件自动去重拆为共享 `assets/js/components/*.js`。',
        '配置了 `highlight` 时，每个围栏代码块仅高亮一次并通过 `highlightedHtml` 注入组件上下文。',
      ],
      tables: [
        {
          headers: ['目标', '默认 props（字符串简写）', '默认插槽'],
          rows: [
            ['`code`', '`{ code, lang, title?, highlightedHtml? }`', '无'],
            ['`blockquote`', '`{}`', '内部渲染后的 Markdown'],
            ['`table`', '`{}`', '渲染后的 `<table>...</table>`'],
            ['`img`', '`{ src, alt, title? }`（已完成路径重写与校验）', '无'],
            ['`a`', '`{ href, title? }`（已完成路径重写与校验）', '行内内容'],
            [
              '`containers[name]`',
              '`{ name, title?, params, attrs }`',
              '递归渲染后的内部 Markdown',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: '映射代码块与自定义提示容器',
          content: `markdown({
  highlight: (code, lang) => highlightToHtml(code, lang),
  components: {
    code: '@vue-static-template/lulu/LuCodeBlock.vue',
  },
  containers: {
    tip: {
      component: '@vue-static-template/lulu/LuAlert.vue',
      props: ({ title }) => ({ variant: 'info', title }),
    },
  },
})`,
        },
      ],
    },
    {
      id: 'validate-frontmatter',
      name: 'validateFrontmatter(data, context)',
      badge: '校验钩子',
      summary: '在 `.md` 解析出 YAML Frontmatter 后执行的校验与归一化钩子，不绑定特定校验库。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type MarkdownFrontmatterValidator = (
  data: Record<string, unknown>,
  context: { filePath: string; route: string; slug: string },
) => Record<string, unknown> | Promise<Record<string, unknown>>`,
      },
      details: [
        '返回值自动缓存并同时用于页面渲染、`usePage().frontmatter` 和 `getPages()`。',
        '校验失败直接抛错，扩展会将其转换为携带文件路径与路由的 `INVALID_FRONTMATTER` 诊断。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '搭配 Zod 校验博客 Frontmatter 并补默认值',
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
      seeAlso: [
        { label: 'Recipes · Frontmatter 校验', path: 'framework/docs/recipe-frontmatter.html' },
      ],
    },
    {
      id: 'get-pages',
      name: 'getPages<Frontmatter>(glob?, options?)',
      badge: '构建期内容查询',
      summary:
        '在 `src/data/*.ts` 或 `.paths.ts` 中按 glob 查询 Markdown 页面的轻量元信息列表，不返回全文 HTML 以防列表页脚本膨胀。',
      signature: {
        lang: 'ts',
        title: '类型签名（@vue-static-template/markdown/content）',
        content: `function getPages<
  Frontmatter extends object = Record<string, unknown>,
>(
  globPattern?: string,
  options?: GetPagesOptions,
): Promise<MarkdownPageEntry<Frontmatter>[]>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 MarkdownPageEntry 与 GetPagesOptions',
        content: `interface MarkdownPageEntry<
  Frontmatter extends object = Record<string, unknown>,
> {
  path: string
  route: HrefStaticRoutePattern
  slug: string
  locale?: RegisteredLocale
  frontmatter: Frontmatter
  excerpt: string
  headings: ContentHeading[]
}

interface GetPagesOptions {
  root?: string
  pagesDir?: string
  cleanUrls?: boolean
  base?: string | null
  frontmatter?: boolean
  gfm?: boolean
  headingIds?: boolean
  i18n?: MarkdownI18nConfig
  validateFrontmatter?: MarkdownFrontmatterValidator
}`,
      },
      details: [
        '推荐从 `@vue-static-template/markdown/content` 导入（主入口同步重导出）；泛型约束为 `extends object`，可直接传入普通 TS `interface`。',
        "支持前导 `./` 或 `/` 的 glob 写法（如 `getPages('./blog/**/*.md')`），在 Vite 构建和开发期自动继承 `markdown()` 配置并共享渲染缓存。",
      ],
      examples: [
        {
          lang: 'ts',
          title: 'src/data/articles.ts：按日期倒序读取博客列表',
          content: `import { getPages } from '@vue-static-template/markdown/content'

interface PostMeta {
  title?: string
  date?: string
  tags?: string[]
}

const posts = await getPages<PostMeta>('./blog/**/*.md')

export default posts.sort((a, b) =>
  (b.frontmatter.date ?? '').localeCompare(a.frontmatter.date ?? ''),
)`,
        },
      ],
      seeAlso: [{ label: 'Recipes · 博客目录与分页', path: 'framework/docs/recipe-blog.html' }],
    },
  ],
}
