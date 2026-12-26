import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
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
const siteRoot = path.resolve(siteSrcRoot, '..')
const siteRequire = createRequire(path.join(siteRoot, 'package.json'))
const snippetsPath = path.resolve(import.meta.dirname, './demo-snippets.json')
const snippets = JSON.parse(fs.readFileSync(snippetsPath, 'utf-8')) as DemoSnippets

const sourceTreeCode = `src/pages/
├── layout.vue            # 顶栏导航和主题切换
├── index.vue             # 首页
├── 404.vue               # 404 页面
├── docs/
│   ├── layout.vue        # 指南侧栏和移动端抽屉
│   ├── [slug].paths.ts   # 批量文章数据
│   └── [slug].vue        # 共享 pages/docs-slug.css
├── api/
│   ├── layout.vue        # API 侧栏和移动端抽屉
│   ├── [slug].paths.ts   # API 参考批量数据
│   └── [slug].vue        # 共享 pages/api-slug.css
└── playground/index.vue  # 浏览器实时编译游乐场`

const distTreeCode = `dist/
├── index.html / 404.html
├── llms.txt / llms-full.txt  # AI 文档索引和全文
├── docs/*.{html,md}          # 指南页和 Markdown
├── api/*.{html,md}           # API 页和 Markdown
├── playground/index.html     # 实时编译游乐场
└── assets/
    ├── css/                  # 默认 Lightning CSS 压缩
    │   ├── common-[hash].css # 跨页公共前缀
    │   └── pages/            # 各页独立样式
    └── js/
        ├── pages/            # 可读页面入口
        ├── components/       # 可读交互组件
        ├── composables/      # 可读共享组合式函数
        ├── utils/            # 按需本地 .ts 工具
        └── vendor/           # 压缩的第三方依赖`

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
    if (specifier.startsWith('@vue-static-template/lulu/')) {
      try {
        return siteRequire.resolve(specifier)
      } catch {
        return null
      }
    }
    return null
  },
  readFile(filePath) {
    if (filePath === virtualHomeDemoEntry) {
      return snippets.homeCounter
    }
    return fs.readFileSync(filePath, 'utf-8')
  },
  async loadStaticData(filePath) {
    return (await import(pathToFileURL(filePath).href)) as Record<string, unknown>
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
  distSummary: `${formatDistSummary(highlightedDistFiles)} · 单页内核逻辑产物`,
}

export { sourceTreeCode, sourceTreeHtml, distTreeCode, distTreeHtml }
