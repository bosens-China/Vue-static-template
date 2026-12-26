import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'
import { apiEntries } from './api/index.js'
import { docArticles } from './docs/index.js'
import type { DocCodeBlock, DocDiagramId, DocEntry, DocSection } from './doc-types.js'
import {
  LULU_COMPONENTS_ROOT,
  LULU_GUIDES_ROOT,
  loadAllComponentMetas,
  loadAllLuluGuideMetas,
  parseComponentFrontmatter,
  parseGuideFrontmatter,
  parseMarkdownWithDemoDirectives,
  type ComponentMeta,
  type LuluGuideMeta,
} from './lulu/index.js'
import { hooksEntries } from './use/index.js'

const DIAGRAM_MARKDOWN_SUMMARIES: Record<DocDiagramId, string> = {
  'package-layers':
    '- **上层封装**：`vite-plugin-vue-static`（Vite 8 站点构建首选：`src/pages/`、`layout.vue`、UnoCSS、HMR）与 `@vue-static-template/node`（零 Vite 依赖，纯内存 `compileFile()`、`inlineCss`、`template` 壳）。\n- **底层内核**：共同调用 `@vue-static-template/core`（零 `fs` / 零 HTML 壳，提供 `compileSfc()`、`compilePage()`、双端 `nodeRuntime` / `browserRuntime` 适配层与按需 `./reactivity` 轻信号内核）。',
  'compile-pipeline':
    '- **构建期静态编译管线**：Vue 3 SFC 源码（`<script setup lang="ts">` + `<template>` + `<style scoped>`） → 构建期静态分析（静态求值与分支剪枝、追踪 `ref` 依赖生成精准更新，不执行浏览器脚本） → 原生静态产物（语义化缩进可读 HTML、Lightning CSS 压缩 CSS、纯展示 `0 B` 或局部原生 ESM JS）。',
  'layout-a-tree':
    '- **Layout A 产物分层**：根目录仅输出可读 HTML（`index.html`、`docs/*.html`），其余资源全部收入 `assets/`（CSS 默认按 `build.cssCodeSplit: true` 输出单页 `css/pages/<page>.css`，或多页按保序布局前缀分组提取 `css/common-[hash].css`、`css/common-2-[hash].css` 加 `css/pages/<page>.css`，设为 `false` 时合并为 `css/style-[hash].css`；JS 分层输出至 `js/{pages,components,composables,utils}/*` 与压缩带哈希的 `js/vendor/<pkg>-[hash].js`）。',
  'reactivity-modes':
    '- **模式 A（0 B 编译期擦除）**：可证明安全的局部标量基本值 `ref()` 与 `computed()`（无引用逃逸）直接剥壳为普通 `let`、getter 与作用域消歧后的精准 DOM 更新函数，0 B 运行时且不生成 vendor 内核。\n- **模式 B（惰性深层 Proxy 信号内核）**：涉及 Object、Array、`Map`、`Set` 深层状态、引用逃逸、调用外部 `useXxx`、`watch()` 或 `watchEffect()` 时，自动切换为单份零依赖惰性深层 `Proxy` 内核（Tree-shaking 后 `gzip` 约 3.7 KB）并跨页共享 `reactivity-[hash].js` 与 `assets/js/composables/`。',
  'css-cascade':
    '1. **全局样式**：`index.html` 的 `<link rel="stylesheet">`（公共变量与重置；`build.cssCodeSplit: false` 时自动隔离为 `assets/css/global-[hash].css`）。\n2. **UnoCSS 原子样式**：`unocss/vite` 自动扫描源码与展开 HTML 后并入站点 CSS。\n3. **页面过渡样式**：多页站点自动生成 `120 ms` `@view-transition` 并合入站点 CSS。\n4. **外层到内层布局的共享与组件 CSS**：推荐将全站共享 CSS 或组件库公共 Token 放在根 `layout.vue` 副作用导入，以稳定进入 `assets/css/common-[hash].css` 跨页复用。\n5. **当前页共享 CSS、组件 CSS 与页面自身 CSS**：按原层序合并至 `assets/css/pages/<page>.css`（批量路由共享 `pages/<batchSlug>.css`），每页最多 1～2 个 `<link>`。',
  'nested-layouts':
    '- **嵌套布局包裹关系**：`src/pages/layout.vue`（全站顶栏、搜索与页脚） → `src/pages/docs/layout.vue`（文档侧边栏与移动端目录） → `src/pages/docs/[slug].vue`（经 `.paths.ts` 批量展开的文档页）；每层自动注入静态 props：`currentPath`、`pageTitle` 和 `rootPrefix`。',
  'islands-architecture':
    '- **静态外壳 + 轻量交互孤岛**：Header 导航骨架、文章正文、产品方案卡片与 Footer（含原生 `popover` 和 `<details>`）在构建期展开为 `0 B JS`；仅 `ThemeToggle`、`BillingToggle` 等叶子组件产出独立轻量 ESM。',
  'runtime-adapters':
    '- **`nodeRuntime`（默认）**：基于原生 `oxc-parser` 与 `oxc-transform`，面向构建机与 CLI 极致速度。\n- **`browserRuntime`（`./browser`）**：基于 `@vue/compiler-sfc` 的 `babelParse` 与 `sucrase`，可在浏览器主线程或 Worker 直接编译。\n- **自定义 Runtime**：实现 `CompilerRuntime` 的 4 个适配方法，可对接 Edge Runtime、自定义沙箱或单测环境；双端共用零依赖内置轻量排版器，支持传入 Prettier 或 Oxfmt 回调。',
}

