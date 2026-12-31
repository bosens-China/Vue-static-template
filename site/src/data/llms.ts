import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'
import { enDocArticles } from '../i18n/docs-en.js'
import {
  enApiGroupLabels,
  enApiPageMeta,
  enApiUi,
  enHooksEntries,
  enLuluCategoryLabels,
  enLuluComponentMeta,
  enLuluGuides,
  enPlaygroundUi,
} from '../i18n/en/index.js'
import { apiPages } from './api/index.js'
import { buildApiSearchText, renderApiPageMarkdown } from './api/render-markdown.js'
import type { ApiPageDoc } from './api/types.js'
import { docArticles } from './docs/index.js'
import type { DocCodeBlock, DocEntry, DocSection } from './doc-types.js'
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
import { renderInlineMarkdown, stripInlineMarkdown } from './markdown-inline.js'

export { renderInlineMarkdown, stripInlineMarkdown }

export interface SearchIndexItem {
  kind: 'doc' | 'component' | 'use' | 'api' | 'page'
  group: string
  pageTitle: string
  heading: string
  path: string
  content: string
}

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const CHANNEL_LABELS_ZH: Record<SearchIndexItem['kind'], string> = {
  doc: '指南',
  component: '组件',
  use: 'Hooks',
  api: 'API',
  page: '工具',
}
const CHANNEL_LABELS_EN: Record<SearchIndexItem['kind'], string> = {
  doc: 'Guide',
  component: 'Components',
  use: 'Hooks',
  api: 'API',
  page: 'Tools',
}

function buildSectionSearchText(entry: DocEntry, section: DocSection, isFirst: boolean): string {
  const parts: string[] = isFirst ? [entry.summary, ...section.paragraphs] : [...section.paragraphs]
  if (section.bullets) parts.push(...section.bullets)
  if (section.tip) parts.push(`${section.tip.title} ${section.tip.body}`)
  for (const b of section.codes ?? (section.code ? [section.code] : [])) {
    if (b.title) parts.push(b.title)
  }
  if (section.signature?.title) parts.push(section.signature.title)
  if (section.table) parts.push(...section.table.rows.map((row) => row.join(' ')))
  return stripInlineMarkdown(parts.join(' '))
}

function buildCommandIndex(
  locale: 'zh' | 'en',
  apis: ApiPageDoc[],
  luluGuides: LuluGuideMeta[],
  luluComponents: ComponentMeta[],
) {
  const isEn = locale === 'en'
  const prefix = isEn ? 'en/' : ''
  const labels = isEn ? CHANNEL_LABELS_EN : CHANNEL_LABELS_ZH
  const items: SearchIndexItem[] = []
  const pushDocs = (entries: DocEntry[], kind: 'doc' | 'use', dir: string) => {
    for (const entry of entries) {
      entry.sections.forEach((section, index) => {
        items.push({
          kind,
          group: entry.group,
          pageTitle: entry.title,
          heading: section.heading,
          path: `${prefix}${dir}/${entry.slug}.html#${section.id}`,
          content: buildSectionSearchText(entry, section, index === 0),
        })
      })
    }
  }
  pushDocs(isEn ? enDocArticles : docArticles, 'doc', 'docs')
  items.push({
    kind: 'component',
    group: isEn ? 'Overview' : '组件总览',
    pageTitle: isEn ? 'LuLu UI Overview' : 'LuLu 组件库总览',
    heading: isEn ? 'All 54 zero-VDOM components' : '全部 54 个零 VDOM 组件',
    path: `${prefix}lulu/index.html`,
    content: isEn
      ? '@vue-static-template/lulu zero-VDOM Vue 3 SFC library across 8 categories.'
      : '@vue-static-template/lulu 零 VDOM 组件库总览，覆盖 8 大分类。',
  })
  for (const g of luluGuides) {
    const en = isEn ? enLuluGuides[g.slug] : undefined
    items.push({
      kind: 'component',
      group: en?.group ?? g.group,
      pageTitle: en?.title ?? g.title,
      heading: en?.title ?? g.title,
      path: `${prefix}lulu/${g.slug}.html`,
      content: `${g.slug} ${en?.summary ?? g.summary}`,
    })
  }
  for (const m of luluComponents) {
    const en = isEn ? enLuluComponentMeta[m.slug] : undefined
    const title = en?.title ?? m.title
    const category = isEn ? (enLuluCategoryLabels[m.category] ?? m.category) : m.category
    items.push({
      kind: 'component',
      group: category,
      pageTitle: `${m.name} ${title}`,
      heading: `${m.name} · ${title}`,
      path: `${prefix}lulu/${m.slug}.html`,
      content: `${m.name} ${m.slug} ${title} ${category} ${en?.tierLabel ?? m.tier} ${m.importPath} ${en?.summary ?? m.summary}`,
    })
  }
  pushDocs(isEn ? enHooksEntries : hooksEntries, 'use', 'hooks')
  items.push({
    kind: 'api',
    group: isEn ? enApiUi.sidebarOverviewGroup : '总览',
    pageTitle: isEn ? enApiUi.indexTitle : 'API 索引',
    heading: isEn ? 'Complete public API index' : '全部公开 API 字典索引',
    path: `${prefix}api/index.html`,
    content: isEn ? enApiUi.indexMetaDescription : 'Vue Static Template 全部公开 API 字典索引。',
  })
  for (const apiPage of apis) {
    const enMeta = isEn ? enApiPageMeta[apiPage.slug] : undefined
    const group =
      enMeta?.group ?? (isEn ? (enApiGroupLabels[apiPage.group] ?? apiPage.group) : apiPage.group)
    apiPage.items.forEach((item, index) => {
      items.push({
        kind: 'api',
        group,
        pageTitle: enMeta?.title ?? apiPage.title,
        heading: item.name,
        path: `${prefix}api/${apiPage.slug}.html#${item.id}`,
        content: stripInlineMarkdown(buildApiSearchText(apiPage, index)),
      })
    })
  }
  items.push({
    kind: 'page',
    group: isEn ? 'Tools' : '在线工具',
    pageTitle: isEn ? enPlaygroundUi.title : '在线游乐场',
    heading: isEn ? 'Browser SFC compiler & preview' : '浏览器内实时编译和预览',
    path: `${prefix}playground/index.html`,
    content: isEn
      ? enPlaygroundUi.metaDescription
      : '基于 @vue-static-template/core/browser 的在线游乐场 Playground。',
  })
  return items.map((item) => ({
    id: item.path,
    title: item.heading || item.pageTitle,
    subtitle: `${item.group} · ${item.pageTitle}`,
    group: labels[item.kind],
    keywords: `${item.pageTitle} ${item.heading} ${item.group} ${item.content}`.slice(0, 320),
  }))
}

