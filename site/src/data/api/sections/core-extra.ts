import type { DocSection } from '../../doc-types'

export const coreExtraSections: DocSection[] = [
  {
    id: 'browser-entry',
    heading: '@vue-static-template/core/browser',
    badge: 'Browser',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/core/browser',
      content: `export function compileSfcBrowser(
  source: string,
  filePath?: string,
  options?: CompileSfcOptions,
): Promise<CompiledComponent>

export function compilePageBrowser(
  options: CompilePageOptions,
): Promise<CompilePageResult>

export const compileSfc: typeof compileSfcBrowser
export const compilePage: typeof compilePageBrowser
export function formatCode(
  code: string,
  parser: FormatParser,
  format?: FormatOption,
): Promise<string>
export const browserRuntime: CompilerRuntime`,
    },
    paragraphs: [
      '`@vue-static-template/core/browser` 是浏览器专用子路径入口，不含 `node:*` 模块或 `oxc-*` 二进制，可直接打包运行在纯静态页面（如 GitHub Pages 游乐场）中。',
      "内部复用 `@vue/compiler-sfc` 浏览器版 `babelParse` 解析脚本，并通过纯 JS 的 **`sucrase`**（`transforms: ['typescript']`）完成 TypeScript 类型擦除。排版层与 Node.js 入口共用同一套内置轻量排版器。",
    ],
    table: {
      headers: ['导出符号', '类型', '用途'],
      rows: [
        [
          'compileSfcBrowser 和 compileSfc',
          'function',
          "在浏览器中编译单个 .vue 字符串，filePath 默认 'Playground.vue'",
        ],
        [
          'compilePageBrowser 和 compilePage',
          'function',
          '搭配内存版 StaticDataResolver 在浏览器中编译多组件页面',
        ],
        [
          'formatCode',
          'function',
          '整理 HTML、CSS 和 JS 输出；支持传入可选 format 参数关闭或接入自定义回调',
        ],
        ['browserRuntime', 'CompilerRuntime', '默认绑定的浏览器端编译器运行时实例'],
        [
          'checkSfc',
          'function',
          '非抛出式单次聚合校验脚本与模板诊断（Node.js 和 Browser 入口均导出）',
        ],
        ['VueStaticCompileError', 'class', '与 Node.js 入口一致的结构化英文编译异常类'],
        [
          'ref、shallowRef、computed、watch、watchEffect、effect、nextTick、isRef、unref 和 toValue',
          'function（轻响应式原语）',
          '与 @vue-static-template/core/reactivity 一致，可在浏览器与单元测试中直接运行',
        ],
        [
          'useTemplateRef、useId、usePage、href 和 definePageMeta',
          'function（编译期专用宏）',
          '仅在 .vue 中编译期擦除；在普通运行时直接调用会抛出异常',
        ],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：在浏览器在线游乐场中实时编译并捕获诊断错误',
      content: `import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'

try {
  const compiled = await compileSfcBrowser(editorCode, 'Playground.vue', { format: true })
  renderPreview(compiled.html, compiled.css, compiled.js)
} catch (err) {
  if (err instanceof VueStaticCompileError) {
    const { code, message, line, column } = err.diagnostic
    showBanner(\`[\${code}] 第 \${line ?? 1} 行第 \${column ?? 1} 列：\${message}\`)
  }
}`,
    },
    tip: {
      title: '注意事项',
      body: '在浏览器项目中请始终导入 @vue-static-template/core/browser。不要导入主入口 @vue-static-template/core，因为主入口依赖 Node.js 版 oxc 原生模块。',
    },
  },
  {
    id: 'compiler-runtime',
    heading: 'CompilerRuntime 运行时适配器',
    badge: 'Node.js 与 Browser',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/core',
      content: `export type FormatParser = 'html' | 'css' | 'js'
export type CodeFormatter = (code: string, parser: FormatParser) => string | Promise<string>
export type FormatOption = boolean | CodeFormatter

export interface CompilerRuntime {
  parseScriptAst(code: string, enableJsx?: boolean): ScriptParseResult
  parseJsExpression(code: string): JsExpressionParseResult
  stripTypeScript(code: string, filename?: string): string
  formatCode(code: string, parser: FormatParser): Promise<string>
  checkScriptSyntax?(code: string, enableJsx?: boolean): ScriptSyntaxError | null
  scanModuleMetadata?(code: string): ModuleMetadataResult
}`,
    },
    paragraphs: [
      '`CompilerRuntime` 将 AST 解析、TypeScript 类型擦除和代码格式化抽象为可注入接口，使核心编译逻辑独立于宿主环境。',
      '可选方法 `checkScriptSyntax` 和 `scanModuleMetadata` 允许宿主直接复用原生扫描器（如 Vite 顶层 Oxc `parseSync`）完成语法探测与模块导入元数据提取，跳过多余 AST 构造。',
      '你可以通过 `CompileSfcOptions.runtime` 或 `CompilePageOptions.runtime` 替换默认实现，例如接入自定义格式化器或边缘运行时。',
    ],
    table: {
      headers: ['运行时实现', '导出入口', '底层技术栈'],
      rows: [
        ['nodeRuntime', '@vue-static-template/core', 'oxc-parser、oxc-transform 和内置轻量排版器'],
        [
          'browserRuntime',
          '@vue-static-template/core/browser',
          '@vue/compiler-sfc babelParse、sucrase TS 擦除和内置轻量排版器',
        ],
      ],
    },
  },
  {
    id: 'errors-and-types',
    heading: '诊断错误、解析器、缓存工厂和静态资源工具',
    badge: 'Shared',
    signature: {
      lang: 'ts',
      title: '核心诊断、解析器与资源工具签名',
      content: `export interface CompileDiagnostic {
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

export class VueStaticCompileError extends Error {
  readonly diagnostic: CompileDiagnostic
}

export type StaticAssetResolveMode = 'asset' | 'url' | 'inline'

export interface StaticAssetResolveOptions {
  mode: StaticAssetResolveMode
  rootPrefix: string
}

export interface StaticDataResolver {
  resolveImport(specifier: string, importer: string): string | null
  resolveTypeImport?(specifier: string, importer: string): string | null
  resolvePackageEntry?(specifier: string, importer: string): string | null
  readFile(filePath: string): string
  readBinaryFile?(filePath: string): Uint8Array
  resolveAssetUrl?(filePath: string, options: StaticAssetResolveOptions): string
  loadStaticData(filePath: string): Promise<Record<string, unknown>>
}

export interface CompiledAsset {
  fileName: string
  code: string
  sourceFile?: string
  baseFileName?: string
}

export interface RequiredPropsInfo {
  propNames: string[]
  requiredPropNames: string[]
  typeDependencies: string[]
  callLine?: number
  callColumn?: number
}

export function analyzeEntryRequiredProps(
  source: string,
  filePath: string,
  resolver?: StaticDataResolver | null,
): RequiredPropsInfo
export function findMissingRequiredProps(
  requiredPropNames: readonly string[],
  passedProps: Record<string, unknown> | undefined,
  implicitProps?: Iterable<string>,
): string[]
export function validateEntryRequiredProps(options: ValidateEntryRequiredPropsOptions): CompileDiagnostic[]
export function resolvePageHref(
  target: string,
  params?: Record<string, string | number>,
  options?: HrefResolveOptions,
): string
export function generateCodeFrame(
  source: string,
  line?: number,
  column?: number,
  contextLines?: number,
): string | undefined
export function enrichCompileDiagnostic(
  diagnostic: CompileDiagnostic,
  source?: string,
): CompileDiagnostic
export function formatCompileDiagnostic(diagnostic: CompileDiagnostic): string
export function createCompilePageCache(): CompilePageCache
export function createComponentIdentityRegistry(
  options?: ComponentIdentityRegistryOptions,
): ComponentIdentityRegistry
export function formatCode(code: string, parser: FormatParser, format?: FormatOption): Promise<string>`,
    },
    paragraphs: [
      '当组件违反规范语法（如使用裸 `<script>`、`reactive()`、`onMounted()` 或 `v-on:`）时，编译器统一抛出 `VueStaticCompileError`。',
      '内核同时导出静态资源与查询后缀判断工具（`classifyViteImportQuery`、`parseImportSpecifier`、`isStaticAssetPath` 和 `encodeDataUri`），以及独立轻信号子入口 `@vue-static-template/core/reactivity`，供上层插件和自定义构建器复用。',
    ],
    table: {
      headers: ['符号或入口', '类型', '说明'],
      rows: [
        [
          'VueStaticCompileError',
          'class',
          '携带 diagnostic（错误码、英文消息、文件路径和行列号）的异常类',
        ],
        [
          'StaticDataResolver',
          'interface',
          '供 compilePage 解析子组件、外部 CSS、二进制静态资源和静态 .json / .ts 数据',
        ],
        [
          'CompiledAsset',
          'interface',
          '{ fileName, code, sourceFile?, baseFileName? }，表示单个输出 CSS 或 JS 资源',
        ],
        [
          'createCompilePageCache 和 createComponentIdentityRegistry',
          'function',
          '创建多页构建共享缓存与跨页组件身份注册表（支持传入 { rootDir } 生成稳定相对路径消歧名）',
        ],
        [
          'resolvePageHref、generateCodeFrame、enrichCompileDiagnostic 和 formatCompileDiagnostic',
          'function',
          '解析站内链接路径，以及生成诊断代码片段、补充 hint/docsUrl 与格式化终端错误文本',
        ],
        [
          'analyzeEntryRequiredProps、findMissingRequiredProps 和 validateEntryRequiredProps',
          'function',
          '提取并校验入口模板 defineProps 必填字段（支持导入/重导出接口、联合与交叉类型及解构默认值，Node 与 ./browser 双端均导出）',
        ],
        [
          'classifyViteImportQuery、parseImportSpecifier、isStaticAssetPath 和 encodeDataUri',
          'function',
          '解析 ?raw / ?url / ?inline 查询后缀、判断静态资源扩展名并编码 Data URI',
        ],
        [
          '@vue-static-template/core/reactivity',
          '子路径入口',
          '零依赖惰性深层 Proxy 轻信号运行时（支持普通 Object、Array、Map 和 Set），导出 ref、shallowRef、computed、watch、watchEffect、effect、nextTick、isRef、unref 和 toValue',
        ],
      ],
    },
  },
]
