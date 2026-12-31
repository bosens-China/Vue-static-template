import fs from 'node:fs'
import path from 'node:path'
import type { StaticFilesMap } from 'vite-plugin-vue-static'
import {
  COMPONENT_ALIASES,
  LULU_COMPONENTS_ROOT,
  loadAllComponentMetas,
  parseComponentFrontmatter,
} from './components.js'
import { LULU_GUIDES_ROOT, loadAllLuluGuideMetas, parseGuideFrontmatter } from './guides.js'
import { parseMarkdownWithDemoDirectives } from './markdown.js'
import { enLuluComponentMeta } from './en/components.js'
import { enLuluGuides } from './en/guides.js'
import { enLuluCategoryLabels } from './en/ui.js'
import type { ComponentMeta, LuluGuideMeta, SearchRecord } from './types.js'

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const EXTERNAL_OR_ANCHOR_RE = /^(?:https?:\/\/|mailto:|tel:|data:|javascript:|#)/i
const MARKDOWN_LINK_RE = /(!?\[[^\]]*\]\()([^)\s]+)([^)]*\))/g

function rewriteLineLinks(line: string, docBaseUrl: string): string {
  // Split on inline code spans so backtick examples are never mutated.
  const segments = line.split(/(`+[^`]*`+)/g)
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment
      return segment.replace(
        MARKDOWN_LINK_RE,
        (match, prefix: string, rawTarget: string, suffix: string) => {
          if (!rawTarget || EXTERNAL_OR_ANCHOR_RE.test(rawTarget)) {
            return match
          }
          try {
            const resolved = new URL(rawTarget, docBaseUrl).href
            return `${prefix}${resolved}${suffix}`
          } catch {
            return match
          }
        },
      )
    })
    .join('')
}

function rewriteRelativeMarkdownLinks(markdown: string, docBaseUrl: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  let inFence = false
  return lines
    .map((line) => {
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence
        return line
      }
      return inFence ? line : rewriteLineLinks(line, docBaseUrl)
    })
    .join('\n')
}

function renderComponentMarkdown(meta: ComponentMeta, locale: 'zh' | 'en'): string {
  const raw = fs.readFileSync(path.join(LULU_COMPONENTS_ROOT, meta.dir, 'index.md'), 'utf8')
  const { body } = parseComponentFrontmatter(meta.dir, raw)
  const en = locale === 'en' ? enLuluComponentMeta[meta.slug] : undefined
  const title = en?.title ?? meta.title
  const summary = en?.summary ?? meta.summary
  const category =
    locale === 'en' ? (enLuluCategoryLabels[meta.category] ?? meta.category) : meta.category
  const tier = en?.tierLabel ?? meta.tier
  const aliasLine =
    meta.aliases.length > 0
      ? locale === 'en'
        ? `- Related exports / aliases: ${meta.aliases.join(', ')}`
        : `- 关联导出 / 别名：${meta.aliases.join('、')}`
      : ''

  const parts = [
    `# ${meta.name} ${title}`,
    `> ${summary}`,
    locale === 'en'
      ? `- Category: ${category} · Runtime Tier: ${tier}`
      : `- 分类：${category} · 编译分级：${tier}`,
    ...(aliasLine ? [aliasLine] : []),
    `\`\`\`ts\nimport ${meta.name} from '${meta.importPath}'\n\`\`\``,
  ]

  for (const chunk of parseMarkdownWithDemoDirectives(body)) {
    if (chunk.kind === 'markdown') {
      if (chunk.markdown.trim()) parts.push(chunk.markdown.trim())
    } else {
      const label = locale === 'en' ? 'Demo' : '演示'
      parts.push(`### ${label}：${chunk.title}\n\n${chunk.description}`)
    }
  }
  return `${parts.join('\n\n')}\n`
}

