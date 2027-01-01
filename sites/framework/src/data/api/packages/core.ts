import type { ApiPageDoc } from '../types.js'

export const coreApiPage: ApiPageDoc = {
  slug: 'core',
  group: '官方扩展与底层包',
  title: '@vue-static-template/core',
  summary:
    '纯编译内核，不含文件系统读取与 HTML 壳组装。提供 Node.js 主入口、零 Node.js 依赖的 ./browser 入口和 ./reactivity 轻信号内核，适合自定义构建器、在线游乐场与边缘运行时。',
  importHint: "import { compilePage, compileSfc, checkSfc } from '@vue-static-template/core'",
  items: [
    {
      id: 'compile-page',
      name: 'compilePage(options)',
      badge: 'Node.js 内核',
      summary:
        '纯内核多组件页面编译入口：递归展开子组件与嵌套布局、按固定层序输出去重样式与轻响应式脚本数组。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function compilePage(options: CompilePageOptions): Promise<CompilePageResult>`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 CompilePageOptions 与 CompilePageResult',
        content: `interface CompilePageOptions {
  entryFile: string
  resolver: StaticDataResolver
  props?: Record<string, unknown>
  layouts?: string[]
  pagePrefix?: string
  routePath?: string
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
  pageContext?: Partial<PageContext>
  rawHtml?: string
  styleFileName?: string
  scriptFileName?: string
  metaOverride?: PageMeta
  transformMeta?: (meta: PageMeta | undefined) => PageMeta | undefined
  i18n?: PageI18nConfig
  inlineSource?: string
  format?: FormatOption
  runtime?: CompilerRuntime
  identityRegistry?: ComponentIdentityRegistry
  compileCache?: CompilePageCache
}

interface CompilePageResult {
  html: string
  styles: CompiledAsset[]
  scripts: CompiledAsset[]
  localModules?: CompiledLocalModule[]
  npmImports: string[]
  usedFiles: string[]
  meta?: PageMeta
  warnings?: CompileDiagnostic[]
}`,
      },
      details: [
        '默认挂载 `nodeRuntime`（`oxc-parser`、`oxc-transform` 与内置轻量排版器）；静态 `v-if` 为假的分支及子组件会自动剪枝，不进入 `usedFiles`、`styles` 或 `scripts`。',
        '多页批量构建时传入共享的 `compileCache`（`createCompilePageCache()`）与 `identityRegistry`（`createComponentIdentityRegistry()`）可跨页复用解析结果并稳定组件名。',
        '如需开箱即用的文件系统解析与 HTML 壳组装，请使用上层包 `@vue-static-template/node`。',
      ],
      tables: [
        {
          headers: ['关键选项', '类型', '说明'],
          rows: [
            ['`entryFile`', '`string`', '必填；入口 `.vue` 文件绝对路径'],
            [
              '`resolver`',
              '`StaticDataResolver`',
              '必填；负责路径解析、文件读取、资源 URL 映射与静态数据加载',
            ],
            ['`layouts?`', '`string[]`', '外层到内层排序的祖先 `layout.vue` 路径'],
            [
              '`props?` / `metaOverride?`',
              '`Record` / `PageMeta`',
              '入口初始 props 与覆盖页面 `definePageMeta` 的元数据',
            ],
            [
              '`rawHtml?`',
              '`string`',
              '直接传入已预渲染正文 HTML（如 Markdown 扩展），仍参与外层布局嵌套',
            ],
            [
              '`compileCache?` / `identityRegistry?`',
              '缓存 / 注册表',
              '跨页共享 SFC AST 缓存与确定性组件作用域标识',
            ],
          ],
        },
      ],
      examples: [
        {
          lang: 'ts',
          title: '带跨页缓存与嵌套布局的纯内核调用',
          content: `import {
  compilePage,
  createCompilePageCache,
  createComponentIdentityRegistry,
} from '@vue-static-template/core'

const compileCache = createCompilePageCache()
const identityRegistry = createComponentIdentityRegistry()

const result = await compilePage({
  entryFile: '/abs/src/pages/docs/[slug].vue',
  layouts: ['/abs/src/pages/layout.vue'],
  pagePrefix: 'docs/intro',
  routePath: '/docs/intro',
  rootPrefix: '../',
  props: { title: '简介' },
  resolver,
  compileCache,
  identityRegistry,
})`,
        },
      ],
      seeAlso: [
        { label: '指南 · 编译内核和浏览器编译', path: 'framework/docs/core-and-browser.html' },
        { label: '@vue-static-template/node', path: 'framework/api/node.html' },
      ],
    },
    {
      id: 'compile-sfc',
      name: 'compileSfc(source, filePath, options?)',
      badge: '单组件编译',
      summary:
        '对单个 `.vue` 源码字符串执行规范校验、静态求值和代码生成，返回原生 HTML、CSS 和 JS 字符串。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function compileSfc(
  source: string,
  filePath: string,
  options?: { props?: Record<string, unknown>; format?: FormatOption; runtime?: CompilerRuntime },
): Promise<CompiledComponent>

interface CompiledComponent {
  id: string
  name: string
  filePath: string
  html: string
  css: string
  js: string
  hasInteraction: boolean
  usedNpmPackages: string[]
}`,
      },
      details: [
        '适合文档示例编译对照、单元测试与自定义构建脚本；`hasInteraction` 为 `false` 时 `js` 为空字符串。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '编译单个 SFC 字符串',
          content: `import { compileSfc } from '@vue-static-template/core'

const compiled = await compileSfc(
  \`<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>\`,
  'Counter.vue',
  { format: true },
)`,
        },
      ],
    },
    {
      id: 'check-sfc',
      name: 'checkSfc(source, options?)',
      badge: '多错误聚合校验',
      summary: '非抛出式静态诊断接口：单次扫描并聚合返回 `.vue` 模板与脚本中的全部错误与告警。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function checkSfc(source: string, options?: CheckSfcOptions): CheckSfcResult`,
      },
      relatedTypes: {
        lang: 'ts',
        title: '查看 CheckSfcOptions 与 CheckSfcResult',
        content: `interface CheckSfcOptions {
  filename?: string
  runtime?: CompilerRuntime
}

interface CheckSfcResult {
  ok: boolean
  errors: CompileDiagnostic[]
  warnings: CompileDiagnostic[]
}`,
      },
      details: [
        "第二个参数为可选配置对象（通过 `options.filename` 传入逻辑路径，默认 `'Component.vue'`）。",
        '是 `vue-static check`、开发期错误遮罩层和浏览器游乐场诊断提示的单一事实来源（Node.js 与 `./browser` 双端导出）。',
        '每条诊断自带 `code`、`line`/`column`、`frame`、`hint` 和 `docsUrl`。',
      ],
    },
    {
      id: 'core-browser',
      name: '@vue-static-template/core/browser',
      badge: 'Browser 子入口',
      summary:
        '零 `node:*`、零原生二进制依赖的浏览器专用子入口，可直接打包进纯静态页面（如在线游乐场）。',
      signature: {
        lang: 'ts',
        title: '导出签名',
        content: `export function compileSfcBrowser(
  source: string,
  filePath?: string,
  options?: CompileSfcOptions,
): Promise<CompiledComponent>
export function compilePageBrowser(options: CompilePageOptions): Promise<CompilePageResult>
export const compileSfc: typeof compileSfcBrowser
export const compilePage: typeof compilePageBrowser
export const browserRuntime: CompilerRuntime`,
      },
      details: [
        '内部基于 `@vue/compiler-sfc` 浏览器版 `babelParse` + 纯 JS `sucrase` 擦除 TypeScript 类型，排版层与 Node.js 共用内置轻量排版器。',
        '同步导出 `checkSfc`、`inspectSfcReactivity`、`buildReactivityReport`、`inspectPageMetaLocales`、`validateSfc`、`minifyHtml`、`formatCode`、`VueStaticCompileError`、`analyzeEntryRequiredProps`、`useModel` 及全部轻响应式原语。',
        '浏览器打包环境请始终导入 `@vue-static-template/core/browser`，切勿导入依赖原生 `oxc` 的主入口。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '在浏览器中实时编译并捕获诊断错误',
          content: `import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'

try {
  const compiled = await compileSfcBrowser(editorCode, 'Playground.vue', { format: true })
  renderPreview(compiled.html, compiled.css, compiled.js)
} catch (err) {
  if (err instanceof VueStaticCompileError) {
    console.error(err.diagnostic.code, err.diagnostic.line, err.diagnostic.message)
  }
}`,
        },
      ],
    },
    {
      id: 'compiler-runtime',
      name: 'CompilerRuntime',
      badge: '运行时适配器',
      summary:
        '将 AST 解析、TypeScript 类型擦除和代码格式化抽象为可注入适配器，使编译内核独立于宿主环境。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type FormatParser = 'html' | 'css' | 'js'
type CodeFormatter = (code: string, parser: FormatParser) => string | Promise<string>
type FormatOption = boolean | CodeFormatter

interface CompilerRuntime {
  parseScriptAst(code: string, enableJsx?: boolean): ScriptParseResult
  parseJsExpression(code: string): JsExpressionParseResult
  stripTypeScript(code: string, filename?: string): string
  formatCode(code: string, parser: FormatParser): Promise<string>
  checkScriptSyntax?(code: string, enableJsx?: boolean): ScriptSyntaxError | null
  scanModuleMetadata?(code: string): ModuleMetadataResult
}`,
      },
      details: [
        '内置 `nodeRuntime`（`oxc-parser` + `oxc-transform`）和 `browserRuntime`（`babelParse` + `sucrase`）。',
        '可选方法 `checkScriptSyntax` 和 `scanModuleMetadata` 允许宿主直接复用原生 Oxc 扫描元数据而无需反序列化完整 AST。',
      ],
    },
    {
      id: 'diagnostics-and-utilities',
      name: '诊断、解析器与内核工具',
      badge: '共享导出',
      summary:
        '用于构建自定义工具链的结构化异常类、解析器契约、缓存工厂、Props 校验和静态资源查询工具。',
      signature: {
        lang: 'ts',
        title: '核心类型与工具签名',
        content: `interface CompileDiagnostic {
  code: string
  message: string
  file: string
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
  severity?: 'error' | 'warn'
  hint?: string
  frame?: string
  docsUrl?: string
  related?: DiagnosticLocation[]
}

class VueStaticCompileError extends Error {
  readonly diagnostic: CompileDiagnostic
}

interface StaticDataResolver {
  resolveImport(specifier: string, importer: string): string | null
  resolveTypeImport?(specifier: string, importer: string): string | null
  resolvePackageEntry?(specifier: string, importer: string): string | null
  readFile(filePath: string): string
  readBinaryFile?(filePath: string): Uint8Array
  resolveAssetUrl?(filePath: string, options: StaticAssetResolveOptions): string
  resolvePublicAsset?(urlPath: string): string | null
  resolveImageDimensions?(filePath: string): ImageDimensions | null | undefined
  loadStaticData(filePath: string): Promise<Record<string, unknown>>
}`,
      },
      tables: [
        {
          headers: ['导出符号 / 子入口', '用途'],
          rows: [
            [
              '`createCompilePageCache()` / `createComponentIdentityRegistry()`',
              '创建跨页共享 AST 缓存与确定性组件名注册表',
            ],
            [
              '`generateCodeFrame()` / `enrichCompileDiagnostic()` / `formatCompileDiagnostic()` / `DIAGNOSTIC_CATALOG`',
              '生成诊断代码片段、补充提示链接、终端格式化输出与内置错误码目录',
            ],
            [
              '`inspectSfcReactivity()` / `buildReactivityReport()` / `inspectPageMetaLocales()`',
              '分析组件响应式档位/擦除原因及 `definePageMeta({ locales })` 声明',
            ],
            [
              '`validateSfc()` / `minifyHtml()` / `useModel()`',
              '独立 SFC 规范校验、零依赖安全 HTML 压缩与 `defineModel()` 运行时辅助',
            ],
            [
              '`analyzeEntryRequiredProps()` / `findMissingRequiredProps()` / `validateEntryRequiredProps()`',
              '提取并校验入口模板 `defineProps` 必填字段',
            ],
            [
              '`resolvePageHref()` / `resolveLocaleHref()` / `buildBrowserHrefHelperCode()` / `formatCode()`',
              '解析单语/跨语言站内路径、生成浏览器 `href` 辅助代码或调用轻量排版器',
            ],
            [
              '`COMPILE_TIME_ONLY_SYMBOLS` / `FRAMEWORK_MACRO_SOURCES` / `findCompileOnlyMacroImports()`',
              '供 Linter 与工具链检测外部 `.ts`/`.js` 误导入编译期宏',
            ],
            [
              '`classifyViteImportQuery()` / `parseImportSpecifier()` / `isStaticAssetPath()` / `encodeDataUri()`',
              '解析 `?raw`/`?url`/`?inline` 后缀并编码静态资源 Data URI',
            ],
            [
              '`@vue-static-template/core/reactivity`',
              '独立零依赖惰性深层 `Proxy` 轻信号运行时子入口',
            ],
          ],
        },
      ],
    },
  ],
}
