import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'
import {
  enApiBadgeLabels,
  enApiGroupLabels,
  enApiItemTitles,
  enApiPageMeta,
  enApiUi,
} from '../i18n/api-en.js'
import { enDocArticles, TRANSLATED_DOC_SLUGS } from '../i18n/docs-en.js'
import { enPlaygroundUi } from '../i18n/playground-en.js'
import { stripInlineMarkdown } from '../utils/markdown-inline.js'
import { apiPages } from './api/index.js'
import { buildApiSearchText, renderApiPageMarkdown } from './api/render-markdown.js'
import type { ApiPageDoc } from './api/types.js'
import { docArticles } from './docs/index.js'
import type { DocCodeBlock, DocEntry, DocSection } from './doc-types.js'

export interface FrameworkSearchItem {
  id: string
  title: string
  subtitle: string
  group: string
  keywords: string
}

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const SKIP_LINK_RE = /^(?:https?:|mailto:|tel:|data:|javascript:|#|\/)/i
const FENCE_RE = /^(\s*)(`{3,}|~{3,})/
const INLINE_TOKEN_RE =
  /(`+)([^\r\n]*?)\1|(\[(?:`[^`\r\n]*`|[^\]`\r\n])+\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g
const CJK_OR_FULLWIDTH_RE = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]+/g

