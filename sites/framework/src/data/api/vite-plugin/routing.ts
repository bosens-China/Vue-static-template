import type { ApiPageDoc } from '../types.js'

export const routingAndEndpointsApiPage: ApiPageDoc = {
  slug: 'routing-and-endpoints',
  group: 'Vite 插件与工具链',
  title: '批量路由与静态端点',
  summary:
    '通过 definePaths() 和同目录 .paths.* 批量展开动态路由页，以及使用 .ts 端点和 files 选项在构建期产出任意静态文本或二进制文件。',
  importHint: "import { definePaths } from 'vite-plugin-vue-static'",
  items: [
    {
      id: 'define-paths',
      name: 'definePaths<Props, Params>(loader)',
      badge: '类型安全路由',
      keywords: 'i18n locale PagePathsContext',
      summary:
        '为 `[param].paths.ts` 提供类型安全包装，使批量路由的 `params`、`props` 与目标 `[param].vue` 共享类型校验。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function definePaths<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
>(
  paths: PagePathsLoader<Props, Params>,
): PagePathsLoader<Props, Params>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 TypedDynamicPagePathEntry 与 PagePathsLoader',
        content: `interface TypedDynamicPagePathEntry<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
> {
  params: Params
  props: Props
  meta?: PageMeta
}

type PagePathsContext = HasRegisteredLocales extends true
  ? { readonly locale: RegisteredLocale }
  : { readonly locale?: RegisteredLocale }

type PagePathsLoader<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
> =
  | readonly TypedDynamicPagePathEntry<Props, Params>[]
  | ((ctx: PagePathsContext) =>
      | readonly TypedDynamicPagePathEntry<Props, Params>[]
      | Promise<readonly TypedDynamicPagePathEntry<Props, Params>[]>)`,
      },
      details: [
        '`Props` 泛型约束为 `extends object`，可直接传入普通 TS `interface` 并与对应 `[param].vue` 的 `defineProps<Props>()` 共享。',
        '支持直接传入静态条目数组，或传入同步/异步加载函数（通过 Vite 8 单实例 `ModuleRunner` 在 Node.js 中执行，不落盘临时文件）。',
        '启用 `vueStatic({ i18n })` 后，加载函数按语言分别调用并接收 `{ locale }` 上下文（如 `definePaths(async ({ locale }) => ...)`）；未翻译语言返回 `[]` 即可跳过。',
        '可在加载函数中调用 `shiki`、`marked` 等任意 Node.js 内容库，且不会泄漏至浏览器产物。',
      ],
      examples: [
        {
          lang: 'ts',
          title: 'src/pages/docs/[slug].paths.ts',
          content: `import { definePaths } from 'vite-plugin-vue-static'
import type { ArticleProps } from '@/data/types'
import { loadArticles } from '@/data/docs'

export default definePaths<ArticleProps, { slug: string }>(async () => {
  const articles = await loadArticles()
  return articles.map((article) => ({
    params: { slug: article.slug },
    props: { article },
    meta: { title: \`\${article.title} · 文档\`, description: article.summary },
  }))
})`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 嵌套布局、路由和动态批量页',
          path: 'framework/docs/layouts-and-routing.html',
        },
        { label: 'definePageMeta()', path: 'framework/api/page-macros.html#define-page-meta' },
      ],
    },
    {
      id: 'batch-paths',
      name: '.paths.{ts,js,json} 约定',
      badge: '动态路由契约',
      summary:
        '当页面路径包含 `[param]`（如 `src/pages/blog/[slug].vue`）时，插件自动加载同目录的 `.paths.{ts,js,json}` 展开全部静态页面。',
      signature: {
        lang: 'ts',
        title: 'DynamicPagePathEntry',
        content: `interface DynamicPagePathEntry {
  params: Record<string, string>
  props?: Record<string, unknown>
  meta?: PageMeta
}`,
      },
      details: [
        '`.paths.ts` / `.paths.js` 默认导出数组或同步/异步函数，`.paths.json` 直接导出条目数组。',
        '执行期间支持链式本地 `.ts` 导入、自定义 `resolve.alias`，并保留准确的 `import.meta.dirname` 和 `import.meta.url`。',
        '漏传 `[param].vue` 声明的必填 `defineProps` 字段会触发 `MISSING_REQUIRED_PROP`（配置 `strictProps: true` 升级为错误）。',
      ],
      tables: [
        {
          headers: ['字段', '类型', '说明'],
          rows: [
            [
              '`params`',
              '`Record<string, string>`',
              '必填；填充路由中的 `[param]` 片段决定最终输出路径',
            ],
            ['`props?`', '`Record<string, unknown>`', '传给当前实例页面的静态初始 props'],
            ['`meta?`', '`PageMeta`', '合并覆盖组件内 `definePageMeta()` 的标题、描述与自定义标签'],
          ],
        },
      ],
      seeAlso: [
        { label: 'definePaths()', path: 'framework/api/routing-and-endpoints.html#define-paths' },
      ],
    },
    {
      id: 'ts-endpoints',
      name: '.ts 静态文件端点',
      badge: 'Node.js 构建与开发',
      summary:
        '在 `src/pages/` 下放置 `.ts` 文件（如 `rss.xml.ts` 或 `llms.ts`），构建期执行并输出对应静态文本、JSON 或二进制文件。',
      signature: {
        lang: 'ts',
        title: '端点导出类型',
        content: `type StaticFileValue =
  | string
  | Uint8Array
  | { content: string | Uint8Array; contentType?: string }

type StaticFilesMap = Record<string, StaticFileValue>`,
      },
      details: [
        '**单文件端点**：如 `src/pages/rss.xml.ts` 默认导出 `StaticFileValue` 或返回它的函数，输出为 `dist/rss.xml`。',
        '**多文件端点**：如 `src/pages/llms.ts` 默认导出 `StaticFilesMap` 或返回它的函数，一次产出多个路径文件。',
        '同目录下没有默认导出的辅助 `.ts` 模块会自动跳过，不作为端点输出。',
      ],
      examples: [
        {
          lang: 'ts',
          title: 'src/pages/search-index.json.ts',
          content: `import { getPages } from '@vue-static-template/markdown/content'

export default async function buildSearchIndex() {
  const posts = await getPages('./blog/**/*.md')
  return JSON.stringify(
    posts.map((p) => ({ route: p.route, title: p.frontmatter.title, excerpt: p.excerpt })),
  )
}`,
        },
      ],
      seeAlso: [
        {
          label: 'vueStatic({ files }) 虚拟静态文件',
          path: 'framework/api/routing-and-endpoints.html#files-option',
        },
      ],
    },
    {
      id: 'files-option',
      name: 'files 虚拟静态文件',
      badge: '插件选项',
      summary:
        '在 `vite.config.ts` 中通过 `vueStatic({ files })` 以 `{ [outputPath]: content }` 映射集中生成静态文件。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `files?: StaticFilesMap | (() => StaticFilesMap | Promise<StaticFilesMap>)`,
      },
      details: [
        '适合集中产出 `robots.txt`、`sitemap.xml`、`llms.txt`、`llms-full.txt` 或搜索索引 JSON。',
        '构建时自动写入 `dist/`，开发服务器按文件扩展名自动推断 `Content-Type`（也可通过 `{ content, contentType }` 显式指定）。',
      ],
      examples: [
        {
          lang: 'ts',
          title: 'vite.config.ts 中动态注册多个静态文件',
          content: `vueStatic({
  files: async () => ({
    'robots.txt': 'User-agent: *\\nAllow: /\\n',
    'assets/search-index.json': JSON.stringify(await buildSearchIndex()),
  }),
})`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · Vite 8 configLoader 与 files()',
          path: 'framework/docs/vite-build.html#vite8-config-loader-and-files',
        },
      ],
    },
  ],
}
