import fs from 'node:fs'
import path from 'node:path'
import { highlightCode } from 'vite-plugin-vue-static'

interface ApiSection {
  id: string
  heading: string
  paragraphs: string[]
  tip?: { title: string; body: string }
  code?: { lang: string; title: string; content: string; highlightedHtml?: string }
  table?: { headers: string[]; rows: string[][] }
}

interface ApiDoc {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: ApiSection[]
}

export default async function loadApiPaths() {
  const dataPath = path.resolve(import.meta.dirname, '../../data/api-reference.json')
  const entries = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as ApiDoc[]

  const highlightedEntries = await Promise.all(
    entries.map(async (article) => {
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
