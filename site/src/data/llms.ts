import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'
import { apiEntries } from './api/index.js'
import { docArticles } from './docs/index.js'
import type { DocCodeBlock, DocDiagramId, DocEntry, DocSection } from './doc-types.js'

const DIAGRAM_MARKDOWN_SUMMARIES: Record<DocDiagramId, string> = {
  'package-layers': [
    '- **上层封装**：`vite-plugin-vue-static`（Vite 8 站点构建首选：`src/pages/`、`layout.vue`、UnoCSS、HMR）与 `@vue-static-template/node`（零 Vite 依赖，纯内存 `compileFile()`、`inlineCss`、`template` 壳）。',
    '- **底层内核**：共同调用 `@vue-static-template/core`（零 `fs` / 零 HTML 壳，提供 `compileSfc()`、`compilePage()`、双端 `nodeRuntime` / `browserRuntime` 适配层与按需 `./reactivity` 轻信号内核）。',
  ].join('\n'),
  'compile-pipeline':
    '- **构建期静态编译管线**：Vue 3 SFC 源码（`<script setup lang="ts">` + `<template>` + `<style scoped>`） → 构建期静态分析（静态求值与分支剪枝、追踪 `ref` 依赖生成精准更新，不执行浏览器脚本） → 原生静态产物（语义化缩进可读 HTML、Lightning CSS 压缩 CSS、纯展示 `0 B` 或局部原生 ESM JS）。',
  'layout-a-tree':
    '- **Layout A 产物分层**：根目录仅输出可读 HTML（`index.html`、`docs/*.html`），其余资源全部收入 `assets/`（CSS 默认按 `build.cssCodeSplit: true` 输出单页 `css/pages/<page>.css`，或多页按保序布局前缀分组提取 `css/common-[hash].css`、`css/common-2-[hash].css` 加 `css/pages/<page>.css`，设为 `false` 时合并为 `css/style-[hash].css`；JS 分层输出至 `js/{pages,components,composables,utils}/*` 与压缩带哈希的 `js/vendor/<pkg>-[hash].js`）。',
  'reactivity-modes': [
    '- **模式 A（0 B 编译期擦除）**：可证明安全的局部标量基本值 `ref()` 与 `computed()`（无引用逃逸）直接剥壳为普通 `let`、getter 与作用域消歧后的精准 DOM 更新函数，0 B 运行时且不生成 vendor 内核。',
    '- **模式 B（惰性深层 Proxy 信号内核）**：涉及 Object、Array、`Map`、`Set` 深层状态、引用逃逸、调用外部 `useXxx`、`watch()` 或 `watchEffect()` 时，自动切换为单份零依赖惰性深层 `Proxy` 内核（Tree-shaking 后 `gzip` 约 3.7 KB）并跨页共享 `reactivity-[hash].js` 与 `assets/js/composables/`。',
  ].join('\n'),
  'css-cascade': [
    '1. **全局样式**：`index.html` 的 `<link rel="stylesheet">`（公共变量与重置；`build.cssCodeSplit: false` 时自动隔离为 `assets/css/global-[hash].css`）。',
    '2. **UnoCSS 原子样式**：`unocss/vite` 自动扫描源码与展开 HTML 后并入站点 CSS。',
    '3. **页面过渡样式**：多页站点自动生成 `120 ms` `@view-transition` 并合入站点 CSS。',
    '4. **外层到内层布局的共享与组件 CSS**：推荐将全站共享 CSS 或组件库公共 Token 放在根 `layout.vue` 副作用导入，以稳定进入 `assets/css/common-[hash].css` 跨页复用。',
    '5. **当前页共享 CSS、组件 CSS 与页面自身 CSS**：按原层序合并至 `assets/css/pages/<page>.css`（批量路由共享 `pages/<batchSlug>.css`），每页最多 1～2 个 `<link>`。',
  ].join('\n'),
  'nested-layouts':
    '- **嵌套布局包裹关系**：`src/pages/layout.vue`（全站顶栏、搜索与页脚） → `src/pages/docs/layout.vue`（文档侧边栏与移动端目录） → `src/pages/docs/[slug].vue`（经 `.paths.ts` 批量展开的文档页）；每层自动注入静态 props：`currentPath`、`pageTitle` 和 `rootPrefix`。',
  'islands-architecture':
    '- **静态外壳 + 轻量交互孤岛**：Header 导航骨架、文章正文、产品方案卡片与 Footer（含原生 `popover` 和 `<details>`）在构建期展开为 `0 B JS`；仅 `ThemeToggle`、`BillingToggle` 等叶子组件产出独立轻量 ESM。',
  'runtime-adapters': [
    '- **`nodeRuntime`（默认）**：基于原生 `oxc-parser` 与 `oxc-transform`，面向构建机与 CLI 极致速度。',
    '- **`browserRuntime`（`./browser`）**：基于 `@vue/compiler-sfc` 的 `babelParse` 与 `sucrase`，可在浏览器主线程或 Worker 直接编译。',
    '- **自定义 Runtime**：实现 `CompilerRuntime` 的 4 个适配方法，可对接 Edge Runtime、自定义沙箱或单测环境；双端共用零依赖内置轻量排版器，支持传入 Prettier 或 Oxfmt 回调。',
  ].join('\n'),
}

