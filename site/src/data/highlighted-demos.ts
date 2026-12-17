import fs from 'node:fs'
import path from 'node:path'
import { highlightCode } from 'vite-plugin-vue-static'

interface DemoSnippets {
  homeCounter: string
  isolatedCounters: string
  dynamicList: string
  conditionalRender: string
  shadcnUiKit: string
}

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
└── playground/index.vue    # DemoBlock 交互游乐场 + UI 组件`

const distTreeCode = `dist/
├── index.html / 404.html
├── docs/*.html                 # 6 篇指南页面（仅 HTML）
├── api/*.html                  # 3 篇 API 参考页面（仅 HTML）
├── playground/index.html       # 交互游乐场页面
└── assets/
    ├── css/
    │   ├── uno.css / transitions.css
    │   ├── pages/index.css
    │   └── components/         # layout / docs-slug / api-slug / ui-*
    └── js/
        ├── pages/              # index / docs-slug / api-slug / playground
        ├── components/         # layout / theme-toggle / demo-block / ui-*
        └── vendor/lodash-es.js # Tree-shaken 独立拆包`

export const homeCounterHtml = await highlightCode(snippets.homeCounter, 'vue')
export const isolatedCountersHtml = await highlightCode(snippets.isolatedCounters, 'vue')
export const dynamicListHtml = await highlightCode(snippets.dynamicList, 'vue')
export const conditionalRenderHtml = await highlightCode(snippets.conditionalRender, 'vue')
export const shadcnUiKitHtml = await highlightCode(snippets.shadcnUiKit, 'vue')
export const sourceTreeHtml = await highlightCode(sourceTreeCode, 'bash')
export const distTreeHtml = await highlightCode(distTreeCode, 'bash')
