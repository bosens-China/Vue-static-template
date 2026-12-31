import type { StaticFilesMap } from 'vite-plugin-vue-static'
import { CATEGORY_LABELS, getAllEntries } from './catalog.js'
import { stripInlineMarkdown } from './markdown-inline.js'
import type { CodeBlock, HooksPageEntry, Locale, SearchIndexItem } from './types.js'

const DEFAULT_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const URI_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const INLINE_CODE_OR_LINK_RE =
  /(`+)(?:(?!\1).)+?\1|(!?\[(?:(`+)(?:(?!\3).)+?\3|[^\]])*\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g

function rewriteRelativeMarkdownLinks(markdown: string, pageUrl: string): string {
  const lines = markdown.split('\n')
  let fence: { char: string; len: number } | null = null
  return lines
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
      if (fenceMatch) {
        const marker = fenceMatch[1]!
        if (!fence) {
          fence = { char: marker[0]!, len: marker.length }
        } else if (marker[0] === fence.char && marker.length >= fence.len) {
          fence = null
        }
        return line
      }
      if (fence) return line
      return line.replace(
        INLINE_CODE_OR_LINK_RE,
        (
          full,
          codeTick: string | undefined,
          prefix: string,
          _labelTick: string | undefined,
          href: string,
          suffix: string,
        ) => {
          if (codeTick) return full
          if (!href || href.startsWith('#') || href.startsWith('/') || URI_SCHEME_RE.test(href)) {
            return full
          }
          try {
            return `${prefix}${new URL(href, pageUrl).href}${suffix}`
          } catch {
            return full
          }
        },
      )
    })
    .join('\n')
}

function renderCodeBlock(block: CodeBlock): string {
  return `${block.title ? `<!-- ${block.title} -->\n` : ''}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function renderPageMarkdown(entry: HooksPageEntry, locale: Locale): string {
  const isEn = locale === 'en'
  const parts: string[] = [`# ${entry.title}`, `> ${entry.summary}`]
  if (entry.meta) {
    parts.push(
      `- ${isEn ? 'Category' : '分类'}: ${entry.meta.category}\n- ${isEn ? 'Package' : '包名'}: \`${entry.meta.pkg}\`\n- ${isEn ? 'Cleanup' : '清理'}: ${entry.meta.cleanup}\n- SSR: ${entry.meta.ssr}`,
    )
  }

  for (const section of entry.sections) {
    const blocks: string[] = [`## ${section.heading}${section.badge ? ` (${section.badge})` : ''}`]
    if (section.signature) {
      blocks.push(`**${isEn ? 'Signature' : '函数签名'}**\n\n${renderCodeBlock(section.signature)}`)
    }
    if (section.fullTypes) {
      blocks.push(
        `**${isEn ? 'Full TypeScript definitions' : '完整类型定义'}**\n\n${renderCodeBlock(section.fullTypes)}`,
      )
    }
    blocks.push(...section.paragraphs)
    if (section.bullets?.length) blocks.push(section.bullets.map((b) => `- ${b}`).join('\n'))
    if (section.table) {
      const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
      blocks.push(
        [
          `| ${section.table.headers.map(esc).join(' | ')} |`,
          `| ${section.table.headers.map(() => '---').join(' | ')} |`,
          ...section.table.rows.map((row) => `| ${row.map(esc).join(' | ')} |`),
        ].join('\n'),
      )
    }
    const codes = section.codes ?? (section.code ? [section.code] : [])
    for (const block of codes) blocks.push(renderCodeBlock(block))
    if (section.tip) blocks.push(`> **${section.tip.title}**: ${section.tip.body}`)
    parts.push(blocks.join('\n\n'))
  }

  return `${parts.join('\n\n')}\n`
}

function buildSearchIndex(locale: Locale): SearchIndexItem[] {
  const isEn = locale === 'en'
  const prefix = isEn ? 'en/hooks/' : 'hooks/'
  const labels = CATEGORY_LABELS[locale]
  const entries = getAllEntries(locale)
  const items: SearchIndexItem[] = []

  for (const entry of entries) {
    const keywords = [
      entry.title,
      entry.navLabel,
      entry.summary,
      entry.shortDesc,
      ...entry.sections.flatMap((sec) => [sec.heading, ...sec.paragraphs]),
    ]
    items.push({
      id: `${prefix}${entry.slug}.html`,
      title: entry.title,
      subtitle: `${labels[entry.category]} · ${entry.shortDesc}`,
      group: labels[entry.category],
      keywords: stripInlineMarkdown(keywords.join(' ')).slice(0, 320),
    })
  }

  return items
}

export function createHooksFiles(siteOrigin = DEFAULT_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const files: StaticFilesMap = {}
  const zhEntries = getAllEntries('zh')
  const enEntries = getAllEntries('en')
  const zhLinks: string[] = []
  const enLinks: string[] = []
  const fullParts: string[] = [
    '# @vue-static-template/use\n\n> Vue Static Template 官方按需组合式函数包完整文档。零 vue 运行时依赖，基于 @vue-static-template/core/reactivity 构建，支持完整 Tree-shaking、SSR/SSG 安全降级与跨页状态持久化。',
  ]

  for (const entry of zhEntries) {
    const relPath = `hooks/${entry.slug}.md`
    const md = renderPageMarkdown(entry, 'zh')
    files[relPath] = md
    zhLinks.push(`- [${entry.title}](${baseUrl}${relPath}): ${entry.shortDesc}`)
    fullParts.push(rewriteRelativeMarkdownLinks(md.trim(), `${baseUrl}hooks/${entry.slug}.html`))
  }

  for (const entry of enEntries) {
    const relPath = `en/hooks/${entry.slug}.md`
    const md = renderPageMarkdown(entry, 'en')
    files[relPath] = md
    enLinks.push(`- [${entry.title}](${baseUrl}${relPath}): ${entry.shortDesc}`)
  }

  const llmsIndex = [
    '# Vue Static Template · Hooks (@vue-static-template/use)',
    '',
    '> 面向 Vue Static Template 的按需浏览器与响应式组合式函数包，覆盖 Web Storage 持久化、防抖/节流、带 AbortSignal 的异步操作、跨页 defineStore 与 6 个 DOM / Observer Hooks。',
    '',
    '## Full Context',
    '',
    `- [llms-full.txt](${baseUrl}hooks/llms-full.txt): Complete Hooks documentation merged into one Markdown file.`,
    `- [Root llms.txt](${baseUrl}llms.txt): Multi-site documentation hub.`,
    '',
    '## 中文文档（ZH）',
    '',
    ...zhLinks,
    '',
    '## English Docs (EN)',
    '',
    ...enLinks,
    '',
  ].join('\n')

  files['hooks/llms.txt'] = llmsIndex
  files['hooks/llms-full.txt'] = `${fullParts.join('\n\n---\n\n')}\n`
  files['hooks/assets/search-index-zh.json'] = JSON.stringify(buildSearchIndex('zh'))
  files['hooks/assets/search-index-en.json'] = JSON.stringify(buildSearchIndex('en'))

  return files
}