export interface SearchIndexItem {
  kind: 'doc' | 'component' | 'use' | 'api' | 'page'
  group: string
  pageTitle: string
  heading: string
  path: string
  content: string
}

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const CHANNEL_LABELS: Record<SearchIndexItem['kind'], string> = {
  doc: '框架',
  component: '组件',
  use: 'Hooks',
  api: '底层 & API',
  page: '工具',
}

export function stripInlineMarkdown(text: string): string {
  const codeTokens: string[] = []
  const withPlaceholders = text.replace(/`([^`]+)`/g, (_match, inner: string) => {
    codeTokens.push(inner)
    return `\0CODE_${codeTokens.length - 1}\0`
  })
  return withPlaceholders
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildSectionSearchText(entry: DocEntry, section: DocSection, isFirst: boolean): string {
  const parts: string[] = isFirst ? [entry.summary, ...section.paragraphs] : [...section.paragraphs]
  if (section.diagram) parts.push(DIAGRAM_MARKDOWN_SUMMARIES[section.diagram])
  if (section.cards) {
    for (const c of section.cards.items) parts.push(`${c.title} ${c.description}`)
  }
  if (section.steps) {
    for (const s of section.steps) parts.push(`${s.title} ${s.badge ?? ''} ${s.description}`)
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
  for (const b of section.codes ?? (section.code ? [section.code] : [])) {
    if (b.title) parts.push(b.title)
  }
  if (section.signature?.title) parts.push(section.signature.title)
  if (section.table) {
    for (const row of section.table.rows) parts.push(row.join(' '))
  }
  return stripInlineMarkdown(parts.join(' '))
}

function buildSearchIndex(
  docs: DocEntry[],
  uses: DocEntry[],
  apis: DocEntry[],
  luluGuides: LuluGuideMeta[],
  luluComponents: ComponentMeta[],
): SearchIndexItem[] {
  const items: SearchIndexItem[] = []
  const pushDocs = (entries: DocEntry[], kind: 'doc' | 'use' | 'api', prefix: string) => {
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
  pushDocs(docs, 'doc', 'docs')
  items.push({
    kind: 'component',
    group: '组件总览',
    pageTitle: 'LuLu 组件库总览',
    heading: '全部 54 个零 VDOM 组件',
    path: 'components/index.html',
    content:
      '@vue-static-template/lulu 零 VDOM 组件库总览，覆盖基础、布局、导航、表单、内容与文档、数据与营销、浮层、反馈 8 大分类。',
  })
  for (const g of luluGuides) {
    items.push({
      kind: 'component',
      group: g.group,
      pageTitle: g.title,
      heading: g.title,
      path: `components/${g.slug}.html`,
      content: `${g.slug} ${g.summary}`,
    })
  }
  for (const m of luluComponents) {
    items.push({
      kind: 'component',
      group: m.category,
      pageTitle: `${m.name} ${m.title}`,
      heading: `${m.name} · ${m.title}`,
      path: `components/${m.slug}.html`,
      content: `${m.name} ${m.slug} ${m.title} ${m.category} ${m.tier} ${m.importPath} ${m.summary}`,
    })
  }
  pushDocs(uses, 'use', 'use')
  pushDocs(
    apis.filter((entry) => entry.slug !== 'use'),
    'api',
    'api',
  )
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

/** Build-time inline Markdown helper (`code` and **bold**) for static docs rendering (0 B JS). */
export function renderInlineMarkdown(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  const codeTokens: string[] = []
  const withPlaceholders = escaped.replace(/`([^`]+)`/g, (_match, inner: string) => {
    codeTokens.push(`<code class="doc-inline-code">${inner}</code>`)
    return `\0CODE_${codeTokens.length - 1}\0`
  })
  return withPlaceholders
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-foreground">$1</strong>')
    .replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
}

