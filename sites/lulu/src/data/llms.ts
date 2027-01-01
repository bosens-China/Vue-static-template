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
  const mdFile = locale === 'en' ? 'index.en.md' : 'index.md'
  const raw = fs.readFileSync(path.join(LULU_COMPONENTS_ROOT, meta.dir, mdFile), 'utf8')
  const { body } = parseComponentFrontmatter(meta.dir, raw)
  const category =
    locale === 'en' ? (enLuluCategoryLabels[meta.category] ?? meta.category) : meta.category
  const aliasLine =
    meta.aliases.length > 0
      ? locale === 'en'
        ? `- Related exports / aliases: ${meta.aliases.join(', ')}`
        : `- 关联导出 / 别名：${meta.aliases.join('、')}`
      : ''

  const parts = [
    `# ${meta.name} ${meta.title}`,
    `> ${meta.summary}`,
    locale === 'en'
      ? `- Category: ${category} · Runtime Tier: ${meta.tier}`
      : `- 分类：${category} · 编译分级：${meta.tier}`,
    ...(aliasLine ? [aliasLine] : []),
    `\`\`\`ts\nimport ${meta.name} from '${meta.importPath}'\n\`\`\``,
  ]

  for (const chunk of parseMarkdownWithDemoDirectives(body)) {
    if (chunk.kind === 'markdown') {
      if (chunk.markdown.trim()) parts.push(chunk.markdown.trim())
    } else if (locale === 'en') {
      parts.push(`### Demo: ${chunk.title}\n\n${chunk.description}`)
    } else {
      parts.push(`### 演示：${chunk.title}\n\n${chunk.description}`)
    }
  }
  return `${parts.join('\n\n')}\n`
}

function renderGuideMarkdown(guide: LuluGuideMeta, locale: 'zh' | 'en'): string {
  const mdPath =
    locale === 'en'
      ? path.join(LULU_GUIDES_ROOT, 'en', guide.file)
      : path.join(LULU_GUIDES_ROOT, guide.file)
  const raw = fs.readFileSync(mdPath, 'utf8')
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
    records.push({
      title: guide.title,
      subtitle: guide.summary,
      group: isEn ? 'Guides' : guide.group,
      path: `${prefix}${guide.slug}.html`,
      keywords: `${guide.slug} ${guide.title} ${guide.summary}`.toLowerCase(),
    })
  }

  for (const comp of components) {
    const category = isEn ? (enLuluCategoryLabels[comp.category] ?? comp.category) : comp.category
    const aliasText = comp.aliases.join(' ')
    const keywordParts = [
      comp.name,
      comp.slug,
      aliasText,
      comp.title,
      category,
      comp.tier,
      comp.importPath,
      comp.summary,
    ]
    records.push({
      title: `${comp.name} · ${comp.title}`,
      subtitle: `${category} · ${comp.tier}`,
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
  const guides = loadAllLuluGuideMetas('zh')
  const enGuides = loadAllLuluGuideMetas('en')
  const enGuideBySlug = new Map(enGuides.map((g) => [g.slug, g]))
  const components = loadAllComponentMetas('zh')
  const enComponents = loadAllComponentMetas('en')
  const enCompBySlug = new Map(enComponents.map((c) => [c.slug, c]))
  const files: StaticFilesMap = {}
  const guideLinks: string[] = []
  const componentLinks: string[] = []
  const enGuideLinks: string[] = []
  const enComponentLinks: string[] = []
  const fullParts: string[] = [
    '# LuLu UI（@vue-static-template/lulu）完整文档\n\n> `vite-plugin-vue-static` 官方零 VDOM Vue 3 SFC 组件库，覆盖 54 个导出组件（51 篇组件文档 + 4 篇使用指南）。静态组件 0 B JS，交互组件编译为细粒度原生 DOM 绑定，基于三层原生 CSS 设计令牌驱动亮/暗双色。',
  ]

  for (const guide of guides) {
    const zhRel = `lulu/${guide.slug}.md`
    const enRel = `en/lulu/${guide.slug}.md`
    const enGuide = enGuideBySlug.get(guide.slug) ?? guide
    const zhMd = renderGuideMarkdown(guide, 'zh')
    files[zhRel] = zhMd
    files[enRel] = renderGuideMarkdown(enGuide, 'en')
    guideLinks.push(`- [${guide.title}](${baseUrl}${zhRel}): ${guide.summary}`)
    enGuideLinks.push(`- [${enGuide.title}](${baseUrl}${enRel}): ${enGuide.summary}`)
    fullParts.push(rewriteRelativeMarkdownLinks(zhMd.trim(), luluDocBaseUrl))
  }

  for (const comp of components) {
    const zhRel = `lulu/${comp.slug}.md`
    const enRel = `en/lulu/${comp.slug}.md`
    const enComp = enCompBySlug.get(comp.slug) ?? comp
    const zhMd = renderComponentMarkdown(comp, 'zh')
    files[zhRel] = zhMd
    files[enRel] = renderComponentMarkdown(enComp, 'en')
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
    const enCat = enLuluCategoryLabels[enComp.category] ?? enComp.category
    const enAliasTag =
      compAliases.length > 0 ? ` (${compAliases.map((a) => a.name).join(' / ')})` : ''
    enComponentLinks.push(
      `- [${enComp.name} ${enComp.title}${enAliasTag}](${baseUrl}${enRel}) (${enCat} · ${enComp.tier}): ${enComp.summary}`,
    )
    fullParts.push(rewriteRelativeMarkdownLinks(zhMd.trim(), luluDocBaseUrl))
  }

  const llmsIndex = [
    '# LuLu UI (@vue-static-template/lulu)',
    '',
    '> 官方零 VDOM Vue 3 SFC 组件库，面向 `vite-plugin-vue-static`：静态组件严格 0 B JS，交互组件编译为细粒度原生 DOM 绑定，内置 54 个导出组件、58 个按需图标与三层 CSS 设计令牌。',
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
    '## English Docs (EN)',
    '',
    ...enGuideLinks,
    ...enComponentLinks,
    '',
  ].join('\n')

  return {
    'lulu/llms.txt': llmsIndex,
    'lulu/llms-full.txt': `${fullParts.join('\n\n---\n\n')}\n`,
    'lulu/assets/search-index-zh.json': JSON.stringify(buildSearchIndex('zh', guides, components)),
    'lulu/assets/search-index-en.json': JSON.stringify(
      buildSearchIndex('en', enGuides, enComponents),
    ),
    ...files,
  }
}
