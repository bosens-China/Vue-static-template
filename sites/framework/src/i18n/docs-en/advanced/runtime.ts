import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const runtimeDocs: DocEntry[] = [
  {
    slug: 'node-compiler',
    ...enDocMeta['node-compiler']!,
    sections: [
      {
        id: 'install-and-positioning',
        heading: 'Use Cases & Installation',
        paragraphs: [
          '`@vue-static-template/node` has zero Vite dependency and returns an in-memory `files` map without forcing disk writes—ideal for HTML email templates, PDF/offline report exports, CMS publish hooks, and custom build scripts. For full multi-page websites, use `vite-plugin-vue-static`.',
          'See [Node API Reference](../api/node.html) for complete signatures and options.',
        ],
        code: {
          lang: 'bash',
          title: 'install',
          content: 'pnpm add @vue-static-template/node',
        },
        tip: {
          variant: 'warning',
          title: 'Scope Boundary',
          body: 'Designed for offline, batch, and low-frequency rendering—not high-concurrency per-HTTP-request SSR templating like EJS or Eta.',
        },
      },
      {
        id: 'compile-file-and-source',
        heading: 'End-to-End Examples (compileFile & createCompiler)',
        paragraphs: [
          'Call `compileFile()` or `compileSource()` for one-off renders; enable `template: true` and `inlineCss: true` to produce self-contained single-file HTML for emails or reports. For batch builds, reuse `createCompiler()` to share its resolution cache.',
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
  lang: 'en-US',
  title: 'Welcome aboard',
  props: { userName: 'Alex', verifyUrl: 'https://example.com/verify' },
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
        heading: 'Core Boundaries: Bare ESM, UnoCSS & Long-Lived Caches',
        paragraphs: [
          '`@vue-static-template/node` does not bundle npm packages; third-party imports remain bare ESM specifiers reported in `result.npmImports`.',
          'Rewrite them to CDN URLs with `resolveImport`, inject an Import Map via `head.scripts`, or bundle with Rolldown/esbuild. External UnoCSS output from `@unocss/core` can be injected via `injectHtmlShell()`.',
        ],
        tip: {
          variant: 'warning',
          title: 'clearCache() in Long-Lived Processes',
          body: 'Static `.ts` data modules execute via native Node.js `import(data:...)`, so batch runs reusing `createCompiler()` stay flat in memory. Never call `clearCache()` per request in a 24/7 HTTP server—run periodic hot-reloading compiles inside disposable `node:worker_threads` instead.',
        },
      },
    ],
  },
  {
    slug: 'core-and-browser',
    ...enDocMeta['core-and-browser']!,
    sections: [
      {
        id: 'pure-compiler-and-resolver',
        heading: 'Pure Kernel & Custom StaticDataResolver',
        paragraphs: [
          '`@vue-static-template/core` performs zero filesystem I/O or HTML shell assembly; call `compileSfc()` for a single SFC.',
          'To compile pages with child components, layouts, and static data modules, call `compilePage()` with a `StaticDataResolver` (`resolveImport`, `readFile`, `loadStaticData`). See [Core API Reference](../api/core.html).',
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
        heading: 'In-Browser Compilation (./browser)',
        paragraphs: [
          '`@vue-static-template/core/browser` has zero `node:*` or native binary dependencies and runs directly in the browser main thread or a Web Worker (powering this site’s [Online Playground](../playground/index.html)).',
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
        heading: 'CompilerRuntime Adapter Boundary',
        paragraphs: [
          'The same kernel targets both Node.js and browsers because parsing, TypeScript stripping, and formatting sit behind `CompilerRuntime`: four required methods (`parseScriptAst`, `parseJsExpression`, `stripTypeScript`, `formatCode`) and two optional methods (`checkScriptSyntax?`, `scanModuleMetadata?`).',
        ],
        table: {
          headers: ['Environment', 'Built-In Adapter', 'Underlying Implementation'],
          rows: [
            [
              'Node.js (default entry)',
              '`nodeRuntime`',
              'Native `oxc-parser` / `oxc-transform` + built-in lightweight formatter',
            ],
            [
              'Browser (`./browser`)',
              '`browserRuntime`',
              'Pure JS syntax parser & TypeScript stripper + shared formatter',
            ],
          ],
        },
        tip: {
          variant: 'default',
          title: 'Which Package to Pick',
          body: 'Prefer `@vue-static-template/node` for compiling `.vue` files from disk and assembling HTML shells in Node.js; use `@vue-static-template/core` directly when supplying a virtual filesystem, custom runtime, or browser compilation.',
        },
      },
    ],
  },
]
