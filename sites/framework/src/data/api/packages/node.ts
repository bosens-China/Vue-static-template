import type { ApiPageDoc } from '../types.js'

export const nodeApiPage: ApiPageDoc = {
  slug: 'node',
  group: '官方扩展与底层包',
  title: '@vue-static-template/node',
  summary:
    '零 Vite 依赖的 Node.js 编程式编译包，纯内存返回编译产物。内置文件与静态资源解析、跨次编译缓存、HTML 壳组装与内联 CSS，适合邮件模板、PDF 报表与自定义流水线。',
  importHint:
    "import { compileFile, compileSource, createCompiler } from '@vue-static-template/node'",
  items: [
    {
      id: 'compile-file',
      name: 'compileFile(entryFile, options?)',
      badge: '零 Vite · 纯内存',
      summary: '按磁盘路径编译 `.vue` 入口及依赖树，纯内存返回 `NodeCompileResult`（不强制写盘）。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function compileFile(
  entryFile: string,
  options?: NodeCompileOptions,
): Promise<NodeCompileResult>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 NodeCompileOptions 与 NodeCompileResult',
        content: `interface NodeCompileOptions {
  rootDir?: string
  props?: Record<string, unknown>
  layouts?: string[]
  resolver?: StaticDataResolver
  alias?: Record<string, string>
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  pagePrefix?: string
  routePath?: string
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
  pageContext?: Partial<PageContext>
  metaOverride?: PageMeta
  styleFileName?: string
  scriptFileName?: string
  template?: boolean | string
  htmlFileName?: string
  inlineCss?: boolean
  lang?: string
  title?: string
  htmlAttrs?: Record<string, string | boolean | undefined>
  head?: HtmlSlotInjection | HtmlInjectionItem[]
  body?: HtmlSlotInjection | HtmlInjectionItem[]
  resolveImport?: (specifier: string) => string
  format?: FormatOption
  strictProps?: boolean
  onWarn?: (message: string, diagnostic: CompileDiagnostic) => void
}

interface NodeCompileResult {
  html: string
  body: string
  css: string
  styles: CompiledAsset[]
  scripts: CompiledAsset[]
  files: Record<string, string>
  npmImports: string[]
  usedFiles: string[]
  meta?: PageMeta
  warnings?: CompileDiagnostic[]
}`,
      },
      details: [
        '不传 `template` 或设为 `false` 时，`html` 与 `body` 均为干净 HTML 片段；传入 `template`（`true`、原始 HTML 字符串或模板文件路径）时组装完整文档并写入 `files[htmlFileName]`。',
        '启用 `inlineCss: true` 时自动将全部 CSS 内联到 `<head><style>` 并省略外链 CSS 文件，适合单文件邮件或 PDF 导出。',
        '输出 JS 默认保留标准裸 ESM 依赖；传入 `resolveImport` 可改写为 CDN 地址，或搭配 `<script type="importmap">` / 下游打包器使用。',
        '同步重导出轻响应式原语、编译期宏，并提供 `@vue-static-template/node/client` 与 `@vue-static-template/node/reactivity` 子入口。',
      ],
      tables: [
        {
          heading: '核心输入与解析',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`rootDir?`',
              '`string`（默认 `process.cwd()`）',
              '相对 `entryFile`、`template` 和默认解析器的基准目录',
            ],
            ['`props?`', '`Record<string, unknown>`', '传递给入口 `.vue` 的静态初始 props'],
            ['`layouts?`', '`string[]`', '外层到内层排序的布局 `.vue` 路径数组'],
            [
              '`alias?` / `resolver?`',
              '`Record<string, string>` / `StaticDataResolver`',
              '自定义路径别名或完整解析器（默认使用 `createNodeResolver`）',
            ],
            [
              '`resolveAssetUrl?`',
              "`StaticDataResolver['resolveAssetUrl']`",
              '自定义图片、字体与 `?url` 的输出 URL；默认按 Data URI 内联',
            ],
          ],
        },
        {
          heading: 'HTML 壳与输出控制',
          headers: ['选项', '类型与默认值', '说明'],
          rows: [
            [
              '`template?`',
              '`boolean | string`（默认 `false`）',
              '`false` 片段；`true` 内置 HTML5 壳；HTML 字符串或模板文件路径',
            ],
            [
              '`inlineCss?`',
              '`boolean`（默认 `false`）',
              '启用 `template` 时内联全部 CSS 并省略外部 CSS 文件',
            ],
            [
              '`htmlFileName?`',
              "`string`（默认 `'index.html'`）",
              '写入 `files` 映射的 HTML 文件键名',
            ],
            [
              '`htmlAttrs?` / `head?` / `body?`',
              '`Record` / `HtmlSlotInjection`',
              '合并属性并结构化注入 `<meta>`、`<link>`、`<style>`、`<script>` 与自定义标签',
            ],
            [
              '`resolveImport?`',
              '`(specifier: string) => string`',
              '改写输出 JS 中的裸 npm 模块路径',
            ],
            [
              '`format?` / `strictProps?` / `onWarn?`',
              '`FormatOption` / `boolean` / 回调',
              '产物排版控制、必填 Props 严格模式与非致命告警回调',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: '渲染自包含单文件邮件 HTML',
          content: `import { compileFile } from '@vue-static-template/node'

const { html, usedFiles } = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  alias: { '#ui': 'emails/components' },
  template: true,
  inlineCss: true,
  lang: 'zh-CN',
  title: '欢迎注册',
  props: { userName: '小明', verifyUrl: 'https://example.com/verify' },
})`,
        },
      ],
      seeAlso: [
        { label: '指南 · Node.js 编程式编译', path: 'framework/docs/node-compiler.html' },
        { label: 'createCompiler() 跨次缓存复用', path: 'framework/api/node.html#create-compiler' },
      ],
    },
    {
      id: 'compile-source',
      name: 'compileSource(source, options?)',
      badge: '内联编译',
      summary: '直接编译内存中的 `.vue` SFC 字符串并返回 `NodeCompileResult`，不污染磁盘路径缓存。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function compileSource(
  source: string,
  options?: NodeCompileSourceOptions,
): Promise<NodeCompileResult>