export interface SearchIndexItem {
  kind: 'doc' | 'api' | 'page'
  group: string
  pageTitle: string
  heading: string
  path: string
  content: string
}

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'

export function stripInlineMarkdown(text: string): string {
  const codeTokens: string[] = []
  const withPlaceholders = text.replace(/`([^`]+)`/g, (_match, inner: string) => {
    const token = `\0CODE_${codeTokens.length}\0`
    codeTokens.push(inner)
    return token
  })
  const withoutBold = withPlaceholders.replace(/\*\*([^*]+)\*\*/g, '$1')
  return withoutBold
    .replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildSectionSearchText(entry: DocEntry, section: DocSection, isFirst: boolean): string {
  const parts: string[] = []
  if (isFirst) parts.push(entry.summary)
  for (const p of section.paragraphs) parts.push(p)
  if (section.diagram) parts.push(DIAGRAM_MARKDOWN_SUMMARIES[section.diagram])
  if (section.cards) {
    for (const card of section.cards.items) parts.push(`${card.title} ${card.description}`)
  }
  if (section.steps) {
    for (const step of section.steps) {
      parts.push(`${step.title} ${step.badge ?? ''} ${step.description}`)
    }
  }
  if (section.compare) {
    parts.push(
      section.compare.left.title,
      ...section.compare.left.items,
      section.compare.right.title,
      ...section.compare.right.items,
    )
  }
  if (section.bullets) parts.push(...section.bullets)
  if (section.tip) parts.push(`${section.tip.title} ${section.tip.body}`)
  const codeBlocks = section.codes ?? (section.code ? [section.code] : [])
  for (const block of codeBlocks) {
    if (block.title) parts.push(block.title)
  }
  if (section.signature?.title) parts.push(section.signature.title)
  if (section.table) {
    for (const row of section.table.rows) parts.push(row.join(' '))
  }
  return stripInlineMarkdown(parts.join(' '))
}

function buildSearchIndex(docs: DocEntry[], apis: DocEntry[]): SearchIndexItem[] {
  const items: SearchIndexItem[] = []
  const appendEntries = (entries: DocEntry[], kind: 'doc' | 'api', prefix: string) => {
    for (const entry of entries) {
      entry.sections.forEach((section, index) => {
        items.push({
          kind,
          group: entry.group,
          pageTitle: entry.title,
          heading: section.heading,
          path: `${prefix}/${entry.slug}.html#${section.id}`,
          content: buildSectionSearchText(entry, section, index === 0),
        })
      })
    }
  }

  appendEntries(docs, 'doc', 'docs')
  appendEntries(apis, 'api', 'api')
  items.push({
    kind: 'page',
    group: '在线工具',
    pageTitle: '在线游乐场',
    heading: '浏览器内实时编译和预览',
    path: 'playground/index.html',
    content:
      '基于 @vue-static-template/core/browser 的在线游乐场 Playground，实时编写 Vue 3 SFC 并查看编译产物 HTML、CSS 和原生 JS 预览。',
  })

  return items
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Build-time inline Markdown helper (`code` and **bold**) for static docs rendering (0 B JS). */
export function renderInlineMarkdown(text: string): string {
  const escaped = escapeHtml(text)
  const codeTokens: string[] = []
  const withPlaceholders = escaped.replace(/`([^`]+)`/g, (_match, inner: string) => {
    const token = `\0CODE_${codeTokens.length}\0`
    codeTokens.push(`<code class="doc-inline-code">${inner}</code>`)
    return token
  })
  const withBold = withPlaceholders.replace(
    /\*\*([^*]+)\*\*/g,
    '<strong class="font-semibold text-foreground">$1</strong>',
  )
  return withBold.replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function renderCodeBlock(block: DocCodeBlock): string {
  const titleLine = block.title ? `<!-- ${block.title} -->\n` : ''
  return `${titleLine}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function renderSectionMarkdown(section: DocSection, isApi: boolean): string {
  const headingSuffix = section.badge ? `（${section.badge}）` : ''
  const blocks: string[] = [`## ${section.heading}${headingSuffix}`]

  if (section.signature) {
    blocks.push(`**类型签名**\n\n${renderCodeBlock(section.signature)}`)
  }

  for (const paragraph of section.paragraphs) {
    blocks.push(paragraph)
  }

  if (section.diagram) {
    blocks.push(DIAGRAM_MARKDOWN_SUMMARIES[section.diagram])
  }

  if (section.cards && section.cards.items.length > 0) {
    blocks.push(
      section.cards.items
        .map((item) => {
          const suffix = item.badge ? `（${item.badge}）` : ''
          const link = item.href ? `（[${item.hrefLabel ?? '查看详情'}](${item.href})）` : ''
          return `- **${item.title}**${suffix}：${item.description}${link}`
        })
        .join('\n'),
    )
  }

  if (section.steps && section.steps.length > 0) {
    blocks.push(
      section.steps
        .map((step, idx) => {
          const badgeSuffix = step.badge ? `（${step.badge}）` : ''
          return `${idx + 1}. **${step.title}**${badgeSuffix}：${step.description}`
        })
        .join('\n'),
    )
  }

  if (section.compare) {
    const leftLines = section.compare.left.items.map((item) => `- ${item}`).join('\n')
    const rightLines = section.compare.right.items.map((item) => `- ${item}`).join('\n')
    blocks.push(
      `### ${section.compare.left.title}\n\n${leftLines}\n\n### ${section.compare.right.title}\n\n${rightLines}`,
    )
  }

  if (section.bullets && section.bullets.length > 0) {
    blocks.push(section.bullets.map((item) => `- ${item}`).join('\n'))
  }

  const codeBlocks = section.codes ?? (section.code ? [section.code] : [])

  const renderTable = (): string | null => {
    if (!section.table) return null
    const header = `| ${section.table.headers.map(escapeCell).join(' | ')} |`
    const divider = `| ${section.table.headers.map(() => '---').join(' | ')} |`
    const rows = section.table.rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`)
    return [header, divider, ...rows].join('\n')
  }

  if (isApi) {
    const tableMd = renderTable()
    if (tableMd) blocks.push(tableMd)
    for (const block of codeBlocks) {
      blocks.push(renderCodeBlock(block))
    }
  } else {
    for (const block of codeBlocks) {
      blocks.push(renderCodeBlock(block))
    }
    if (section.demo) {
      const absPath = path.resolve(import.meta.dirname, '..', section.demo.sourcePath)
      const demoSource = fs.readFileSync(absPath, 'utf-8').trim()
      blocks.push(
        `**${section.demo.title}**：${section.demo.description}\n\n<!-- src/${section.demo.sourcePath} -->\n\`\`\`vue\n${demoSource}\n\`\`\``,
      )
    }
    const tableMd = renderTable()
    if (tableMd) blocks.push(tableMd)
  }

  if (section.tip) {
    blocks.push(`> **${section.tip.title}**：${section.tip.body}`)
  }

  return blocks.join('\n\n')
}

