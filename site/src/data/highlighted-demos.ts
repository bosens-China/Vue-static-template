import fs from 'node:fs'
import path from 'node:path'
import { compilePage, type StaticDataResolver } from '@vue-static-template/core'
import { highlightCode } from 'vite-plugin-vue-static'

interface DemoSnippets {
  homeCounter: string
}

const siteSrcRoot = path.resolve(import.meta.dirname, '..')
const snippetsPath = path.resolve(import.meta.dirname, './demo-snippets.json')
const snippets = JSON.parse(fs.readFileSync(snippetsPath, 'utf-8')) as DemoSnippets

const sourceTreeCode = `src/pages/
├── layout.vue              # 顶栏导航 + 深浅色切换
├── index.vue               # 首页
├── 404.vue                 # 404.html
├── docs/
│   ├── layout.vue          # 指南侧栏 + 移动端抽屉
│   ├── [slug].paths.ts     # Node.js 原生 ESM 批量数据
│   └── [slug].vue          # 6 篇文档共享 docs-slug.css
├── api/
│   ├── layout.vue          # API 侧栏 + 移动端抽屉
│   ├── [slug].paths.ts     # 3 篇 API 参考批量数据
│   └── [slug].vue          # 共享 api-slug.css
└── playground/index.vue    # 浏览器内实时 SFC 编译器游乐场`

const distTreeCode = `dist/
├── index.html / 404.html
├── docs/*.html                 # 6 篇指南页面（仅 HTML）
├── api/*.html                  # 3 篇 API 参考页面（仅 HTML）
├── playground/index.html       # 实时编译游乐场页面
└── assets/
    ├── css/
    │   ├── uno.css / transitions.css
    │   ├── pages/              # 按页拆分的页面样式与 UnoCSS
    │   └── components/         # layout / docs-slug / api-slug / ui-*
    └── js/
        ├── pages/              # index / docs/* / api-slug / playground
        ├── components/         # layout / theme-toggle / demo-block / ui-*
        └── vendor/             # Tree-shaken 独立拆包（lodash-es / core browser）`

const virtualHomeDemoEntry = path.resolve(siteSrcRoot, 'pages/__home-counter-demo.vue')

const homeDemoResolver: StaticDataResolver = {
  resolveImport(specifier, importer) {
    if (specifier.startsWith('@/')) {
      const target = path.resolve(siteSrcRoot, specifier.slice(2))
      return fs.existsSync(target) ? target : null
    }
    if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(importer), specifier)
      return fs.existsSync(target) ? target : null
    }
    return null
  },
  readFile(filePath) {
    if (filePath === virtualHomeDemoEntry) {
      return snippets.homeCounter
    }
    return fs.readFileSync(filePath, 'utf-8')
  },
  async loadStaticData() {
    return {}
  },
}

const compiledHomeCounter = await compilePage({
  entryFile: virtualHomeDemoEntry,
  pagePrefix: 'index',
  resolver: homeDemoResolver,
  format: true,
})

const homeCompiledHtml = compiledHomeCounter.html.trim()
const homeCompiledCss = compiledHomeCounter.styles
  .map((asset) => `/* ${asset.fileName} */\n${asset.code.trim()}`)
  .join('\n\n')
const homeCompiledJs = compiledHomeCounter.scripts
  .map((asset) => `// ${asset.fileName}\n${asset.code.trim()}`)
  .join('\n\n')

const [
  homeCounterHtml,
  homeCounterCompiledHtml,
  homeCounterCompiledCss,
  homeCounterCompiledJs,
  sourceTreeHtml,
  distTreeHtml,
] = await Promise.all([
  highlightCode(snippets.homeCounter, 'vue'),
  homeCompiledHtml ? highlightCode(homeCompiledHtml, 'html') : Promise.resolve(''),
  homeCompiledCss ? highlightCode(homeCompiledCss, 'css') : Promise.resolve(''),
  homeCompiledJs ? highlightCode(homeCompiledJs, 'js') : Promise.resolve(''),
  highlightCode(sourceTreeCode, 'bash'),
  highlightCode(distTreeCode, 'bash'),
])

export const homeCounterDemo = {
  code: snippets.homeCounter,
  highlightedCode: homeCounterHtml,
  compiledHtml: homeCompiledHtml,
  highlightedCompiledHtml: homeCounterCompiledHtml,
  compiledCss: homeCompiledCss,
  highlightedCompiledCss: homeCounterCompiledCss,
  compiledJs: homeCompiledJs,
  highlightedCompiledJs: homeCounterCompiledJs,
}

export { homeCounterHtml, sourceTreeHtml, distTreeHtml }
