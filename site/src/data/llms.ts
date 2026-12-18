import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'

interface DocCodeBlock {
  lang: string
  title?: string
  content: string
}

interface DocDemoRef {
  id: string
  title: string
  description: string
  sourcePath: string
}

interface DocSection {
  id: string
  heading: string
  badge?: string
  signature?: DocCodeBlock
  paragraphs: string[]
  bullets?: string[]
  tip?: { title: string; body: string }
  code?: DocCodeBlock
  codes?: DocCodeBlock[]
  table?: { headers: string[]; rows: string[][] }
  demo?: DocDemoRef
}

interface DocEntry {
  slug: string
  group: string
  title: string
  summary: string
  sections: DocSection[]
}

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'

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
    blocks.push(`### 类型签名\n\n${renderCodeBlock(section.signature)}`)
  }

  for (const paragraph of section.paragraphs) {
    blocks.push(paragraph)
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

function loadJsonEntries(fileName: string): DocEntry[] {
  const filePath = path.resolve(import.meta.dirname, fileName)
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as DocEntry[]
}

export function createSiteLlmsFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const docs = loadJsonEntries('docs-articles.json')
  const apis = loadJsonEntries('api-reference.json')

  const docFiles: StaticFilesMap = {}
  const docLinks: string[] = []
  const apiLinks: string[] = []
  const fullParts: string[] = [
    '# Vue Static Template 完整文档\n\n> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，同时提供 Node.js 编程式编译包 `@vue-static-template/node` 和双端编译内核 `@vue-static-template/core`。站点构建默认输出轻量排版可读的 HTML 和轻响应式 JS，CSS 默认经 Vite 8 原生 Lightning CSS 压缩。',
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
    '> 面向静态出包（SSG）的 Vue 3 单文件组件编译器，以 Vite 8 插件 `vite-plugin-vue-static` 为站点构建主入口，同时提供 `@vue-static-template/node` 和 `@vue-static-template/core`（含 `./browser`）。默认输出轻量排版可读的原生 HTML 和轻响应式 JS，CSS 默认经 Vite 8 原生 Lightning CSS 压缩，无 VDOM 和水合注释。',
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

  return {
    'llms.txt': llmsIndex,
    'llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    ...docFiles,
  }
}
