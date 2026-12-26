import { definePaths } from 'vite-plugin-vue-static'
import { apiPages } from '@/data/api'
import type { ApiCodeBlock } from '@/data/api/types'
import { renderInlineMarkdown } from '@/data/llms'
import { highlightCode } from '@/utils/highlight'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

async function highlightBlock(
  block: ApiCodeBlock,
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
  const resolvedPages = await Promise.all(
    apiPages.map(async (article) => {
      const items = await Promise.all(
        article.items.map(async (item) => {
          const [signature, relatedTypes, examples] = await Promise.all([
            item.signature
              ? highlightBlock(item.signature, 'TypeScript 类型签名')
              : Promise.resolve(undefined),
            item.relatedTypes
              ? highlightBlock(item.relatedTypes, '查看相关类型定义')
              : Promise.resolve(undefined),
            item.examples && item.examples.length > 0
              ? Promise.all(item.examples.map((block) => highlightBlock(block, '示例')))
              : Promise.resolve(undefined),
          ])

          return {
            id: item.id,
            name: item.name,
            ...(item.badge ? { badge: item.badge } : {}),
            summaryHtml: renderInlineMarkdown(item.summary),
            ...(signature ? { signature } : {}),
            ...(relatedTypes ? { relatedTypes } : {}),
            ...(item.details && item.details.length > 0
              ? { details: item.details.map(renderInlineMarkdown) }
              : {}),
            ...(item.tables && item.tables.length > 0
              ? {
                  tables: item.tables.map((tbl) => ({
                    ...(tbl.heading ? { heading: tbl.heading } : {}),
                    headers: tbl.headers,
                    rows: tbl.rows.map((row) => row.map(renderInlineMarkdown)),
                  })),
                }
              : {}),
            ...(examples ? { examples } : {}),
            ...(item.tip
              ? {
                  tip: {
                    title: item.tip.title,
                    bodyHtml: renderInlineMarkdown(item.tip.body),
                    variant: item.tip.variant ?? 'default',
                  },
                }
              : {}),
            ...(item.seeAlso && item.seeAlso.length > 0 ? { seeAlso: item.seeAlso } : {}),
          }
        }),
      )

      return {
        slug: article.slug,
        group: article.group,
        title: article.title,
        summary: article.summary,
        ...(article.importHint ? { importHint: article.importHint } : {}),
        items,
      }
    }),
  )

  return resolvedPages.map((article, index) => {
    const prevEntry =
      index === 0 ? { title: 'API 索引', slug: '' } : (resolvedPages[index - 1] ?? null)
    const nextEntry = index < resolvedPages.length - 1 ? resolvedPages[index + 1] : null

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