function renderCodeBlock(block: DocCodeBlock): string {
  return `${block.title ? `<!-- ${block.title} -->\n` : ''}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function renderSectionMarkdown(section: DocSection, isApi: boolean): string {
  const blocks: string[] = [`## ${section.heading}${section.badge ? `（${section.badge}）` : ''}`]
  if (section.signature) blocks.push(`**类型签名**\n\n${renderCodeBlock(section.signature)}`)
  blocks.push(...section.paragraphs)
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
  const luluLinks: string[] = []
  const hooksLinks: string[] = []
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
    const relPath = `lulu/${guide.slug}.md`
    const md = renderLuluGuideMarkdown(guide)
    docFiles[relPath] = md
    luluLinks.push(`- [${guide.title}](${baseUrl}${relPath}): ${guide.summary}`)
    fullParts.push(md.trim())
  }
  for (const meta of luluComponents) {
    const relPath = `lulu/${meta.slug}.md`
    const md = renderLuluComponentMarkdown(meta)
    docFiles[relPath] = md
    luluLinks.push(
      `- [${meta.name} ${meta.title}](${baseUrl}${relPath})（${meta.category} · ${meta.tier}）: ${meta.summary}`,
    )
    fullParts.push(md.trim())
  }
  for (const entry of hooksEntries) {
    const relPath = `hooks/${entry.slug}.md`
    const md = renderEntryMarkdown(entry, true)
    docFiles[relPath] = md
    hooksLinks.push(`- [${entry.title}](${baseUrl}${relPath}): ${entry.summary}`)
    fullParts.push(md.trim())
  }
  for (const api of apiPages) {
    const relPath = `api/${api.slug}.md`
    const md = renderApiPageMarkdown(api, baseUrl)
    docFiles[relPath] = md
    apiLinks.push(`- [${api.title}](${baseUrl}${relPath}): ${api.summary}`)
    fullParts.push(md.trim())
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
    ...luluLinks,
    '',
    '## Hooks 组合式函数（@vue-static-template/use）',
    '',
    ...hooksLinks,
    '',
    '## 底层 & API 参考',
    '',
    ...apiLinks,
    '',
  ].join('\n')

  return {
    'llms.txt': llmsIndex,
    'llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'assets/command-index-zh.json': JSON.stringify(
      buildCommandIndex('zh', apiPages, luluGuides, luluComponents),
    ),
    'assets/command-index-en.json': JSON.stringify(
      buildCommandIndex('en', apiPages, luluGuides, luluComponents),
    ),
    ...docFiles,
  }
}
