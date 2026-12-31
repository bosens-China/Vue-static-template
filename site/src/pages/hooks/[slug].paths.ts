import { definePaths } from 'vite-plugin-vue-static'
import { highlightCode } from '@/utils/highlight'
import type { DocCodeBlock, DocEntry } from '@/data/doc-types'
import {
  resolveEditorialTable,
  type ResolvedEditorialTable,
} from '@/components/editorial/table-mode'
import { renderInlineMarkdown } from '@/data/llms'
import { hooksEntries } from '@/data/use'
import { enHooksEntries } from '@/i18n/en'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedUseTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'warning' | 'destructive'
}

interface ResolvedUseSection {
  id: string
  heading: string
  badge?: string
  signature?: HighlightedCodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: ResolvedEditorialTable
  codes?: HighlightedCodeBlock[]
  tip?: ResolvedUseTip
}

async function highlightBlock(
  block: DocCodeBlock,
  defaultTitle: string,
): Promise<HighlightedCodeBlock> {
  const highlightedHtml = await highlightCode(block.content, block.lang)
  return {
    lang: block.lang,
    title: block.title ?? defaultTitle,
    content: block.content,
    highlightedHtml,
  }
}

export default definePaths(async ({ locale }) => {
  const entries: DocEntry[] = locale === 'en' ? enHooksEntries : hooksEntries

  const highlightedEntries = await Promise.all(
    entries.map(async (article) => {
      const sections: ResolvedUseSection[] = await Promise.all(
        article.sections.map(async (section) => {
          const rawCodes = section.codes ?? (section.code ? [section.code] : [])
          const [signature, codes] = await Promise.all([
            section.signature
              ? highlightBlock(
                  section.signature,
                  locale === 'en' ? 'TypeScript signature' : 'TypeScript 类型签名',
                )
              : Promise.resolve(undefined),
            rawCodes.length > 0
              ? Promise.all(
                  rawCodes.map((block) =>
                    highlightBlock(block, locale === 'en' ? 'Example' : '示例'),
                  ),
                )
              : Promise.resolve(undefined),
          ])

          return {
            id: section.id,
            heading: section.heading,
            ...(section.badge ? { badge: section.badge } : {}),
            ...(signature ? { signature } : {}),
            paragraphs: section.paragraphs.map(renderInlineMarkdown),
            ...(section.bullets && section.bullets.length > 0
              ? { bullets: section.bullets.map(renderInlineMarkdown) }
              : {}),
            ...(section.table ? { table: resolveEditorialTable(section.table) } : {}),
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
      return { ...article, sections }
    }),
  )

  return highlightedEntries.map((article, index) => {
    const prevEntry = index > 0 ? highlightedEntries[index - 1] : null
    const nextEntry = index < highlightedEntries.length - 1 ? highlightedEntries[index + 1] : null

    return {
      params: { slug: article.slug },
      props: {
        article,
        prev: prevEntry ? { title: prevEntry.title, slug: prevEntry.slug } : null,
        next: nextEntry ? { title: nextEntry.title, slug: nextEntry.slug } : null,
      },
      meta: {
        title: `${article.title} · Hooks · Vue Static Template`,
        description: article.summary,
        meta: {
          'og:title': `${article.title} · Hooks`,
          'og:type': 'article',
        },
      },
    }
  })
})
