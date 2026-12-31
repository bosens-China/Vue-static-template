import type { ApiPageDoc } from '../types.js'

export const pageMacrosApiPage: ApiPageDoc = {
  slug: 'page-macros',
  group: '单文件组件（SFC）',
  title: '页面与路由宏',
  summary:
    '用于页面组件与嵌套 layout.vue 的编译期元数据、页面上下文、类型安全站内链接和布局自动注入 Props。',
  importHint: "import { definePageMeta, usePage, href } from 'vite-plugin-vue-static'",
  items: [
    {
      id: 'define-page-meta',
      name: 'definePageMeta(meta)',
      badge: '编译期专用宏 · 0 B',
      keywords: 'i18n locales seo head lang canonical',
      summary:
        '在页面组件（`src/pages/**/*.vue`）中声明静态 HTML 头部元数据与单页多语言范围，构建期自动提取并擦除。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function definePageMeta(meta: PageMeta): void`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 PageMeta 类型定义',
        content: `interface PageMeta {
  title?: string
  description?: string
  lang?: string
  canonical?: string
  meta?: Record<string, string>
  links?: ReadonlyArray<Record<string, string>>
  locales?: false | readonly RegisteredLocale[]
}`,
      },
      details: [
        '必须传入静态对象字面量（不支持展开运算符或计算属性名）。',
        '字段值支持字符串字面量、构建期可静态求值的常量、入口 props 以及模板字符串。',
        "`locales` 仅接受静态字面量 `false` 或语言代码字面量数组（如 `['zh']`），用于退出多语言或限定生成子集，且禁止在 `layout.vue` 中声明。",
        '引用 `ref`/`computed`、浏览器运行时全局对象（如 `window`/`document`）或求值结果非字符串时抛出 `INVALID_PAGE_META`。',
        '对于批量路由页，同目录 `.paths.ts` 返回的 `meta` 会合并覆盖组件内的静态声明；未声明的字段按插件 `i18n.htmlLangs` 和 `metaDefaults` 兜底。',
      ],
      tables: [
        {
          headers: ['字段', '类型', '注入目标'],
          rows: [
            ['`title?`', '`string`', '替换 `<title>`，并同步注入祖先 `layout.vue` 的 `pageTitle`'],
            ['`description?`', '`string`', '写入 `<meta name="description" content="...">`'],
            [
              '`lang?`',
              '`string`',
              '设置 `<html lang="...">` 属性（已配 `i18n.htmlLangs` 时可省略）',
            ],
            ['`canonical?`', '`string`', '生成 `<link rel="canonical" href="...">`'],
            [
              '`meta?`',
              '`Record<string, string>`',
              '生成自定义 `<meta>`（`og:` / `article:` 自动使用 `property`）',
            ],
            [
              '`links?`',
              '`ReadonlyArray<Record<string, string>>`',
              '生成自定义 `<link>`（如 `alternate`、`hreflang`）',
            ],
            [
              '`locales?`',
              '`false | readonly RegisteredLocale[]`',
              '单页退出多语言（`false`）或限定生成的语言子集；仅静态字面量，禁用于 `layout.vue`',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'vue',
          title: '结合构建期常量与模板字符串声明页面 SEO',
          content: `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
import { LATEST_ISSUE } from '@/data/issues'

definePageMeta({
  title: \`第 \${LATEST_ISSUE.issue} 期 · Vue Static Template\`,
  description: LATEST_ISSUE.summary,
  lang: 'zh-CN',
  meta: {
    'og:type': 'article',
  },
})
</script>`,
        },
      ],
      seeAlso: [
        {
          label: 'vueStatic({ metaDefaults, site })',
          path: 'framework/api/vite-plugin.html#vue-static',
        },
        {
          label: '批量路由 .paths.* 覆盖 meta',
          path: 'framework/api/routing-and-endpoints.html#batch-paths',
        },
      ],
    },
    {
      id: 'use-page',
      name: 'usePage<Frontmatter>()',
      badge: '编译期专用宏 · 0 B',
      keywords: 'i18n locale locales defaultLocale alternates pathname params',
      summary:
        '读取当前页面在构建期解析的完整上下文，包含路由路径、动态参数、多语言信息、Frontmatter 和 Markdown 标题列表。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function usePage<
  Frontmatter extends object = Record<string, unknown>,
>(): PageContext<Frontmatter>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 PageContext 与 PageHeading 类型定义',
        content: `interface PageContext<
  Frontmatter extends object = Record<string, unknown>,
> {
  pathname: string
  route: string
  params: Record<string, string>
  rootPrefix: string
  base: string
  site?: string
  url?: string
  meta?: PageMeta
  frontmatter: Frontmatter
  headings: readonly PageHeading[]
  // 启用 vueStatic({ i18n }) 后自动收窄为非可选的 RegisteredLocale 字段
  locale?: RegisteredLocale
  locales?: readonly RegisteredLocale[]
  defaultLocale?: RegisteredLocale
  alternates?: Partial<Record<RegisteredLocale, string>>
}

// @vue-static-template/core 规范名称为 PageHeading；
// vite-plugin-vue-static 同时以 ContentHeading 别名重导出
interface PageHeading {
  depth: number
  text: string
  id: string
}`,
      },
      details: [
        '仅允许在 `<script setup lang="ts">` 顶层无参调用，支持整体赋值（`const page = usePage()`）和单层对象解构（如 `const { locale, pathname } = usePage()`）；不支持嵌套解构、剩余属性（`...rest`）或直接将返回值传入其他函数（否则触发 `INVALID_USE_PAGE`）。',
        '泛型约束为 `extends object`，可直接传入普通 TS `interface`；配置 `vueStatic({ i18n })` 后，`locale`、`locales`、`defaultLocale` 和 `alternates` 自动收窄为确定存在的类型。',
        '访问不存在的键会在编译期报 `UNKNOWN_PAGE_PROPERTY`；纯静态页面保持 0 B JS，交互组件中仅序列化实际访问到的键。',
        '`page.headings` 在 `layout.vue` 中同样可用，便于构建期 0 B 渲染 Markdown 文章目录。',
      ],
      tables: [
        {
          headers: ['属性', '类型', '说明'],
          rows: [
            ['`pathname` / `route`', '`string`', '当前页面的标准化访问路径与逻辑路由模式'],
            ['`params`', '`Record<string, string>`', '动态批量路由 `[param]` 的键值映射'],
            ['`rootPrefix` / `base`', '`string`', '到站点根目录的相对前缀与 Vite `base` 配置'],
            [
              '`site` / `url`',
              '`string | undefined`',
              '配置 `vueStatic({ site })` 时自动计算的完整规范 URL',
            ],
            [
              '`meta`',
              '`PageMeta | undefined`',
              '合并 `definePageMeta`、`.paths` 和 `metaDefaults` 后的元数据',
            ],
            [
              '`locale` / `locales` / `defaultLocale`',
              '`RegisteredLocale` / `readonly RegisteredLocale[]`',
              '启用 `i18n` 时的当前语言、已配置语言列表与默认语言（单语站点为可选）',
            ],
            [
              '`alternates`',
              '`Partial<Record<RegisteredLocale, string>>`',
              '当前页面实际存在的各语言版本相对链接映射，可直接用于语言切换器',
            ],
            ['`frontmatter`', '`Frontmatter`', '内容扩展（如 Markdown）注入的 Frontmatter 对象'],
            [
              '`headings`',
              '`readonly PageHeading[]`',
              'Markdown 标题列表（`depth`、`text` 和 `id`）；非内容页为 `[]`',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'vue',
          title: '在布局中读取 Frontmatter 与构建期文章目录',
          content: `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'

interface PostFrontmatter {
  title?: string
}

const page = usePage<PostFrontmatter>()
const toc = page.headings.filter((h) => h.depth <= 3)
</script>

<template>
  <aside v-if="toc.length > 0">
    <a v-for="item in toc" :href="'#' + item.id">{{ item.text }}</a>
  </aside>
  <main>
    <h1>{{ page.frontmatter.title ?? page.pathname }}</h1>
    <slot />
  </main>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: 'Recipes · 博客目录、上一篇/下一篇与分页',
          path: 'framework/docs/recipe-blog.html',
        },
        { label: 'href() 站内链接', path: 'framework/api/page-macros.html#href' },
      ],
    },
    {
      id: 'href',
      name: 'href(route, params?)',
      badge: '编译期专用宏',
      keywords: 'i18n href.locale singleLocaleRoutes locales',
      summary: '结合当前页面的 `rootPrefix`、`cleanUrls` 和 `i18n` 解析类型安全的站内链接。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `interface HrefFunction {
  <R extends HrefRoutePattern>(route: R, ...params: HrefParamsTuple<R>): string
  locale<R extends HrefRoutePattern>(
    targetLocale: RegisteredLocale,
    route: R,
    ...params: HrefParamsTuple<R>
  ): string
}

declare const href: HrefFunction`,
      },
      details: [
        '静态参数调用在编译期直接折叠为字符串字面量（0 B JS）；仅当 `params` 依赖运行时响应式值时才按需注入轻量浏览器辅助函数。',
        "零参数静态路由只需传入 1 个参数（如 `href('/')`、`href('/about')`）；动态路由需传入匹配的 `params` 对象（如 `href('/docs/[slug]', { slug: 'syntax' })`）。",
        '启用 `i18n` 后，`href()` 自动为目标路由补齐当前语言前缀；若目标路由声明了 `locales: false` 或仅在单一语言中存在（如单语频道页），会自动回退到实际存在的路径而不误加当前语言前缀。',
        "`href.locale(targetLocale, route, params?)` 用于显式生成指向指定语言的站内链接（如语言切换器在目标页缺失翻译时兜底跳转 `href.locale(nextLocale, '/')`）。",
        '路由与语言签名由 `.vue-static/routes.d.ts` 通过 `declare global` 增强 `VueStaticRouteRegistry` 自动提供，拼写错误在 `tsc` 阶段直接报错。',
        '编译期专用宏，禁止在非 `.vue` 的 `.ts`/`.js` 模块中直接做运行时导入。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '静态、动态与跨语言路由链接',
          content: `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'

const homeHref = href('/')
const docHref = href('/docs/[slug]', { slug: 'quick-start' })
const enHomeHref = href.locale('en', '/')
</script>

<template>
  <nav>
    <a :href="homeHref">首页</a>
    <a :href="docHref">快速上手</a>
    <a :href="enHomeHref">English</a>
  </nav>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 嵌套布局、路由和动态批量页',
          path: 'framework/docs/layouts-and-routing.html',
        },
        { label: '指南 · TypeScript 7.1 类型检查', path: 'framework/docs/typescript.html' },
      ],
    },
    {
      id: 'layout-injected-props',
      name: 'layout.vue 内置 Props',
      badge: '布局自动注入 · 0 B',
      summary:
        '每个 `layout.vue` 均可通过 `defineProps` 声明 3 个构建期只读静态 props，用于渲染导航高亮、标题和相对链接。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `interface LayoutInjectedProps {
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}`,
      },
      details: [
        '全部在构建期求值并按需注入，不产生额外客户端脚本；嵌套多层 `layout.vue` 时每层均可独立声明。',
        '若布局需要同时读取 `params`、`frontmatter` 或 `headings`，建议直接改用 `usePage()`。',
      ],
      tables: [
        {
          headers: ['Prop 名称', '示例值', '说明'],
          rows: [
            ['`currentPath`', "`'/docs/syntax'`", '当前页面的标准化路由路径，适合判断导航激活态'],
            ['`pageTitle`', "`'快速上手 · 文档'`", '来自 `definePageMeta` 或 `.paths` 的页面标题'],
            [
              '`rootPrefix`',
              "`'./'`、` '../'` 或 `'/base/'`",
              '到站点根目录的精确相对前缀或显式 Vite `base`',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'vue',
          title: '在 src/pages/layout.vue 中使用内置 Props',
          content: `<script setup lang="ts">
const { currentPath = '/', pageTitle = '', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const homeHref = \`\${rootPrefix}index.html\`
const isDocs = currentPath.startsWith('/docs/')
</script>

<template>
  <header :data-page-title="pageTitle">
    <a :href="homeHref">首页</a>
    <span v-if="isDocs">文档频道</span>
  </header>
  <slot />
</template>`,
        },
      ],
      seeAlso: [
        { label: 'usePage() 完整页面上下文', path: 'framework/api/page-macros.html#use-page' },
        { label: '指南 · 嵌套布局与路由', path: 'framework/docs/layouts-and-routing.html' },
      ],
    },
  ],
}
