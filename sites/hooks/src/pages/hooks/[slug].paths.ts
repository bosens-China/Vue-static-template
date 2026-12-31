import { definePaths } from 'vite-plugin-vue-static'
import { CATEGORY_LABELS, getAllEntries } from '@/data/catalog'
import { highlightCode } from '@/data/highlight'
import { renderInlineMarkdown } from '@/data/markdown-inline'
import { resolveTable, type ResolvedTable } from '@/data/table-mode'
import type { CodeBlock, HookDemoKind, HookMetaBadges, Locale } from '@/data/types'

interface HighlightedBlock {
  key: string
  lang: string
  title: string
  highlightedHtml: string
}

interface ResolvedTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'info' | 'warning' | 'danger'
}

interface ResolvedSection {
  id: string
  heading: string
  badge?: string
  signature?: HighlightedBlock
  fullTypes?: HighlightedBlock
  paragraphs: string[]
  bullets?: string[]
  table?: ResolvedTable
  codes?: HighlightedBlock[]
  tip?: ResolvedTip
}

interface ResolvedPage {
  slug: string
  kind: 'guide' | 'hook'
  categoryLabel: string
  title: string
  summary: string
  meta?: HookMetaBadges
  demo?: HookDemoKind
  sections: ResolvedSection[]
  seeAlso?: Array<{ label: string; href: string; external?: boolean }>
}

const FILE_PATH_TITLE_RE = /^[A-Za-z0-9_./-]+\.[a-z0-9]+$/i

function resolveCodeHeaderTitle(block: CodeBlock): string {
  const raw = block.title?.trim() ?? ''
  if (raw && FILE_PATH_TITLE_RE.test(raw)) return raw
  return block.lang
}

async function highlightBlock(block: CodeBlock, key: string): Promise<HighlightedBlock> {
  return {
    key,
    lang: block.lang,
    title: resolveCodeHeaderTitle(block),
    highlightedHtml: await highlightCode(block.content, block.lang),
  }
}

export default definePaths(async ({ locale }) => {
  const localeKey: Locale = locale === 'en' ? 'en' : 'zh'
  const entries = getAllEntries(localeKey)
  const labels = CATEGORY_LABELS[localeKey]

  const resolved: ResolvedPage[] = await Promise.all(
    entries.map(async (entry) => {
      const sections: ResolvedSection[] = await Promise.all(
        entry.sections.map(async (section) => {
          const rawCodes = section.codes ?? (section.code ? [section.code] : [])
          const [signature, fullTypes, codes] = await Promise.all([
            section.signature
              ? highlightBlock(section.signature, `${section.id}-sig`)
              : Promise.resolve(undefined),
            section.fullTypes
              ? highlightBlock(section.fullTypes, `${section.id}-types`)
              : Promise.resolve(undefined),
            rawCodes.length > 0
              ? Promise.all(
                  rawCodes.map((b, idx) => highlightBlock(b, `${section.id}-code-${idx}`)),
                )
              : Promise.resolve(undefined),
          ])

          return {
            id: section.id,
            heading: section.heading,
            ...(section.badge ? { badge: section.badge } : {}),
            ...(signature ? { signature } : {}),
            ...(fullTypes ? { fullTypes } : {}),
            paragraphs: section.paragraphs.map(renderInlineMarkdown),
            ...(section.bullets?.length
              ? { bullets: section.bullets.map(renderInlineMarkdown) }
              : {}),
            ...(section.table ? { table: resolveTable(section.table) } : {}),
            ...(codes ? { codes } : {}),
            ...(section.tip
              ? {
                  tip: {
                    title: section.tip.title,
                    bodyHtml: renderInlineMarkdown(section.tip.body),
                    variant: section.tip.variant ?? 'accent',
                  },
                }
              : {}),
          }
        }),
      )

      return {
        slug: entry.slug,
        kind: entry.kind,
        categoryLabel: labels[entry.category],
        title: entry.title,
        summary: entry.summary,
        ...(entry.meta ? { meta: entry.meta } : {}),
        ...(entry.demo ? { demo: entry.demo } : {}),
        sections,
        ...(entry.seeAlso ? { seeAlso: entry.seeAlso } : {}),
      }
    }),
  )

  const sectionTitle = localeKey === 'en' ? 'Hooks' : 'Hooks 文档'

  return resolved.map((article, index) => {
    const prev = index > 0 ? resolved[index - 1]! : null
    const next = index < resolved.length - 1 ? resolved[index + 1]! : null

    return {
      params: { slug: article.slug },
      props: {
        article,
        prev: prev ? { title: prev.title, slug: prev.slug } : null,
        next: next ? { title: next.title, slug: next.slug } : null,
      },
      meta: {
        title: `${article.title} · ${sectionTitle} · Vue Static Template`,
        description: article.summary,
        meta: {
          'og:title': `${article.title} · ${sectionTitle}`,
          'og:type': 'article',
        },
      },
    }
  })
})
