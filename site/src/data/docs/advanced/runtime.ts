import type { DocEntry } from '../../doc-types'

export const runtimeDocs: DocEntry[] = [
  {
    slug: 'node-compiler',
    group: '架构与进阶',
    badgeClass:
      'bg-cyan-50 dark:bg-cyan-950/70 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800',
    title: 'Node.js 编程式编译',
    summary:
      '使用零 Vite 依赖的 @vue-static-template/node 纯内存编译 .vue，适合邮件 HTML、离线报表与自定义构建流水线。',
    sections: [
      {
        id: 'install-and-positioning',
        heading: '适用场景与安装',
        paragraphs: [
          '`@vue-static-template/node` 零 Vite 依赖、纯内存返回 `files` 映射，不强制写盘，适合邮件 HTML 模板、PDF/离线报表导出、CMS 发布钩子和自定义构建脚本。完整多页静态站请直接使用 `vite-plugin-vue-static`。',
          '完整函数签名与配置项见 [Node API 参考](../api/node.html)。',
        ],
        code: {
          lang: 'bash',
          title: 'install',
          content: 'pnpm add @vue-static-template/node',
        },
        tip: {
          variant: 'warning',
          title: '定位边界',
          body: '本包面向离线、批处理与低频渲染，不对标 EJS / Eta 这类高并发 HTTP 请求级服务端模板引擎。',
        },
      },
      {
        id: 'compile-file-and-source',
        heading: '最小端到端示例（compileFile 与 createCompiler）',
        paragraphs: [
          '单次编译调用 `compileFile()` 或 `compileSource()`，开启 `template: true` 与 `inlineCss: true` 可直接得到自包含单文件 HTML（适合邮件和离线报表）。批量编译请复用 `createCompiler()` 共享解析缓存。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'email.ts',
            content: `import { compileFile } from '@vue-static-template/node'

const { html } = await compileFile('emails/welcome.vue', {
  rootDir: process.cwd(),
  alias: { '@': './emails' },
  template: true,
  inlineCss: true,
  lang: 'zh-CN',
  title: '欢迎注册',
  props: { userName: '小明', verifyUrl: 'https://example.com/verify' },
})`,
          },
          {
            lang: 'ts',
            title: 'batch.ts',
            content: `import { createCompiler } from '@vue-static-template/node'

const compiler = createCompiler({
  rootDir: process.cwd(),
  template: './index.html',
  resolveImport: (pkg) => \`https://esm.sh/\${pkg}\`,
})

const q1 = await compiler.compile('reports/q1.vue', { htmlFileName: 'q1.html' })
const q2 = await compiler.compile('reports/q2.vue', { htmlFileName: 'q2.html' })
compiler.clearCache()`,
          },
        ],
      },
      {
        id: 'bare-esm-and-unocss',
        heading: '核心边界：裸 ESM、UnoCSS 与常驻缓存',
        paragraphs: [
          '`@vue-static-template/node` 不内置打包器，组件引用的第三方依赖默认保留为裸 ESM 导入并汇总在 `result.npmImports` 中，可通过 `resolveImport` 重写为 CDN 地址、通过 `head.scripts` 注入 Import Map，或交给 Rolldown / esbuild 二次打包。外部 UnoCSS 可通过 `@unocss/core` 生成后经 `injectHtmlShell()` 注入。',
        ],
        tip: {
          variant: 'warning',
          title: '常驻进程中的 clearCache() 注意事项',
          body: '静态 `.ts` 数据模块经 Node.js 原生 ESM `import(data:...)` 执行，常规批处理复用 `createCompiler()` 内存零增长；请勿在 7×24 常驻 HTTP 服务中按请求调用 `clearCache()`，如需周期性热重载请放到可回收的 `node:worker_threads` 中编译。',
        },
      },
    ],
  },
  {
    slug: 'core-and-browser',
    group: '架构与进阶',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    title: '编译内核和浏览器编译',
    summary:
      '零文件系统依赖的 @vue-static-template/core：自定义 StaticDataResolver、浏览器入口 ./browser 与 CompilerRuntime 适配层。',
    sections: [
      {
        id: 'pure-compiler-and-resolver',
        heading: '纯编译内核与自定义 StaticDataResolver',
        paragraphs: [
          '`@vue-static-template/core` 不包含文件系统读写与 HTML 壳组装。编译单文件 SFC 调用 `compileSfc()`；编译含子组件、布局和静态数据的页面调用 `compilePage()` 并实现 `StaticDataResolver`（`resolveImport`、`readFile`、`loadStaticData`）。完整签名见 [Core API 参考](../api/core.html)。',
        ],
        code: {
          lang: 'ts',
          title: 'vfs-compile.ts',
          content: `import { compilePage, type StaticDataResolver } from '@vue-static-template/core'

const vfs: Record<string, string> = {
  '/Badge.vue': '<template><span class="badge"><slot /></span></template>',
  '/index.vue':
    '<script setup lang="ts">import Badge from "./Badge.vue"</script><template><Badge>0 B JS</Badge></template>',
}

const resolver: StaticDataResolver = {
  resolveImport: (spec) => (spec.startsWith('./') ? \`/\${spec.slice(2)}\` : null),
  readFile: (filePath) => vfs[filePath] ?? '',
  loadStaticData: async () => ({}),
}

const result = await compilePage({ entryFile: '/index.vue', resolver })`,
        },
      },
      {
        id: 'browser-entry',
        heading: '浏览器内实时编译（./browser）',
        paragraphs: [
          '`@vue-static-template/core/browser` 整条编译路径零 `node:*` 与原生二进制依赖，可直接运行在浏览器主线程或 Web Worker 中（本站的 [在线游乐场](../playground/index.html) 即基于此入口构建）。',
        ],
        code: {
          lang: 'ts',
          title: 'browser-compile.ts',
          content: `import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'

export async function compileInBrowser(source: string) {
  try {
    return { ok: true as const, ...(await compileSfcBrowser(source, 'App.vue', { format: true })) }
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
        heading: 'CompilerRuntime 适配边界',
        paragraphs: [
          '核心之所以能同时运行在 Node.js 与浏览器，是因为 AST 解析、TypeScript 擦除与代码排版全部收敛在 `CompilerRuntime` 四个方法之后（`parseScriptAst`、`parseJsExpression`、`stripTypeScript`、`formatCode`）。',
        ],
        table: {
          headers: ['运行环境', '内置适配器', '底层实现'],
          rows: [
            [
              'Node.js（默认入口）',
              '`nodeRuntime`',
              '原生 `oxc-parser` / `oxc-transform` + 内置轻量排版器',
            ],
            [
              '浏览器（`./browser`）',
              '`browserRuntime`',
              '纯 JS 语法解析与类型擦除 + 同源轻量排版器',
            ],
          ],
        },
        tip: {
          variant: 'default',
          title: '选包边界',
          body: '只需在 Node.js 编译磁盘 `.vue` 文件并组装 HTML 时优先用 `@vue-static-template/node`；仅在需要虚拟文件系统、自定义运行时或浏览器端编译时直接面向 `@vue-static-template/core`。',
        },
      },
    ],
  },
]