function renderGuideMarkdown(guide: LuluGuideMeta, locale: 'zh' | 'en'): string {
  if (locale === 'en') {
    const en = enLuluGuides[guide.slug]
    if (en) {
      return `# ${en.title}\n\n> ${en.summary}\n\n${en.markdownBody.trim()}\n`
    }
  }
  const raw = fs.readFileSync(path.join(LULU_GUIDES_ROOT, guide.file), 'utf8')
  const { body } = parseGuideFrontmatter(guide.file, raw)
  return `# ${guide.title}\n\n> ${guide.summary}\n\n${body.trim()}\n`
}

function buildSearchIndex(
  locale: 'zh' | 'en',
  guides: readonly LuluGuideMeta[],
  components: readonly ComponentMeta[],
): SearchRecord[] {
  const isEn = locale === 'en'
  const prefix = isEn ? 'en/lulu/' : 'lulu/'
  const records: SearchRecord[] = [
    {
      title: isEn ? 'LuLu UI Home' : 'LuLu UI 首页',
      subtitle: isEn
        ? 'Zero-VDOM Vue 3 component library overview & live theme showcase'
        : '零 VDOM Vue 3 组件库首页与实时主题演示',
      group: isEn ? 'Home' : '首页',
      path: `${prefix}index.html`,
      keywords: isEn
        ? 'lulu ui home zero vdom tokens theme showcase'
        : 'lulu 首页 零vdom 静态组件 主题演示',
    },
    {
      title: isEn ? 'Component Catalog' : '组件总览',
      subtitle: isEn
        ? 'Filter all 54 zero-VDOM components across 8 categories'
        : '按 0 B JS 分级与 8 大分类检索全部 54 个组件',
      group: isEn ? 'Catalog' : '目录',
      path: `${prefix}components.html`,
      keywords: isEn
        ? 'lulu ui overview catalog components zero vdom tokens 0b js'
        : 'lulu 组件总览 组件目录 零vdom 静态组件 设计令牌 0b js',
    },
  ]

  for (const guide of guides) {
    const en = isEn ? enLuluGuides[guide.slug] : undefined
    const title = en?.title ?? guide.title
    const summary = en?.summary ?? guide.summary
    records.push({
      title,
      subtitle: summary,
      group: isEn ? 'Guides' : guide.group,
      path: `${prefix}${guide.slug}.html`,
      keywords: `${guide.slug} ${title} ${summary}`.toLowerCase(),
    })
  }

  for (const comp of components) {
    const en = isEn ? enLuluComponentMeta[comp.slug] : undefined
    const title = en?.title ?? comp.title
    const category = isEn ? (enLuluCategoryLabels[comp.category] ?? comp.category) : comp.category
    const tier = en?.tierLabel ?? comp.tier
    const summary = en?.summary ?? comp.summary
    const aliasText = comp.aliases.join(' ')
    const keywordParts = isEn
      ? [comp.name, comp.slug, aliasText, title, category, tier, comp.importPath, summary]
      : [comp.name, comp.slug, aliasText, title, category, tier, comp.importPath, summary]
    records.push({
      title: `${comp.name} · ${title}`,
      subtitle: `${category} · ${tier}`,
      group: category,
      path: `${prefix}${comp.slug}.html`,
      keywords: keywordParts.filter(Boolean).join(' ').toLowerCase(),
    })
  }

  for (const alias of COMPONENT_ALIASES) {
    const hash = alias.anchor ? `#${alias.anchor}` : ''
    const aliasTitle = isEn ? alias.titleEn : alias.titleZh
    const aliasSummary = isEn ? alias.summaryEn : alias.summaryZh
    const aliasKeywords = isEn
      ? [alias.name, alias.parentSlug, alias.titleEn, alias.summaryEn]
      : [alias.name, alias.parentSlug, alias.titleZh, alias.titleEn, alias.summaryZh]
    records.push({
      title: `${alias.name} · ${aliasTitle}`,
      subtitle: aliasSummary,
      group: isEn ? 'Aliases' : '关联导出',
      path: `${prefix}${alias.parentSlug}.html${hash}`,
      keywords: aliasKeywords.filter(Boolean).join(' ').toLowerCase(),
    })
  }

  return records
}