function renderEntryMarkdown(entry: DocEntry, isApi: boolean): string {
  const parts: string[] = [`# ${entry.title}`, `> ${entry.summary}`]
  for (const section of entry.sections) {
    parts.push(renderSectionMarkdown(section, isApi))
  }
  return `${parts.join('\n\n')}\n`
}

export function createSiteLlmsFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const docs = docArticles
  const apis = apiEntries

  const docFiles: StaticFilesMap = {}
  const docLinks: string[] = []
  const apiLinks: string[] = []
  const fullParts: string[] = [
    '# Vue Static Template 完整文档\n\n> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，提供 Node.js 编程式编译包 `@vue-static-template/node` 和双端编译内核 `@vue-static-template/core`，并配套官方 Markdown 扩展包 `@vue-static-template/markdown` 和按需组合式函数包 `@vue-static-template/use`。站点构建默认输出轻量排版可读的 HTML 和轻响应式 JS，CSS 默认经 Vite 8 原生 Lightning CSS 压缩。',
  ]

  for (const doc of docs) {
    const relPath = `docs/${doc.slug}.md`
    const markdown = renderEntryMarkdown(doc, false)
    docFiles[relPath] = markdown
    docLinks.push(`- [${doc.title}](${baseUrl}${relPath}): ${doc.summary}`)
    fullParts.push(markdown.trim())
  }

  for (const api of apis) {
    const relPath = `api/${api.slug}.md`
    const markdown = renderEntryMarkdown(api, true)
    docFiles[relPath] = markdown
    apiLinks.push(`- [${api.title}](${baseUrl}${relPath}): ${api.summary}`)
    fullParts.push(markdown.trim())
  }

  const llmsIndex = [
    '# Vue Static Template',
    '',
    '> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，提供 `@vue-static-template/node` 和 `@vue-static-template/core`（含 `./browser`），并配套官方扩展包 `@vue-static-template/markdown` 和 `@vue-static-template/use`。默认输出轻量排版可读的原生 HTML 和轻响应式 JS，CSS 默认经 Vite 8 原生 Lightning CSS 压缩，无 VDOM 和水合注释。',
    '',
    '## 完整上下文',
    '',
    `- [完整文档合并版（llms-full.txt）](${baseUrl}llms-full.txt): 包含全部指南、语法清单和 API 参考的单一纯文本 Markdown。`,
    '',
    '## 文档指南',
    '',
    ...docLinks,
    '',
    '## API 参考',
    '',
    ...apiLinks,
    '',
  ].join('\n')

  const searchIndex = buildSearchIndex(docs, apis)
  const commandIndex = searchIndex.map((item) => ({
    id: item.path,
    title: item.heading || item.pageTitle,
    subtitle: `${item.group} · ${item.pageTitle}`,
    group: item.kind === 'api' ? 'API' : item.kind === 'page' ? '工具' : '文档',
    keywords: `${item.pageTitle} ${item.heading} ${item.group} ${item.content}`.slice(0, 320),
  }))

  return {
    'llms.txt': llmsIndex,
    'llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'assets/command-index.json': JSON.stringify(commandIndex),
    ...docFiles,
  }
}
