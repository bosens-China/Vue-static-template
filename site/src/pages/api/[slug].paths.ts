import { highlightCode } from 'vite-plugin-vue-static'
import rawEntries from '@/data/api-reference.json'
import { renderInlineMarkdown } from '@/data/llms'

interface RawCodeBlock {
  lang: string
  title?: string
  content: string
}

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface RawApiTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'destructive'
}

interface ResolvedApiTip {
  title: string
  body: string
  variant: 'accent' | 'default' | 'destructive'
}

interface RawApiSection {
  id: string
  heading: string
  badge?: string
  signature?: RawCodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: { headers: string[]; rows: string[][] }
  code?: RawCodeBlock
  codes?: RawCodeBlock[]
  tip?: RawApiTip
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

interface RawApiDoc {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: RawApiSection[]
}

async function highlightBlock(
  block: RawCodeBlock,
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

export default async function loadApiPaths() {
  const entries = rawEntries as RawApiDoc[]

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
            ...(section.table ? { table: section.table } : {}),
            ...(codes ? { codes } : {}),
            ...(section.tip
              ? {
                  tip: {
                    title: section.tip.title,
                    body: section.tip.body,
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
        prev: prevEntry ? { title: prevEntry.title, href: `./${prevEntry.slug}.html` } : null,
        next: nextEntry ? { title: nextEntry.title, href: `./${nextEntry.slug}.html` } : null,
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
}