export function createLuluFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const luluDocBaseUrl = `${baseUrl}lulu/`
  const guides = loadAllLuluGuideMetas()
  const components = loadAllComponentMetas()
  const files: StaticFilesMap = {}
  const guideLinks: string[] = []
  const componentLinks: string[] = []
  const fullParts: string[] = [
    '# LuLu UI（@vue-static-template/lulu）完整文档\n\n> `vite-plugin-vue-static` 官方零 VDOM Vue 3 SFC 组件库，覆盖 54 个导出组件（51 篇组件文档 + 4 篇使用指南）。静态组件 0 B JS，交互组件编译为细粒度原生 DOM 绑定，基于三层原生 CSS 设计令牌驱动亮/暗双色。',
  ]

  for (const guide of guides) {
    const zhRel = `lulu/${guide.slug}.md`
    const enRel = `en/lulu/${guide.slug}.md`
    const zhMd = renderGuideMarkdown(guide, 'zh')
    files[zhRel] = zhMd
    files[enRel] = renderGuideMarkdown(guide, 'en')
    guideLinks.push(`- [${guide.title}](${baseUrl}${zhRel}): ${guide.summary}`)
    fullParts.push(rewriteRelativeMarkdownLinks(zhMd.trim(), luluDocBaseUrl))
  }

  for (const comp of components) {
    const zhRel = `lulu/${comp.slug}.md`
    const enRel = `en/lulu/${comp.slug}.md`
    const zhMd = renderComponentMarkdown(comp, 'zh')
    files[zhRel] = zhMd
    files[enRel] = renderComponentMarkdown(comp, 'en')
    const compAliases = COMPONENT_ALIASES.filter((alias) => alias.parentSlug === comp.slug)
    const aliasTag =
      compAliases.length > 0 ? `（含 ${compAliases.map((a) => a.name).join(' / ')}）` : ''
    const aliasNote =
      compAliases.length > 0
        ? ` 另含关联导出：${compAliases.map((a) => `\`${a.name}\`（${a.titleZh}）`).join('、')}。`
        : ''
    componentLinks.push(
      `- [${comp.name} ${comp.title}${aliasTag}](${baseUrl}${zhRel})（${comp.category} · ${comp.tier}）: ${comp.summary}${aliasNote}`,
    )
    fullParts.push(rewriteRelativeMarkdownLinks(zhMd.trim(), luluDocBaseUrl))
  }

  const llmsIndex = [
    '# LuLu UI (@vue-static-template/lulu)',
    '',
    '> 官方零 VDOM Vue 3 SFC 组件库，面向 `vite-plugin-vue-static`：静态组件严格 0 B JS，交互组件编译为细粒度原生 DOM 绑定，内置 54 个导出组件、55+ 按需图标与三层 CSS 设计令牌。',
    '',
    '## 完整上下文与入口',
    '',
    `- [LuLu UI 首页](${baseUrl}lulu/): 零 VDOM 组件库介绍、实时主题演示与 8 大分类速览。`,
    `- [组件总览目录](${baseUrl}lulu/components.html): 支持按关键词、0 B JS / 交互分级与 8 大分类筛选全部 51 篇组件文档。`,
    `- [LuLu UI 完整文档合并版（llms-full.txt）](${baseUrl}lulu/llms-full.txt): 包含全部使用指南与 51 篇组件参考的单一纯文本 Markdown。`,
    '',
    '## 使用指南',
    '',
    ...guideLinks,
    '',
    '## 组件参考（51 篇 · 覆盖 54 个导出组件）',
    '',
    ...componentLinks,
    '',
  ].join('\n')

  return {
    'lulu/llms.txt': llmsIndex,
    'lulu/llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'lulu/assets/search-index-zh.json': JSON.stringify(buildSearchIndex('zh', guides, components)),
    'lulu/assets/search-index-en.json': JSON.stringify(buildSearchIndex('en', guides, components)),
    ...files,
  }
}