function renderCodeBlock(block: DocCodeBlock): string {
  return `${block.title ? `<!-- ${block.title} -->\n` : ''}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function renderSectionMarkdown(section: DocSection, isApi: boolean): string {
  const blocks: string[] = [`## ${section.heading}${section.badge ? `（${section.badge}）` : ''}`]
  if (section.signature) blocks.push(`**类型签名**\n\n${renderCodeBlock(section.signature)}`)
  blocks.push(...section.paragraphs)
  if (section.diagram) blocks.push(DIAGRAM_MARKDOWN_SUMMARIES[section.diagram])
  if (section.cards?.items.length) {
    blocks.push(
      section.cards.items
        .map(
          (i) =>
            `- **${i.title}**${i.badge ? `（${i.badge}）` : ''}：${i.description}${i.href ? `（[${i.hrefLabel ?? '查看详情'}](${i.href})）` : ''}`,
        )
        .join('\n'),
    )
  }
  if (section.steps?.length) {
    blocks.push(
      section.steps
        .map(
          (s, idx) =>
            `${idx + 1}. **${s.title}**${s.badge ? `（${s.badge}）` : ''}：${s.description}`,
        )
        .join('\n'),
    )
  }
  if (section.compare) {
    const left = section.compare.left.items.map((i) => `- ${i}`).join('\n')
    const right = section.compare.right.items.map((i) => `- ${i}`).join('\n')
    blocks.push(
      `### ${section.compare.left.title}\n\n${left}\n\n### ${section.compare.right.title}\n\n${right}`,
    )
  }
  if (section.bullets?.length) blocks.push(section.bullets.map((i) => `- ${i}`).join('\n'))

  const codeBlocks = section.codes ?? (section.code ? [section.code] : [])
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
  const tableMd = section.table
    ? [
        `| ${section.table.headers.map(esc).join(' | ')} |`,
        `| ${section.table.headers.map(() => '---').join(' | ')} |`,
        ...section.table.rows.map((r) => `| ${r.map(esc).join(' | ')} |`),
      ].join('\n')
    : null

  if (isApi) {
    if (tableMd) blocks.push(tableMd)
    for (const block of codeBlocks) blocks.push(renderCodeBlock(block))
  } else {
    for (const block of codeBlocks) blocks.push(renderCodeBlock(block))
    if (section.demo) {
      const absPath = path.resolve(import.meta.dirname, '..', section.demo.sourcePath)
      const src = fs.readFileSync(absPath, 'utf-8').trim()
      blocks.push(
        `**${section.demo.title}**：${section.demo.description}\n\n<!-- src/${section.demo.sourcePath} -->\n\`\`\`vue\n${src}\n\`\`\``,
      )
    }
    if (tableMd) blocks.push(tableMd)
  }
  if (section.tip) blocks.push(`> **${section.tip.title}**：${section.tip.body}`)
  return blocks.join('\n\n')
}

function renderEntryMarkdown(entry: DocEntry, isApi: boolean): string {
  const parts = [`# ${entry.title}`, `> ${entry.summary}`]
  for (const section of entry.sections) parts.push(renderSectionMarkdown(section, isApi))
  return `${parts.join('\n\n')}\n`
}

function renderLuluComponentMarkdown(meta: ComponentMeta): string {
  const raw = fs.readFileSync(path.join(LULU_COMPONENTS_ROOT, meta.dir, 'index.md'), 'utf8')
  const { body } = parseComponentFrontmatter(meta.dir, raw)
  const parts = [
    `# ${meta.name} ${meta.title}`,
    `> ${meta.summary}`,
    `- 分类：${meta.category} · 编译分级：${meta.tier}`,
    `\`\`\`ts\nimport ${meta.name} from '${meta.importPath}'\n\`\`\``,
  ]
  for (const chunk of parseMarkdownWithDemoDirectives(body)) {
    if (chunk.kind === 'markdown') {
      if (chunk.markdown.trim()) parts.push(chunk.markdown.trim())
    } else {
      parts.push(`### 演示：${chunk.title}\n\n${chunk.description}`)
    }
  }
  return `${parts.join('\n\n')}\n`
}

