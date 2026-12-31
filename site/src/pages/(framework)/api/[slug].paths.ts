import { definePaths } from 'vite-plugin-vue-static'
import {
  resolveEditorialTable,
  type ResolvedEditorialTable,
} from '@/components/editorial/table-mode'
import { apiPages } from '@/data/api'
import type { ApiCodeBlock } from '@/data/api/types'
import { renderInlineMarkdown } from '@/data/llms'
import { enApiGroupLabels, enApiPageMeta, enApiUi } from '@/i18n/en'
import { highlightCode } from '@/utils/highlight'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedApiTable extends ResolvedEditorialTable {
  heading?: string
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

const TRANSLATED_DOC_SLUGS = new Set(['introduction', 'quick-start'])

function localizeSeeAlsoPath(linkPath: string, isEn: boolean): string {
  if (!isEn) return linkPath
  if (
    linkPath.startsWith('api/') ||
    linkPath.startsWith('hooks/') ||
    linkPath.startsWith('lulu/') ||
    linkPath.startsWith('playground/')
  ) {
    return `en/${linkPath}`
  }
  if (linkPath.startsWith('docs/')) {
    const slug = linkPath.slice('docs/'.length).replace(/\.html(?:#.*)?$/, '')
    if (TRANSLATED_DOC_SLUGS.has(slug)) {
      return `en/${linkPath}`
    }
  }
  return linkPath
}

export default definePaths(async ({ locale }) => {
  const isEn = locale === 'en'
  const resolvedPages = await Promise.all(
    apiPages.map(async (article) => {
      const enMeta = isEn ? enApiPageMeta[article.slug] : undefined
      const items = await Promise.all(
        article.items.map(async (item) => {
          const [signature, relatedTypes, examples] = await Promise.all([
            item.signature
              ? highlightBlock(
                  item.signature,
                  isEn ? 'TypeScript signature' : 'TypeScript 类型签名',
                )
              : Promise.resolve(undefined),
            item.relatedTypes
              ? highlightBlock(
                  item.relatedTypes,
                  isEn ? enApiUi.viewRelatedTypes : '查看相关类型定义',
                )
              : Promise.resolve(undefined),
            item.examples && item.examples.length > 0
              ? Promise.all(
                  item.examples.map((block) => highlightBlock(block, isEn ? 'Example' : '示例')),
                )
              : Promise.resolve(undefined),
          ])

          const tables: ResolvedApiTable[] | undefined =
            item.tables && item.tables.length > 0
              ? item.tables.map((tbl) => ({
                  ...(tbl.heading ? { heading: tbl.heading } : {}),
                  ...resolveEditorialTable({ headers: tbl.headers, rows: tbl.rows }),
                }))
              : undefined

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
            ...(tables ? { tables } : {}),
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
            ...(item.seeAlso && item.seeAlso.length > 0
              ? {
                  seeAlso: item.seeAlso.map((link) => ({
                    ...link,
                    path: localizeSeeAlsoPath(link.path, isEn),
                  })),
                }
              : {}),
          }
        }),
      )

      return {
        slug: article.slug,
        group:
          enMeta?.group ??
          (isEn ? (enApiGroupLabels[article.group] ?? article.group) : article.group),
        title: enMeta?.title ?? article.title,
        summary: enMeta?.summary ?? article.summary,
        ...(article.importHint ? { importHint: article.importHint } : {}),
        items,
      }
    }),
  )

  return resolvedPages.map((article, index) => {
    const prevEntry =
      index === 0
        ? { title: isEn ? enApiUi.sidebarIndexLabel : 'API 索引', slug: '' }
        : (resolvedPages[index - 1] ?? null)
    const nextEntry = index < resolvedPages.length - 1 ? resolvedPages[index + 1] : null

    return {
      params: { slug: article.slug },
      props: {
        article,
        prev: prevEntry ? { title: prevEntry.title, slug: prevEntry.slug } : null,
        next: nextEntry ? { title: nextEntry.title, slug: nextEntry.slug } : null,
      },
      meta: {
        title: `${article.title} · ${isEn ? 'API Reference' : 'API 参考'} · Vue Static Template`,
        description: article.summary,
        meta: {
          'og:title': `${article.title} · ${isEn ? 'API Reference' : 'API 参考'}`,
          'og:type': 'article',
        },
      },
    }
  })
})
