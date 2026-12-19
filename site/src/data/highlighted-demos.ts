import fs from 'node:fs'
import path from 'node:path'
import { compilePage, type StaticDataResolver } from '@vue-static-template/core'
import { highlightCode } from '../utils/highlight'
import {
  buildDistFilesFromPage,
  buildDistTreeNodes,
  formatDistSummary,
  type DistOutputFile,
} from '../playground/dist-tree'

interface DemoSnippets {
  homeCounter: string
}

const siteSrcRoot = path.resolve(import.meta.dirname, '..')
const snippetsPath = path.resolve(import.meta.dirname, './demo-snippets.json')
const snippets = JSON.parse(fs.readFileSync(snippetsPath, 'utf-8')) as DemoSnippets

const sourceTreeCode = `src/pages/
├── layout.vue              # 顶栏导航和深浅色切换
├── index.vue               # 首页
├── 404.vue                 # 404.html
├── docs/
│   ├── layout.vue          # 指南侧栏和移动端抽屉
│   ├── [slug].paths.ts     # 16 篇指南批量数据
│   └── [slug].vue          # 共享 docs-slug.css
├── api/
│   ├── layout.vue          # API 侧栏和移动端抽屉
│   ├── [slug].paths.ts     # 4 篇 API 参考批量数据
│   └── [slug].vue          # 共享 api-slug.css
└── playground/index.vue    # 浏览器内实时 SFC 编译游乐场`

const distTreeCode = `dist/
├── index.html / 404.html
├── llms.txt / llms-full.txt        # AI 友好文档索引和全文
├── docs/*.{html,md}                # 16 篇指南页面和单篇 Markdown
├── api/*.{html,md}                 # 4 篇 API 参考页面和单篇 Markdown
├── playground/index.html           # 实时编译游乐场页面
└── assets/
    ├── css/                        # 默认经 Vite 8 Lightning CSS 压缩
    │   ├── uno-[hash].css          # UnoCSS 原子样式
    │   ├── transitions-[hash].css  # 原生视图过渡样式
    │   ├── shared/                 # <script setup> 副作用共享外部 CSS
    │   ├── pages/                  # 仅页面自身 <style> 产物
    │   └── components/             # layout / docs-slug / api-slug / ui-*
    └── js/
        ├── pages/                  # 可读业务入口（index / docs-slug / api-slug / playground）
        ├── components/             # 可读交互组件（layout / theme-toggle / demo-block / ui-*）
        ├── composables/            # 可读共享组合式函数（use-clipboard / use-dark / use-dialog）
        ├── utils/                  # 按需输出的浏览器侧本地 .ts 工具模块
        └── vendor/                 # Tree-shaken 且压缩（reactivity / lodash-es / core browser）`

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

const rawDistFiles = buildDistFilesFromPage({
  title: '轻响应式实时预览',
  html: compiledHomeCounter.html,
  styles: compiledHomeCounter.styles,
  scripts: compiledHomeCounter.scripts,
})

const [homeCounterHtml, highlightedDistFiles, sourceTreeHtml, distTreeHtml] = await Promise.all([
  highlightCode(snippets.homeCounter, 'vue'),
  Promise.all(
    rawDistFiles.map(async (file): Promise<DistOutputFile> => ({
      ...file,
      highlightedHtml: await highlightCode(file.code, file.lang),
    })),
  ),
  highlightCode(sourceTreeCode, 'bash'),
  highlightCode(distTreeCode, 'bash'),
])

export const homeCounterDemo = {
  sourceName: 'index.vue',
  code: snippets.homeCounter,
  highlightedCode: homeCounterHtml,
  outputFiles: highlightedDistFiles,
  treeNodes: buildDistTreeNodes(highlightedDistFiles),
  distSummary: formatDistSummary(highlightedDistFiles),
}

export { homeCounterHtml, sourceTreeCode, sourceTreeHtml, distTreeCode, distTreeHtml }
