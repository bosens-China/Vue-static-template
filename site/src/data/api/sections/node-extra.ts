import type { DocSection } from '../../doc-types'

export const nodeExtraSections: DocSection[] = [
  {
    id: 'create-node-resolver',
    heading: 'createNodeResolver(options?)',
    badge: '模块解析',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/node',
      content: `export interface NodeResolverOptions {
  rootDir?: string
  alias?: Record<string, string>
  rootPrefix?: string
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
}

export function createNodeResolver(options?: NodeResolverOptions): StaticDataResolver`,
    },
    paragraphs: [
      '`createNodeResolver()` 返回标准的 `StaticDataResolver`。它既是 `compileFile()` 的默认解析器，也可单独传给 `@vue-static-template/core` 的 `compilePage()`。',
      '解析器按前缀长度降序匹配自定义 `alias`，默认支持相对路径、根路径以及 `@/`（映射到 `<rootDir>/src/`），并原生支持 `<script setup>` 副作用 CSS 导入、`?raw`、`?url`、`?inline` 以及图片和字体等静态资源。',
    ],
    bullets: [
      '扩展名探测顺序为 `.vue`、`.ts`、`.mts`、`.mjs`、`.js`、`.cjs` 和 `.json`，同时支持目录 `index.*`、`.css` 与静态资源精确路径，以及 `.js` 回退 `.ts`、`.mjs` 回退 `.mts`。',
      '支持解析 `node_modules` 中的 `.vue` 源码包、`.css` 样式包和纯 ESM 包，按 `package.json` 的 `exports` 条件（`style`、`import`、`node` 和 `default`）及 `*` 通配符匹配。',
      '加载静态 `.ts` 和 `.mts` 模块时，自动擦除类型、处理 `.vue?raw`、`?raw`、`?inline` 与静态资源导入，并通过原生 ESM `import(data:...)` 执行（执行期保留准确的 `import.meta.url`、`import.meta.dirname` 和 `import.meta.filename`，支持属性访问、解构与整对象读取 `import.meta`；高频重载的内存边界见上文 `createCompiler()` 说明）。',
      '未提供 `resolveAssetUrl` 时，图片和字体等二进制静态资源默认编码为 Data URI，便于单文件邮件或离线报表直接使用；传入 `resolveAssetUrl` 可映射为任意 CDN 或本地路径。',
    ],
    table: {
      headers: ['配置项', '类型和默认值', '说明'],
      rows: [
        ['rootDir?', 'string（默认 process.cwd()）', '解析默认 @/ 别名和根相对路径的基准目录'],
        ['alias?', 'Record<string, string>', '自定义路径别名表，目标路径默认相对于 rootDir 解析'],
        ['rootPrefix?', "string（默认 './'）", '静态数据模块解析相对资源 URL 时的默认根路径前缀'],
        [
          'resolveAssetUrl?',
          "StaticDataResolver['resolveAssetUrl']",
          '自定义静态资源和 ?url 导入的最终 URL（如 CDN 地址或构建相对路径）',
        ],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：创建带别名和 CDN 资源映射的解析器',
      content: `import path from 'node:path'
import { compileFile, createNodeResolver } from '@vue-static-template/node'

const resolver = createNodeResolver({
  rootDir: process.cwd(),
  alias: {
    '@': './src',
    '#ui': './packages/ui/src',
  },
  resolveAssetUrl: (filePath) => \`https://cdn.example.com/assets/\${path.basename(filePath)}\`,
})

const result = await compileFile('src/reports/monthly.vue', {
  resolver,
  template: true,
  inlineCss: true,
})`,
    },
  },
  {
    id: 'inject-html-shell',
    heading: 'injectHtmlShell() 和结构化注入',
    badge: 'HTML 壳组装',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/node',
      content: `export interface HtmlTagDescriptor {
  tag: string
  attrs?: Record<string, string | boolean | undefined>
  children?: string
  position?: 'prepend' | 'append'
}

export type HtmlInjectionItem = string | HtmlTagDescriptor

export interface HtmlSlotInjection {
  attrs?: Record<string, string | boolean | undefined>
  tags?: HtmlInjectionItem[]
  links?: Array<Record<string, string | boolean | undefined>>
  styles?: Array<string | { content: string; attrs?: Record<string, string | boolean | undefined> }>
  scripts?: Array<
    | string
    | {
        src?: string
        type?: string
        defer?: boolean
        async?: boolean
        content?: string
        attrs?: Record<string, string | boolean | undefined>
      }
  >
  metas?: Array<Record<string, string | boolean | undefined>>
}

export interface HtmlShellInjectOptions {
  bodyHtml: string
  styleHrefs?: string[]
  inlineStyles?: string[]
  modulePreloadHrefs?: string[]
  scriptSrcs?: string[]
  meta?: PageMeta
  lang?: string
  title?: string
  htmlAttrs?: Record<string, string | boolean | undefined>
  head?: HtmlSlotInjection | HtmlInjectionItem[]
  body?: HtmlSlotInjection | HtmlInjectionItem[]
}

export function injectHtmlShell(shellHtml: string, params: HtmlShellInjectOptions): string`,
    },
    paragraphs: [
      '`injectHtmlShell()` 负责把编译出的正文 HTML、元数据、样式、脚本和自定义标签注入已有 HTML 壳字符串。`compileFile()` 开启 `template` 时内部直接复用该函数。',
      '正文 `bodyHtml` 按优先级挂载到 `<!-- vue-static-outlet -->`、`<!-- app-html -->`、空 `<div id="app"></div>` 或 `</body>` 之前。组装时会自动移除占位的 `<script type="vue-static">` 标签。',
      '`htmlAttrs`、`head.attrs` 和 `body.attrs` 会合并到对应开始标签上（已存在 `class` 时自动追加而非覆盖）。`meta` 中以 `og:` 或 `article:` 开头的键自动使用 `property` 属性，其余键使用 `name` 属性，并在已有同名 `<meta>` 时原地更新。',
    ],
    table: {
      headers: ['字段', '所属类型', '说明'],
      rows: [
        ['bodyHtml', 'HtmlShellInjectOptions', '必填；要注入壳模板的正文 HTML 片段'],
        [
          'styleHrefs? 和 inlineStyles?',
          'string[]',
          '分别向 <head> 追加去重后的 <link rel="stylesheet"> 和内联 <style> 标签',
        ],
        [
          'modulePreloadHrefs? 和 scriptSrcs?',
          'string[]',
          '分别向 <head> 追加 modulepreload 链接、向 </body> 前追加 type="module" 脚本',
        ],
        [
          'meta?、lang? 和 title?',
          'PageMeta / string',
          '写入 <html lang>、<title> 和 <meta>；meta.lang 和 meta.title 优先于兜底值',
        ],
        [
          'htmlAttrs?',
          'Record<string, string | boolean | undefined>',
          '合并到 <html> 标签的属性（值为 true 输出布尔属性，false 或 undefined 忽略）',
        ],
        [
          'head? 和 body?',
          'HtmlSlotInjection | HtmlInjectionItem[]',
          '传入标签数组或结构化对象（attrs、metas、links、styles、scripts 和 tags）',
        ],
        [
          'position?',
          "HtmlTagDescriptor（'prepend' | 'append'）",
          "控制 tags 插入位置：'prepend' 紧跟开始标签之后，'append' 放在结束标签之前（默认）",
        ],
      ],
    },
    codes: [
      {
        lang: 'ts',
        title: '示例 1：自定义 HTML 壳并注入打印样式和元数据（PDF 和报表）',
        content: `import { compileFile } from '@vue-static-template/node'

const printShell = \`<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
  </head>
  <body>
    <main><!-- vue-static-outlet --></main>
  </body>
</html>\`

const { html } = await compileFile('reports/invoice.vue', {
  template: printShell,
  inlineCss: true,
  htmlAttrs: { class: 'print-a4', 'data-env': 'prod' },
  head: {
    styles: [{ content: '@page { size: A4; margin: 16mm; }', attrs: { media: 'print' } }],
    tags: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' }, position: 'prepend' }],
  },
  props: { orderId: 'INV-2026-001' },
})`,
      },
      {
        lang: 'ts',
        title: '示例 2：直接调用 injectHtmlShell() 组装自定义壳模板',
        content: `import { compileFile, injectHtmlShell } from '@vue-static-template/node'

const compiled = await compileFile('pages/landing.vue')

const fullHtml = injectHtmlShell(
  '<!doctype html><html><head><meta charset="UTF-8" /></head><body><div id="app"></div></body></html>',
  {
    bodyHtml: compiled.body,
    inlineStyles: [compiled.css],
    scriptSrcs: compiled.scripts.map((s) => \`./\${s.fileName}\`),
    meta: compiled.meta,
    title: '活动页',
    htmlAttrs: { lang: 'zh-CN', class: 'theme-light' },
    head: {
      links: [{ rel: 'preconnect', href: 'https://cdn.example.com' }],
    },
    body: {
      attrs: { 'data-page': 'landing' },
      scripts: ['https://cdn.example.com/tracker.js', 'window.__BOOT__ = true'],
    },
  },
)`,
      },
    ],
    tip: {
      title: 'scripts 字符串简写规则',
      body: '向 head.scripts 或 body.scripts 传入字符串时，URL 或路径（如 ./app.js）会自动生成 <script src="..."></script>。其余内容作为内联脚本输出，并自动转义 </script>。',
    },
  },
]
