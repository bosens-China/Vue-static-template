import { definePaths } from 'vite-plugin-vue-static'
import { highlightCode } from '@/utils/highlight'
import { apiEntries } from '@/data/api'
import type { DocCodeBlock, DocEntry } from '@/data/doc-types'
import { renderInlineMarkdown } from '@/data/llms'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedApiTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'destructive'
}

interface ResolvedApiSection {
  id: string
  heading: string
  badge?: string
  signature?: HighlightedCodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: { headers: string[]; rows: string[][] }
  codes?: HighlightedCodeBlock[]
  tip?: ResolvedApiTip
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

export default definePaths(async () => {
  const entries: DocEntry[] = apiEntries

  const highlightedEntries = await Promise.all(
    entries.map(async (article) => {
      const sections: ResolvedApiSection[] = await Promise.all(
        article.sections.map(async (section) => {
          const rawCodes = section.codes ?? (section.code ? [section.code] : [])
          const [signature, codes] = await Promise.all([
            section.signature
              ? highlightBlock(section.signature, 'TypeScript 类型签名')
              : Promise.resolve(undefined),
            rawCodes.length > 0
              ? Promise.all(rawCodes.map((block) => highlightBlock(block, '示例')))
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
            ...(section.table
              ? {
                  table: {
                    headers: section.table.headers,
                    rows: section.table.rows.map((row) => row.map(renderInlineMarkdown)),
                  },
                }
              : {}),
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
        title: `${article.title} · API 参考 · Vue Static Template`,
        description: article.summary,
        lang: 'zh-CN',
        meta: {
          'og:title': `${article.title} · API 参考`,
          'og:type': 'article',
        },
      },
    }
  })
})
