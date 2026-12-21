import type { DocEntry } from '../../doc-types'

export const runtimeDocs: DocEntry[] = [
  {
    slug: 'node-compiler',
    group: '脱离 Vite 和内核',
    badgeClass:
      'bg-cyan-50 dark:bg-cyan-950/70 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800',
    title: 'Node.js 编程式编译',
    summary:
      '使用零 Vite 依赖的 @vue-static-template/node 在 Node.js 中纯内存编译 .vue：适配邮件 HTML、PDF 报表、自定义构建脚本和下游打包流程。',
    sections: [
      {
        id: 'install-and-positioning',
        heading: '安装和适用场景',
        paragraphs: [
          '`@vue-static-template/node` 是面向 Node.js 的独立编程式编译包，**零 Vite 依赖、纯内存返回产物、不强制写盘**。',
          '它适合邮件 HTML 模板、PDF 和离线报表导出、CMS 发布钩子，以及不依赖 Vite 的自定义构建脚本。在 `env.d.ts` 中添加 `/// <reference types="@vue-static-template/node/client" />` 即可获得全局宏、`.vue`、`.css` 和静态资源类型提示。',
          '如果目标是完整多页静态站（需要开发服务器、UnoCSS 自动扫描和 Rolldown 拆包），仍推荐直接使用 `vite-plugin-vue-static`。',
        ],
        code: {
          lang: 'bash',
          title: '安装 @vue-static-template/node',
          content: 'pnpm add @vue-static-template/node',
        },
        tip: {
          title: '定位边界',
          body: '本包适合离线、批处理和低频任务（如发邮件、导出报表和生成静态资源），不对标 EJS 或 Eta 这类高并发 HTTP 请求级服务端模板渲染。',
        },
      },
      {
        id: 'compile-file-and-source',
        heading: 'compileFile()、compileSource() 和纯内存 files 映射',
        paragraphs: [
          '根据输入来源，可以直接调用 `compileFile()` 编译磁盘上的 `.vue` 文件，或调用 `compileSource()` 编译内存里的 SFC 源码字符串。',
          '默认不传 `template` 时，返回干净的 HTML 片段和纯内存 `files` 映射（`Record<string, string>`，包含 `assets/css/*` 和 `assets/js/*`）。你可以按需写盘、上传对象存储，或继续送入下一步流水线。',
          '内置的 `createNodeResolver()` 会自动解析 `alias` 和相对路径（支持 `.vue`、`.css`、静态资源、`.ts`、`.mts`、`.mjs`、`.js`、`.cjs` 和 `.json`，以及 `node_modules` 中的零 VDOM `.vue` 和 `.css` 包），并自动检查入口模板 `defineProps` 必填字段（`0`、`false`、`""` 和 `null` 视为已传参，键缺失或 `undefined` 发出 `[MISSING_REQUIRED_PROP]` 告警，传入 `strictProps: true` 可升级为直接抛错中止）。静态资源和 `?url` 默认编码为 Data URI，也可通过 `resolveAssetUrl` 自定义 CDN 或本地路径；用到轻响应式原语或编译期宏时直接从 `' +
            "'@vue-static-template/node'" +
            '` 显式导入即可。',
        ],
        code: {
          lang: 'ts',
          title: '编译文件和源码字符串，获取纯内存 files 映射',
          content: `import { compileFile, compileSource } from '@vue-static-template/node'

const pageResult = await compileFile('templates/invoice.vue', {
  rootDir: process.cwd(),
  alias: { '@': './templates', '#ui': './components/ui' },
  props: { orderId: 'INV-2026-001', total: 1280 },
})

// 纯内存结果：html、body、css、files、styles、scripts、npmImports、usedFiles、meta 和 warnings
console.log(Object.keys(pageResult.files))

const inlineResult = await compileSource(
  '<script setup lang="ts">const { name } = defineProps<{ name: string }>()</script><template><p>你好，{{ name }}</p></template>',
  {
    filePath: 'templates/greeting.vue',
    props: { name: '小明' },
  },
)
console.log(inlineResult.html)`,
        },
      },
      {
        id: 'template-inline-css-and-cache',
        heading: 'HTML 壳组装、结构化注入和 createCompiler() 缓存',
        paragraphs: [
          "需要直接输出完整 HTML 文档时，传入 `template` 选项即可。它支持 3 种写法：`true`（内置 HTML5 壳）、模板文件路径（如 `'./index.html'`）或原始 HTML 字符串。",
          '同时开启 `inlineCss: true` 后，全部编译 CSS 会内联进 `<head><style>`，并从 `files` 中省略 CSS 文件。这样能直接得到自包含单文件 HTML，适合邮件客户端、PDF 打印和离线报表。',
          '你可以通过 `htmlAttrs`、`head`（含 `metas`、`links`、`styles`、`scripts` 和 `tags`）以及 `body` 做结构化注入。需要连续编译多份模板时，改用 `createCompiler()` 共享文件、模块和 `CompilePageCache` 缓存，源文件变更后调用 `clearCache()` 统一清空。',
        ],
        codes: [
          {
            lang: 'ts',
            title: '场景 1：生成自包含邮件和报表单文件 HTML（template 与 inlineCss）',
            content: `import { compileFile } from '@vue-static-template/node'

const { html } = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  alias: { '#ui': 'emails/components' },
  template: true,
  inlineCss: true,
  lang: 'zh-CN',
  title: '欢迎注册',
  props: {
    userName: '小明',
    verifyUrl: 'https://example.com/verify?token=abc',
  },
})`,
          },
          {
            lang: 'ts',
            title: '场景 2：createCompiler() 复用缓存和结构化注入',
            content: `import { createCompiler } from '@vue-static-template/node'

const compiler = createCompiler({
  rootDir: process.cwd(),
  template: './index.html',
  htmlAttrs: { lang: 'zh-CN', class: 'theme-light' },
  head: {
    metas: [{ name: 'robots', content: 'noindex' }],
    links: [{ rel: 'stylesheet', href: './brand.css' }],
  },
  body: {
    attrs: { class: 'antialiased' },
  },
})

const first = await compiler.compile('reports/q1.vue', { htmlFileName: 'q1.html' })
const second = await compiler.compile('reports/q2.vue', { htmlFileName: 'q2.html' })

// 监听文件变更或结束批次后清理缓存
compiler.clearCache()`,
          },
        ],
        tip: {
          title: '常驻进程中的 clearCache() 边界',
          body: '静态 `.ts` 和 `.mts` 数据模块经 Node.js 原生 ESM `import(data:...)` 执行，`clearCache()` 与无缓存 `compileFile()` 会递增版本戳。常规批处理复用 `createCompiler()`（不按次清理缓存）共享同一模块条目，**内存零增长**，CLI 构建与低频重载也不受影响；但请勿在 7×24 常驻 HTTP 服务中按请求调用 `clearCache()` 或对含 `.ts` 静态数据的模板按请求调用无缓存 `compileFile()`（V8 ESM `ModuleMap` 无法驱逐旧 URL）。常驻服务确需周期性热重载 `.ts` 数据模块时，请放入可定期回收的 `node:worker_threads` 工作线程中编译。',
        },
      },
      {
        id: 'bare-esm-and-unocss',
        heading: '裸 ESM 依赖、外部 UnoCSS 和下游打包',
        paragraphs: [
          '`@vue-static-template/node` 不内置打包器。组件交互脚本引用第三方 npm 包时，编译出的 JS 默认保留标准裸 ESM 导入并汇总在 `result.npmImports` 中，按部署方式自由衔接后续工具：',
        ],
        cards: {
          columns: 2,
          items: [
            {
              icon: 'i-lucide-link',
              title: '浏览器 Import Map',
              badge: '零打包',
              tone: 'primary',
              description:
                '通过 `head.scripts` 注入 `<script type="importmap">`，浏览器直接按映射拉取依赖。',
            },
            {
              icon: 'i-lucide-cloud',
              title: 'CDN 路径重写',
              badge: 'resolveImport',
              tone: 'info',
              description:
                "传入 `(pkg) => 'https://esm.sh/' + pkg`，在输出 JS 时直接改写模块路径。",
            },
            {
              icon: 'i-lucide-box',
              title: '下游打包器二次打包',
              badge: 'Rolldown / esbuild',
              tone: 'neutral',
              description:
                '把纯内存 `files` 写盘或交给 `tsdown`、`Rolldown`、`esbuild`、`Vite` 打包压缩。',
            },
            {
              icon: 'i-lucide-palette',
              title: '外部组合 UnoCSS',
              badge: '@unocss/core',
              tone: 'neutral',
              description:
                '把 `body` 交给 `createGenerator()` 生成原子样式，再经 `injectHtmlShell()` 注入页面。',
            },
          ],
        },
        code: {
          lang: 'ts',
          title: '配合 resolveImport 或 Import Map 和外部 UnoCSS 组合',
          content: `import { createGenerator, presetWind3 } from 'unocss'
import { compileFile, injectHtmlShell } from '@vue-static-template/node'

const compiled = await compileFile('pages/landing.vue', {
  rootDir: process.cwd(),
  resolveImport: (pkg) => \`https://esm.sh/\${pkg}\`,
})

const uno = await createGenerator({ presets: [presetWind3()] })
const { css: unoCss } = await uno.generate(compiled.body)

const fullHtml = injectHtmlShell('<!doctype html><html><head></head><body><!-- vue-static-outlet --></body></html>', {
  bodyHtml: compiled.body,
  inlineStyles: [unoCss, compiled.css],
  scriptSrcs: compiled.scripts.map((s) => \`./\${s.fileName}\`),
  meta: compiled.meta,
})`,
        },
      },
    ],
  },
  {
    slug: 'core-and-browser',
    group: '脱离 Vite 和内核',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    title: '编译内核和浏览器编译',
    summary:
      '了解零文件系统依赖的 @vue-static-template/core：自定义 StaticDataResolver、浏览器内实时编译入口 ./browser，以及 CompilerRuntime 适配层。',
    sections: [
      {
        id: 'pure-compiler-and-resolver',
        heading: '纯编译内核和自定义 StaticDataResolver',
        paragraphs: [
          '`@vue-static-template/core` 是整个项目的纯编译内核，**不包含任何文件系统读写，也不负责 HTML 文档壳组装**。',
          '只需要编译单个 SFC 字符串时，调用 `compileSfc()` 即可直接拿到 `{ html, css, js, hasInteraction, usedNpmPackages }`。',
          '需要编译带子组件、嵌套布局和静态数据导入的完整页面时，调用 `compilePage()` 并传入自定义的 `StaticDataResolver`。实现 `resolveImport`、`readFile` 和 `loadStaticData` 三个必选方法（按需补充 `readBinaryFile` 和 `resolveAssetUrl` 支持二进制静态资源），即可把编译器接到内存虚拟文件系统、数据库或任意自定义构建工具上；批量编译还可传入 `createCompilePageCache()` 和 `createComponentIdentityRegistry()` 复用解析结果。',
        ],
        code: {
          lang: 'ts',
          title: '用内存虚拟文件系统实现 StaticDataResolver 并调用 compilePage()',
          content: `import { compilePage, type StaticDataResolver } from '@vue-static-template/core'

const vfs: Record<string, string> = {
  '/Badge.vue': '<template><span class="badge"><slot /></span></template>',
  '/index.vue': [
    '<script setup lang="ts">',
    "import Badge from './Badge.vue'",
    "const title = '内存虚拟编译'",
    '</script>',
    '<template><main><h1>{{ title }}</h1><Badge>0 B JS</Badge></main></template>',
  ].join('\\n'),
}

const resolver: StaticDataResolver = {
  resolveImport(specifier) {
    return specifier.startsWith('./') ? \`/\${specifier.slice(2)}\` : null
  },
  readFile(filePath) {
    return vfs[filePath] ?? ''
  },
  async loadStaticData() {
    return {}
  },
}

const result = await compilePage({ entryFile: '/index.vue', resolver })`,
        },
      },
      {
        id: 'browser-entry',
        heading: '浏览器内实时编译（@vue-static-template/core/browser）',
        paragraphs: [
          '内核专门提供了 `@vue-static-template/core/browser` 入口。整条编译路径不引入 `node:*` 模块或原生 `oxc-*` 二进制，打包后可直接在浏览器或 Web Worker 中运行。',
          '该入口导出 `compileSfc`（别名 `compileSfcBrowser`）、`compilePage`（别名 `compilePageBrowser`）、`formatCode`、`browserRuntime`、`VueStaticCompileError`，以及完整的轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`）和编译期专用宏（`useTemplateRef`、`useId`、`usePage`、`href` 和 `definePageMeta`）。',
          '本站的在线游乐场（`/playground/`）就是直接引入 `@vue-static-template/core/browser`，在浏览器本地实时编译你输入的 SFC，即时渲染运行预览并展示产物代码。',
        ],
        code: {
          lang: 'ts',
          title: '在浏览器中实时编译 SFC 并捕获语法诊断错误',
          content: `import {
  compileSfcBrowser,
  VueStaticCompileError,
} from '@vue-static-template/core/browser'

export async function compileInPlayground(source: string) {
  try {
    const result = await compileSfcBrowser(source, 'Playground.vue', {
      format: true,
    })
    return { ok: true as const, ...result }
  } catch (err) {
    if (err instanceof VueStaticCompileError) {
      return { ok: false as const, diagnostic: err.diagnostic }
    }
    throw err
  }
}`,
        },
      },
      {
        id: 'compiler-runtime',
        heading: 'CompilerRuntime 适配层和内置轻量排版',
        paragraphs: [
          '`@vue-static-template/core` 之所以能同时运行在 Node.js 和浏览器，是因为底层适配全部收敛在 `CompilerRuntime` 接口之后，隔离了 AST 解析、TypeScript 类型擦除与代码排版。',
        ],
        diagram: 'runtime-adapters',
        code: {
          lang: 'ts',
          title: 'CompilerRuntime 接口和自定义 format 回调',
          content: `import {
  compileSfc,
  formatCode,
  type CompilerRuntime,
  type FormatParser,
} from '@vue-static-template/core'

// 通过 format 回调接入自定义格式化器（Node.js 和浏览器端通用）
const compiled = await compileSfc(source, 'Card.vue', {
  format: async (code: string, parser: FormatParser) => {
    return formatCode(code, parser, true)
  },
})

// 需要替换底层解析与 TS 擦除实现时，实现 CompilerRuntime 的 4 个方法即可：
// parseScriptAst、parseJsExpression、stripTypeScript 和 formatCode
export type CustomRuntime = CompilerRuntime`,
        },
        tip: {
          title: '单向边界约束',
          body: '如果只需要在 Node.js 里编译 .vue 文件并组装 HTML，优先使用 @vue-static-template/node；只有需要自建解析器、接入非磁盘数据源或在浏览器内编译时，才需要直接面向 @vue-static-template/core。',
        },
      },
    ],
  },
]