interface NodeCompileSourceOptions extends NodeCompileOptions {
  filePath?: string // 默认 '<rootDir>/__inline__.vue'
}`,
      },
      details: [
        '`filePath` 用于报错定位与相对导入解析；内联编译不会复用或污染 `CompilePageCache` 的磁盘文件缓存。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '编译内存 SFC 并改写裸 ESM 依赖为 CDN',
          content: `import { compileSource } from '@vue-static-template/node'

const result = await compileSource(
  \`<script setup lang="ts">
import { debounce } from 'lodash-es'
import { ref } from '@vue-static-template/node'
const count = ref(0)
const inc = debounce(() => { count.value++ }, 120)
</script>
<template><button @click="inc">{{ count }}</button></template>\`,
  {
    filePath: '/app/src/Counter.vue',
    template: true,
    resolveImport: (pkg) => \`https://esm.sh/\${pkg}\`,
  },
)`,
        },
      ],
    },
    {
      id: 'create-compiler',
      name: 'createCompiler(options?)',
      badge: '缓存复用',
      summary: '创建共享文件读取缓存、静态数据模块缓存和 `CompilePageCache` 的可复用编译实例。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function createCompiler(options?: NodeCompileOptions): NodeCompiler

interface NodeCompiler {
  compile(entryFile: string, overrides?: NodeCompileOptions): Promise<NodeCompileResult>
  compileSource(
    source: string,
    overrides?: NodeCompileSourceOptions,
  ): Promise<NodeCompileResult>
  clearCache(): void
}`,
      },
      details: [
        '单次传入的 `overrides` 与基础配置合并：`props`、`alias`、`htmlAttrs` 和 `metaOverride` 执行浅合并，其余字段按单次覆写。',
        '`clearCache()` 清空内部文件、静态模块与 `CompilePageCache` 并递增模块版本戳。',
      ],
      tip: {
        title: '常驻进程热重载边界',
        body: '常规批处理复用 `createCompiler()`（不按次调用 `clearCache()`）内存零增长；请勿在 7×24 常驻 HTTP 服务中按请求调用 `clearCache()` 重载 `.ts` 数据模块（V8 进程级 ESM `ModuleMap` 不会驱逐旧 URL），确需周期热重载时放入可回收的 `node:worker_threads`。',
      },
    },
    {
      id: 'create-node-resolver',
      name: 'createNodeResolver(options?)',
      badge: '模块解析',
      summary:
        '创建标准的 Node.js `StaticDataResolver`，支持 `.vue`、`.css`、静态资源、`.ts`/`.json` 数据和 `node_modules` 包解析。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function createNodeResolver(options?: NodeResolverOptions): StaticDataResolver

interface NodeResolverOptions {
  rootDir?: string
  alias?: Record<string, string>
  rootPrefix?: string
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
}`,
      },
      details: [
        '内置 `@/`（映射到 `<rootDir>/src/`），按前缀长度降序匹配自定义 `alias`；支持 `?raw`、`?url`、`?inline` 和 `<script setup>` 副作用 CSS 导入。',
        '解析 `node_modules` 中的 `.vue` 源码包、`.css` 样式包和纯 ESM 包时，按 `package.json` 的 `exports` 条件匹配。',
        '加载静态 `.ts`/`.mts` 模块时保留准确的 `import.meta.url`、`import.meta.dirname` 和 `import.meta.filename`。',
      ],
    },
    {
      id: 'inject-html-shell',
      name: 'injectHtmlShell(shellHtml, params)',
      badge: 'HTML 壳组装',
      summary: '将编译后的正文 HTML、元数据、样式、脚本和结构化标签注入自定义 HTML 壳字符串。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function injectHtmlShell(
  shellHtml: string,
  params: HtmlShellInjectOptions,
): string`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 HtmlShellInjectOptions 与 HtmlSlotInjection',
        content: `interface HtmlTagDescriptor {
  tag: string
  attrs?: Record<string, string | boolean | undefined>
  children?: string
  position?: 'prepend' | 'append'
}

type HtmlInjectionItem = string | HtmlTagDescriptor

interface HtmlSlotInjection {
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

interface HtmlShellInjectOptions {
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
}`,
      },
      details: [
        '正文按优先级挂载到 `<!-- vue-static-outlet -->`、`<!-- app-html -->`、空 `<div id="app"></div>` 或 `</body>` 之前。',
        '`htmlAttrs`、`head.attrs` 与 `body.attrs` 自动合并到对应标签（已有 `class` 自动追加）；`head.scripts` / `body.scripts` 传字符串时自动识别 URL/路径生成 `<script src>`，否则作为内联脚本并转义 `</script>`。',
      ],
    },
  ],
}
