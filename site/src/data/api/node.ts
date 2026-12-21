import type { DocEntry } from '../doc-types.js'
import { nodeExtraSections } from './sections/node-extra.js'

export const nodeApiDoc: DocEntry = {
  slug: 'node',
  group: 'Node.js 编程式 API',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: '@vue-static-template/node',
  summary:
    '独立的 Node.js 编程式编译包，零 Vite 依赖且纯内存返回产物。内置文件、CSS 与静态资源解析、跨次编译缓存、可选 HTML 壳组装和内联 CSS，适合邮件 HTML、PDF 报表导出和自定义构建流水线。',
  sections: [
    {
      id: 'compile-file-and-source',
      heading: 'compileFile() 和 compileSource()',
      badge: '零 Vite 依赖 · 纯内存',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/node',
        content: `export function compileFile(
  entryFile: string,
  options?: NodeCompileOptions,
): Promise<NodeCompileResult>

export function compileSource(
  source: string,
  options?: NodeCompileSourceOptions,
): Promise<NodeCompileResult>

export interface NodeCompileOptions {
  rootDir?: string
  props?: Record<string, unknown>
  layouts?: string[]
  resolver?: StaticDataResolver
  alias?: Record<string, string>
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  pagePrefix?: string
  routePath?: string
  rootPrefix?: string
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

export interface NodeCompileSourceOptions extends NodeCompileOptions {
  filePath?: string
}

export interface NodeCompileResult {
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
      paragraphs: [
        '`compileFile()` 按文件路径编译 `.vue` 入口，`compileSource()` 直接编译内存中的 SFC 字符串。两者均不依赖 Vite，也不强制写入磁盘，结果统一以 `NodeCompileResult` 返回。',
        "不传 `template` 或设为 `false` 时，`html` 和 `body` 均为干净的 HTML 片段，`files` 中包含外部 `assets/css/*` 和 `assets/js/*`。传入 `template` 后，编译器会组装完整 HTML 文档并写入 `files[htmlFileName]`（默认 `'index.html'`）。",
        '本包同时重导出轻响应式原语（含 `shallowRef` 和 `nextTick`）、编译期专用宏（含 `usePage` 和 `href`）和静态资源辅助工具，并暴露 `@vue-static-template/node/client`（用于 `env.d.ts` 全局宏、`.vue`、`.css` 和静态资源类型）与 `@vue-static-template/node/reactivity` 子路径入口。',
        '浏览器脚本默认保留标准裸 ESM 依赖（如 `import { debounce } from \'lodash-es\'`），传入 `resolveImport` 可改写为 CDN 链接或自定义路径。产物可直接搭配 `<script type="importmap">`，或交由 `tsdown`、`Rolldown`、`esbuild` 和 `Vite` 打包。',
      ],
      bullets: [
        '`html`：启用 `template` 时返回完整 HTML 文档，否则返回与 `body` 一致的 HTML 片段。',
        '`body`：始终为不含文档外壳的内部 HTML 片段。',
        '`css`、`styles` 和 `scripts`：`css` 为合并后的完整样式字符串，`styles` 和 `scripts` 为拆分后的资源数组（含 `assets/css/shared/` 与 `assets/js/utils/`）。',
        '`files`：相对路径到文本内容的纯内存产物映射；启用 `inlineCss: true` 时会自动省略外链 CSS 文件。',
        '`npmImports`、`usedFiles`、`meta` 和 `warnings`：分别记录脚本引用的裸 npm 包名、编译读取的源文件路径、合并后的页面元数据以及编译期非致命告警。',
      ],
      table: {
        headers: ['选项', '类型和默认值', '说明'],
        rows: [
          [
            'rootDir?',
            'string（默认 process.cwd()）',
            '默认解析器、相对 entryFile 和 template 路径的基准目录',
          ],
          ['props?', 'Record<string, unknown>', '传递给入口 .vue 组件的静态 props'],
          ['layouts?', 'string[]', '布局 .vue 文件路径数组（由外向内排序，支持相对 rootDir）'],
          [
            'resolver?',
            'StaticDataResolver',
            '自定义解析器；默认使用 createNodeResolver({ rootDir, alias, resolveAssetUrl })',
          ],
          [
            'alias?',
            'Record<string, string>',
            "传递给默认解析器的路径别名表（如 { '#ui': 'emails/components' }）",
          ],
          [
            'resolveAssetUrl?',
            "StaticDataResolver['resolveAssetUrl']",
            '自定义图片、字体和 ?url 静态资源的输出 URL 映射；未传时默认按 Data URI 内联',
          ],
          ['pagePrefix?', "string（默认 'index'）", '页面自有 CSS 和 JS 资源文件名的前缀'],
          ['routePath?', 'string', '透传给布局组件的 currentPath 静态 prop'],
          ['rootPrefix?', "string（默认 './'）", '注入 HTML 资源链接和 rootPrefix prop 的路径前缀'],
          ['metaOverride?', 'PageMeta', '合并覆盖组件内 definePageMeta() 的页面元数据'],
          [
            'styleFileName? 和 scriptFileName?',
            'string',
            '分别覆盖入口页面输出的 CSS 或 JS 资源文件名',
          ],
          [
            'template?',
            'boolean | string（默认 false）',
            'false 输出片段；true 用内置 HTML5 壳；含 <html 或 <!doctype 的字符串视为原始模板；其余字符串按模板文件路径读取',
          ],
          [
            'htmlFileName?',
            "string（默认 'index.html'）",
            '启用 template 时写入 files 的 HTML 输出键名',
          ],
          [
            'inlineCss?',
            'boolean（默认 false）',
            '启用 template 时设为 true，可将全部 CSS 内联进 <head><style> 并省略外链 CSS 文件',
          ],
          ['lang? 和 title?', 'string', '当 definePageMeta 未设置 lang 或 title 时使用的兜底值'],
          [
            'htmlAttrs?、head? 和 body?',
            'Record / HtmlSlotInjection | HtmlInjectionItem[]',
            '启用 template 时向 <html>、<head> 和 <body> 合并属性或注入标签、样式和脚本',
          ],
          [
            'resolveImport?',
            '(specifier: string) => string',
            '改写输出 JS 中裸 npm 模块名的回调函数',
          ],
          [
            'format?',
            'boolean | CodeFormatter（默认 true）',
            '使用内置轻量排版器或自定义回调整理 HTML、CSS 和 JS',
          ],
          [
            'strictProps?',
            'boolean（默认 false）',
            '设为 true 时，入口模板漏传 defineProps 必填字段会直接抛出 VueStaticCompileError（[MISSING_REQUIRED_PROP]）；默认 false 发出告警（0、false、"" 和 null 视为已传参）',
          ],
          [
            'onWarn?',
            '(message: string, diagnostic: CompileDiagnostic) => void',
            '接收编译期非致命告警（如 [MISSING_REQUIRED_PROP] 和 [UNKEYED_EDITABLE_V_FOR]）；未传时入口必填 Props 缺失默认输出至 console.warn',
          ],
          [
            'filePath?',
            'string（仅 compileSource）',
            '虚拟文件路径，用于报错定位和相对导入解析，默认 <rootDir>/__inline__.vue',
          ],
        ],
      },
      codes: [
        {
          lang: 'ts',
          title: '示例 1：渲染自包含单文件 HTML（邮件、PDF 和报表）',
          content: `import { compileFile } from '@vue-static-template/node'

const { html, usedFiles, warnings } = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  alias: { '#ui': 'emails/components' },
  template: true,
  inlineCss: true,
  lang: 'zh-CN',
  title: '欢迎注册',
  htmlAttrs: { class: 'email-doc' },
  head: {
    metas: [{ name: 'color-scheme', content: 'light dark' }],
    styles: ['body { margin: 0; font-family: system-ui, sans-serif; }'],
  },
  props: { userName: '小明', verifyUrl: 'https://example.com/verify' },
})

if (warnings?.length) console.warn(warnings)
console.log(html.length, usedFiles)`,
        },
        {
          lang: 'ts',
          title: '示例 2：compileSource 内联编译并改写裸 ESM 依赖',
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
)

console.log(result.npmImports, Object.keys(result.files))`,
        },
      ],
      tip: {
        title: '安装和类型声明说明',
        body: '独立安装命令为 pnpm add @vue-static-template/node；在 env.d.ts 中添加 /// <reference types="@vue-static-template/node/client" /> 即可获得全局宏、*.vue、*.css 和静态资源类型提示。若需完整多页开发服务器、UnoCSS 和第三方拆包，请使用 vite-plugin-vue-static。',
      },
    },
    {
      id: 'create-compiler',
      heading: 'createCompiler(options?)',
      badge: '缓存复用',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/node',
        content: `export type CreateCompilerOptions = NodeCompileOptions

export interface NodeCompiler {
  compile(entryFile: string, overrides?: NodeCompileOptions): Promise<NodeCompileResult>
  compileSource(
    source: string,
    overrides?: NodeCompileSourceOptions,
  ): Promise<NodeCompileResult>
  clearCache(): void
}

export function createCompiler(options?: CreateCompilerOptions): NodeCompiler`,
      },
      paragraphs: [
        '`createCompiler()` 创建一个可复用的编译实例，在多次编译之间共享文件读取缓存（含 HTML 模板文件）、静态数据模块缓存以及 `CompilePageCache`（跨次复用 SFC AST、脚本分析和作用域样式编译结果），显著减少重复 I/O 与解析开销。',
        '每次调用 `compile()` 或 `compileSource()` 时传入的 `overrides` 会与基础配置合并。其中 `props`、`alias`、`htmlAttrs` 和 `metaOverride` 执行浅合并，其余字段按单次配置覆盖。',
      ],
      table: {
        headers: ['方法', '签名', '说明'],
        rows: [
          [
            'compile',
            '(entryFile: string, overrides?: NodeCompileOptions) => Promise<NodeCompileResult>',
            '复用缓存编译磁盘上的 .vue 文件，单次 overrides 覆盖基础配置',
          ],
          [
            'compileSource',
            '(source: string, overrides?: NodeCompileSourceOptions) => Promise<NodeCompileResult>',
            '复用缓存编译内存中的 SFC 字符串，共享组件、AST 和静态数据解析缓存',
          ],
          [
            'clearCache',
            '() => void',
            '清空内部文件缓存、静态模块缓存与 CompilePageCache 并递增模块版本戳，适合构建监听或低频文件变更后刷新',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：批量编译多个页面并注入 Import Map',
        content: `import { createCompiler } from '@vue-static-template/node'

const compiler = createCompiler({
  rootDir: process.cwd(),
  template: './index.html',
  head: {
    links: [{ rel: 'stylesheet', href: './uno.css' }],
    scripts: [
      {
        type: 'importmap',
        content: JSON.stringify({ imports: { 'lodash-es': 'https://esm.sh/lodash-es' } }),
      },
    ],
  },
  body: {
    attrs: { class: 'antialiased' },
    tags: [{ tag: 'script', attrs: { defer: true, src: '/analytics.js' }, position: 'append' }],
  },
})

const home = await compiler.compile('pages/home.vue', { htmlFileName: 'index.html' })
const about = await compiler.compile('pages/about.vue', {
  pagePrefix: 'about',
  htmlFileName: 'about.html',
})

// 源文件更新后可手动清理缓存
compiler.clearCache()`,
      },
      tip: {
        title: 'V8 ESM ModuleMap 与常驻进程边界',
        body: '本包通过 Node.js 原生 ESM `import(data:...)` 执行 `.ts` 和 `.mts` 静态数据模块，并在调用 `clearCache()` 或单次无缓存 `compileFile()` 时递增版本戳。常规批处理复用 `createCompiler()`（不按次调用 `clearCache()`）共享同一模块条目，**内存零增长**；CLI 构建与低频开发、测试重载也不受影响。请勿在 7×24 常驻 HTTP 服务进程中按请求调用 `clearCache()`（或对含 `.ts` 静态数据模块的模板按请求调用无缓存 `compileFile()`），因为 V8 进程级 ESM `ModuleMap` 无法驱逐旧 URL，内存会随重载次数增长。若常驻服务确需周期性热重载 `.ts` 数据模块，请将编译放入可定期回收的 `node:worker_threads` 工作线程中执行。',
      },
    },
    ...nodeExtraSections,
  ],
}