function extractEnglishSearchTerms(text: string): string {
  const cleaned = stripInlineMarkdown(text)
    .replace(CJK_OR_FULLWIDTH_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const raw of cleaned.split(' ')) {
    const token = raw.replace(/^[,.;:!?()[\]{}"']+|[.,;:!?()[\]{}"']+$/g, '')
    if (!token || token.length < 2 || !/[a-zA-Z0-9]/.test(token)) continue
    const key = token.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tokens.push(token)
  }
  return tokens.join(' ')
}

export function rewriteRelativeMarkdownLinks(
  md: string,
  docRelDir: string,
  siteOrigin = DEFAULT_SITE_ORIGIN,
): string {
  const origin = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const normalizedDir = docRelDir.replace(/^\/+/, '').replace(/\/?$/, '/')
  const baseDirUrl = new URL(normalizedDir === '/' ? '' : normalizedDir, origin)

  let activeFenceChar = ''
  let activeFenceLen = 0
  const lines = md.split('\n')

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const fenceMatch = FENCE_RE.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[2]!
      const ch = marker[0]!
      if (!activeFenceChar) {
        activeFenceChar = ch
        activeFenceLen = marker.length
      } else if (ch === activeFenceChar && marker.length >= activeFenceLen) {
        activeFenceChar = ''
        activeFenceLen = 0
      }
      continue
    }
    if (activeFenceChar) continue

    lines[i] = line.replace(
      INLINE_TOKEN_RE,
      (
        match,
        codeTicks: string | undefined,
        _codeBody: string | undefined,
        prefix: string | undefined,
        target: string | undefined,
        suffix: string | undefined,
      ) => {
        if (codeTicks || !prefix || !target || !suffix) return match
        if (SKIP_LINK_RE.test(target)) return match
        try {
          return `${prefix}${new URL(target, baseDirUrl).href}${suffix}`
        } catch {
          return match
        }
      },
    )
  }

  return lines.join('\n')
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

function buildEnDocKeywords(entry: DocEntry): string {
  const sectionParts = entry.sections.map((section, idx) => {
    const slugTerms = section.id.replace(/-/g, ' ')
    return `${slugTerms} ${section.heading} ${buildSectionSearchText(entry, section, idx === 0)}`
  })
  const extra = extractEnglishSearchTerms(sectionParts.join(' '))
  return `${entry.title} ${entry.navTitle} ${entry.group} ${entry.summary} ${extra}`.slice(0, 320)
}

function buildFrameworkSearchIndex(locale: 'zh' | 'en', apis: ApiPageDoc[]): FrameworkSearchItem[] {
  const isEn = locale === 'en'
  const prefix = isEn ? 'en/framework/' : 'framework/'
  const guideGroup = isEn ? 'Guide' : '指南'
  const apiGroup = 'API'
  const toolGroup = isEn ? 'Playground' : '游乐场'
  const items: FrameworkSearchItem[] = []

  const articles = isEn ? enDocArticles : docArticles
  for (const entry of articles) {
    if (isEn && !TRANSLATED_DOC_SLUGS.has(entry.slug)) {
      items.push({
        id: `${prefix}docs/${entry.slug}.html`,
        title: entry.title,
        subtitle: `${entry.group} · ${entry.navTitle}`,
        group: guideGroup,
        keywords: buildEnDocKeywords(entry),
      })
      continue
    }
    entry.sections.forEach((section, index) => {
      const text = buildSectionSearchText(entry, section, index === 0)
      items.push({
        id: `${prefix}docs/${entry.slug}.html#${section.id}`,
        title: section.heading || entry.title,
        subtitle: `${entry.group} · ${entry.title}`,
        group: guideGroup,
        keywords: `${entry.title} ${section.heading} ${entry.group} ${text}`.slice(0, 320),
      })
    })
  }

  items.push({
    id: `${prefix}api/index.html`,
    title: isEn ? 'Complete public API index' : '全部公开 API 字典索引',
    subtitle: `${isEn ? enApiUi.sidebarOverviewGroup : '总览'} · ${isEn ? enApiUi.indexTitle : 'API 索引'}`,
    group: apiGroup,
    keywords: (isEn
      ? enApiUi.indexMetaDescription
      : 'Vue Static Template 全部公开 API 字典索引'
    ).slice(0, 320),
  })

  for (const apiPage of apis) {
    const enMeta = isEn ? enApiPageMeta[apiPage.slug] : undefined
    const pageGroup =
      enMeta?.group ?? (isEn ? (enApiGroupLabels[apiPage.group] ?? apiPage.group) : apiPage.group)
    const pageTitle = enMeta?.title ?? apiPage.title
    apiPage.items.forEach((item, index) => {
      const itemTitle = isEn ? (enApiItemTitles[item.id] ?? item.name) : item.name
      const rawText = buildApiSearchText(apiPage, index)
      const keywords = isEn
        ? [
            pageTitle,
            itemTitle,
            pageGroup,
            item.badge ? (enApiBadgeLabels[item.badge] ?? '') : '',
            enMeta?.summary ?? '',
            item.id.replace(/-/g, ' '),
            extractEnglishSearchTerms(rawText),
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 320)
        : `${pageTitle} ${item.name} ${pageGroup} ${stripInlineMarkdown(rawText)}`.slice(0, 320)
      items.push({
        id: `${prefix}api/${apiPage.slug}.html#${item.id}`,
        title: itemTitle,
        subtitle: `${pageGroup} · ${pageTitle}`,
        group: apiGroup,
        keywords,
      })
    })
  }

  items.push({
    id: `${prefix}playground/index.html`,
    title: isEn ? 'Browser SFC compiler & preview' : '浏览器内实时编译和预览',
    subtitle: `${isEn ? 'Playground' : '在线工具'} · ${isEn ? enPlaygroundUi.title : '在线游乐场'}`,
    group: toolGroup,
    keywords: (isEn
      ? enPlaygroundUi.metaDescription
      : '基于 @vue-static-template/core/browser 的在线游乐场 Playground'
    ).slice(0, 320),
  })

  return items
}

function renderCodeBlock(block: DocCodeBlock): string {
  return `${block.title ? `<!-- ${block.title} -->\n` : ''}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function renderSectionMarkdown(section: DocSection): string {
  const blocks: string[] = [`## ${section.heading}${section.badge ? `（${section.badge}）` : ''}`]
  if (section.signature) blocks.push(`**类型签名**\n\n${renderCodeBlock(section.signature)}`)
  blocks.push(...section.paragraphs)
  if (section.bullets?.length) blocks.push(section.bullets.map((i) => `- ${i}`).join('\n'))
  const codeBlocks = section.codes ?? (section.code ? [section.code] : [])
  for (const block of codeBlocks) blocks.push(renderCodeBlock(block))
  if (section.demo) {
    const absPath = path.resolve(import.meta.dirname, '..', section.demo.sourcePath)
    if (fs.existsSync(absPath)) {
      const src = fs.readFileSync(absPath, 'utf-8').trim()
      blocks.push(
        `**${section.demo.title}**：${section.demo.description}\n\n<!-- src/${section.demo.sourcePath} -->\n\`\`\`vue\n${src}\n\`\`\``,
      )
    }
  }
  if (section.table) {
    const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
    blocks.push(
      [
        `| ${section.table.headers.map(esc).join(' | ')} |`,
        `| ${section.table.headers.map(() => '---').join(' | ')} |`,
        ...section.table.rows.map((r) => `| ${r.map(esc).join(' | ')} |`),
      ].join('\n'),
    )
  }
  if (section.tip) blocks.push(`> **${section.tip.title}**：${section.tip.body}`)
  return blocks.join('\n\n')
}

function renderEntryMarkdown(entry: DocEntry): string {
  const parts = [`# ${entry.title}`, `> ${entry.summary}`]
  for (const section of entry.sections) parts.push(renderSectionMarkdown(section))
  return `${parts.join('\n\n')}\n`
}

export function createFrameworkFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const mdFiles: StaticFilesMap = {}
  const docLinks: string[] = []
  const apiLinks: string[] = []
  const fullParts: string[] = [
    '# Vue Static Template · 核心框架完整文档\n\n> 编译期 Vue 3 静态出包（SSG）编译器，主入口为 Vite 8 插件 `vite-plugin-vue-static`，配套 `@vue-static-template/node`、`@vue-static-template/core`（含 `./browser`）与 `@vue-static-template/markdown`（生态还包含 `@vue-static-template/use`、`@vue-static-template/lulu` 与脚手架 `create-vue-static`，详见根 `llms.txt`）。纯静态页 0 B JS，局部标量状态 0 B 运行时擦除，复杂交互按需引入约 3.7 KB gzip 惰性 Proxy 内核。',
  ]

  for (const doc of docArticles) {
    const relPath = `framework/docs/${doc.slug}.md`
    const md = renderEntryMarkdown(doc)
    mdFiles[relPath] = md
    docLinks.push(`- [${doc.title}](${baseUrl}${relPath}): ${doc.summary}`)
    fullParts.push(rewriteRelativeMarkdownLinks(md.trim(), 'framework/docs/', baseUrl))
  }

  for (const api of apiPages) {
    const relPath = `framework/api/${api.slug}.md`
    const md = renderApiPageMarkdown(api, baseUrl)
    mdFiles[relPath] = md
    apiLinks.push(`- [${api.title}](${baseUrl}${relPath}): ${api.summary}`)
    fullParts.push(rewriteRelativeMarkdownLinks(md.trim(), 'framework/api/', baseUrl))
  }

  const llmsIndex = [
    '# Vue Static Template · Framework',
    '',
    '> 面向静态出包（SSG）的 Vue 3 单文件组件编译器。以 Vite 8 插件 `vite-plugin-vue-static` 为主入口，提供 `@vue-static-template/node`、`@vue-static-template/core`（含 `./browser`）与 `@vue-static-template/markdown`。生态还包含 `@vue-static-template/use`、`@vue-static-template/lulu` 与零依赖脚手架 `create-vue-static`（详见根 `llms.txt`）。',
    '',
    '## 完整上下文与总门户',
    '',
    `- [核心框架完整文档（framework/llms-full.txt）](${baseUrl}framework/llms-full.txt): 包含全部框架指南、Recipes 与 API 字典参考的单一纯文本 Markdown。`,
    `- [生态总入口（llms.txt）](${baseUrl}llms.txt): 汇总 Framework、LuLu UI 与 Hooks 三个独立文档子站。`,
    '',
    '## 框架指南与 Recipes',
    '',
    ...docLinks,
    '',
    '## API 字典参考',
    '',
    ...apiLinks,
    '',
  ].join('\n')

  return {
    'framework/llms.txt': llmsIndex,
    'framework/llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'framework/assets/search-index-zh.json': JSON.stringify(
      buildFrameworkSearchIndex('zh', apiPages),
    ),
    'framework/assets/search-index-en.json': JSON.stringify(
      buildFrameworkSearchIndex('en', apiPages),
    ),
    ...mdFiles,
  }
}