function renderLuluGuideMarkdown(guide: LuluGuideMeta): string {
  const raw = fs.readFileSync(path.join(LULU_GUIDES_ROOT, guide.file), 'utf8')
  const { body } = parseGuideFrontmatter(guide.file, raw)
  return `# ${guide.title}\n\n> ${guide.summary}\n\n${body.trim()}\n`
}

function normalizeRootLlmsLinks(md: string): string {
  return md.replace(/\]\(\.\.\/(llms(?:-full)?\.txt)\)/g, ']($1)')
}

export function createSiteLlmsFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const luluGuides = loadAllLuluGuideMetas()
  const luluComponents = loadAllComponentMetas()
  const docFiles: StaticFilesMap = {}
  const docLinks: string[] = []
  const componentLinks: string[] = []
  const useLinks: string[] = []
  const apiLinks: string[] = []
  const fullParts: string[] = [
    '# Vue Static Template 完整文档\n\n> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，配套官方零 VDOM 组件库 `@vue-static-template/lulu`（54 个组件）、按需组合式函数包 `@vue-static-template/use`、Markdown 扩展 `@vue-static-template/markdown`，以及 `@vue-static-template/node` 和 `@vue-static-template/core`。',
  ]

  for (const doc of docArticles) {
    const relPath = `docs/${doc.slug}.md`
    const md = renderEntryMarkdown(doc, false)
    docFiles[relPath] = md
    docLinks.push(`- [${doc.title}](${baseUrl}${relPath}): ${doc.summary}`)
    fullParts.push(normalizeRootLlmsLinks(md.trim()))
  }
  for (const guide of luluGuides) {
    const relPath = `components/${guide.slug}.md`
    const md = renderLuluGuideMarkdown(guide)
    docFiles[relPath] = md
    componentLinks.push(`- [${guide.title}](${baseUrl}${relPath}): ${guide.summary}`)
    fullParts.push(md.trim())
  }
  for (const meta of luluComponents) {
    const relPath = `components/${meta.slug}.md`
    const md = renderLuluComponentMarkdown(meta)
    docFiles[relPath] = md
    componentLinks.push(
      `- [${meta.name} ${meta.title}](${baseUrl}${relPath})（${meta.category} · ${meta.tier}）: ${meta.summary}`,
    )
    fullParts.push(md.trim())
  }
  for (const entry of hooksEntries) {
    const relPath = `use/${entry.slug}.md`
    const md = renderEntryMarkdown(entry, true)
    docFiles[relPath] = md
    useLinks.push(`- [${entry.title}](${baseUrl}${relPath}): ${entry.summary}`)
    fullParts.push(md.trim())
  }
  for (const api of apiEntries) {
    const relPath = `api/${api.slug}.md`
    const md = renderEntryMarkdown(api, true)
    docFiles[relPath] = md
    if (api.slug !== 'use') {
      apiLinks.push(`- [${api.title}](${baseUrl}${relPath}): ${api.summary}`)
      fullParts.push(md.trim())
    }
  }

  const llmsIndex = [
    '# Vue Static Template',
    '',
    '> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，配套官方零 VDOM 组件库 `@vue-static-template/lulu`、组合式函数包 `@vue-static-template/use`、Markdown 扩展 `@vue-static-template/markdown`，以及 `@vue-static-template/node` 和 `@vue-static-template/core`（含 `./browser`）。纯静态页 0 B JS，交互区域按需编译为细粒度原生 JS。',
    '',
    '## 完整上下文',
    '',
    `- [完整文档合并版（llms-full.txt）](${baseUrl}llms-full.txt): 包含全部框架指南、LuLu 组件库、Hooks 组合式函数与底层 API 参考的单一纯文本 Markdown。`,
    '',
    '## 框架文档',
    '',
    ...docLinks,
    '',
    '## LuLu 组件库（@vue-static-template/lulu）',
    '',
    ...componentLinks,
    '',
    '## Hooks 组合式函数（@vue-static-template/use）',
    '',
    ...useLinks,
    '',
    '## 底层 & API 参考',
    '',
    ...apiLinks,
    '',
  ].join('\n')

  const commandIndex = buildSearchIndex(
    docArticles,
    hooksEntries,
    apiEntries,
    luluGuides,
    luluComponents,
  ).map((item) => ({
    id: item.path,
    title: item.heading || item.pageTitle,
    subtitle: `${item.group} · ${item.pageTitle}`,
    group: CHANNEL_LABELS[item.kind],
    keywords: `${item.pageTitle} ${item.heading} ${item.group} ${item.content}`.slice(0, 320),
  }))

  return {
    'llms.txt': llmsIndex,
    'llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'assets/command-index.json': JSON.stringify(commandIndex),
    ...docFiles,
  }
}
