import fs from 'node:fs'
import path from 'node:path'
import { highlightCode } from 'vite-plugin-vue-static'

interface DocSection {
  id: string
  heading: string
  paragraphs: string[]
  tip?: { title: string; body: string }
  code?: { lang: string; title: string; content: string; highlightedHtml?: string }
  table?: { headers: string[]; rows: string[][] }
}

interface DocArticle {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: DocSection[]
}

export default async function loadDocPaths() {
  const dataPath = path.resolve(import.meta.dirname, '../../data/docs-articles.json')
  const articles = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as DocArticle[]

  const highlightedArticles = await Promise.all(
    articles.map(async (article) => {
      const sections = await Promise.all(
        article.sections.map(async (section) => {
          if (!section.code) {
            return section
          }
          const highlightedHtml = await highlightCode(section.code.content, section.code.lang)
          return {
            ...section,
            code: {
              ...section.code,
              highlightedHtml,
            },
          }
        }),
      )
      return { ...article, sections }
    }),
  )

  return highlightedArticles.map((article, index) => {
    const prevArticle = index > 0 ? highlightedArticles[index - 1] : null
    const nextArticle =
      index < highlightedArticles.length - 1 ? highlightedArticles[index + 1] : null

    return {
      params: { slug: article.slug },
      props: {
        article,
        prev: prevArticle ? { title: prevArticle.title, href: `./${prevArticle.slug}.html` } : null,
        next: nextArticle ? { title: nextArticle.title, href: `./${nextArticle.slug}.html` } : null,
      },
      meta: {
        title: `${article.title} · Vue Static Template`,
        description: article.summary,
        lang: 'zh-CN',
        meta: {
          'og:title': `${article.title} · Vue Static Template`,
          'og:type': 'article',
        },
      },
    }
  })
}
