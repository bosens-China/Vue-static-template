import fs from 'node:fs'
import path from 'node:path'
import { compileSfc } from '@vue-static-template/core'
import { highlightCode } from 'vite-plugin-vue-static'
import rawArticles from '@/data/docs-articles.json'

interface RawDocDemo {
  id: string
  title: string
  description: string
  badge?: string
  sourcePath: string
  compileProps?: Record<string, unknown>
  defaultExpanded?: boolean
}

interface CompiledDocDemo {
  id: string
  title: string
  description: string
  badge: string
  defaultExpanded: boolean
  code: string
  highlightedCode: string
  compiledHtml: string
  highlightedCompiledHtml: string
  compiledCss: string
  highlightedCompiledCss: string
  compiledJs: string
  highlightedCompiledJs: string
}

interface RawDocSection {
  id: string
  heading: string
  paragraphs: string[]
  tip?: { title: string; body: string }
  code?: { lang: string; title: string; content: string; highlightedHtml?: string }
  table?: { headers: string[]; rows: string[][] }
  demo?: RawDocDemo
}

interface ResolvedDocSection extends Omit<RawDocSection, 'demo'> {
  demo?: CompiledDocDemo
}

interface RawDocArticle {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: RawDocSection[]
}

const siteSrcRoot = path.resolve(import.meta.dirname, '../..')

async function buildCompiledDemo(demo: RawDocDemo): Promise<CompiledDocDemo> {
  const absSourcePath = path.resolve(siteSrcRoot, demo.sourcePath)
  const source = fs.readFileSync(absSourcePath, 'utf-8').trim()
  const compiled = await compileSfc(source, absSourcePath, {
    props: demo.compileProps,
    format: true,
  })

  const compiledHtml = compiled.html.trim()
  const compiledCss = compiled.css.trim()
  const compiledJs = compiled.js.trim()

  const [highlightedCode, highlightedCompiledHtml, highlightedCompiledCss, highlightedCompiledJs] =
    await Promise.all([
      highlightCode(source, 'vue'),
      compiledHtml ? highlightCode(compiledHtml, 'html') : Promise.resolve(''),
      compiledCss ? highlightCode(compiledCss, 'css') : Promise.resolve(''),
      compiledJs ? highlightCode(compiledJs, 'js') : Promise.resolve(''),
    ])

  return {
    id: demo.id,
    title: demo.title,
    description: demo.description,
    badge: demo.badge ?? '',
    defaultExpanded: demo.defaultExpanded ?? false,
    code: source,
    highlightedCode,
    compiledHtml,
    highlightedCompiledHtml,
    compiledCss,
    highlightedCompiledCss,
    compiledJs,
    highlightedCompiledJs,
  }
}

export default async function loadDocPaths() {
  const articles = rawArticles as RawDocArticle[]

  const resolvedArticles = await Promise.all(
    articles.map(async (article) => {
      const sections: ResolvedDocSection[] = await Promise.all(
        article.sections.map(async (section) => {
          const [highlightedCodeHtml, resolvedDemo] = await Promise.all([
            section.code
              ? highlightCode(section.code.content, section.code.lang)
              : Promise.resolve(undefined),
            section.demo ? buildCompiledDemo(section.demo) : Promise.resolve(undefined),
          ])

          return {
            id: section.id,
            heading: section.heading,
            paragraphs: section.paragraphs,
            ...(section.tip ? { tip: section.tip } : {}),
            ...(section.code
              ? {
                  code: {
                    ...section.code,
                    highlightedHtml: highlightedCodeHtml,
                  },
                }
              : {}),
            ...(section.table ? { table: section.table } : {}),
            ...(resolvedDemo ? { demo: resolvedDemo } : {}),
          }
        }),
      )
      return { ...article, sections }
    }),
  )

  return resolvedArticles.map((article, index) => {
    const prevArticle = index > 0 ? resolvedArticles[index - 1] : null
    const nextArticle = index < resolvedArticles.length - 1 ? resolvedArticles[index + 1] : null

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
