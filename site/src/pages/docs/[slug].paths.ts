import fs from 'node:fs'
import path from 'node:path'
import { compileSfc } from '@vue-static-template/core'
import { highlightCode } from 'vite-plugin-vue-static'
import rawArticles from '@/data/docs-articles.json'
import { renderInlineMarkdown } from '@/data/llms'
import {
  buildDistFilesFromSfc,
  buildDistTreeNodes,
  formatDistSummary,
  type DistOutputFile,
  type DistTreeNode,
} from '@/playground/dist-tree'

interface RawCodeBlock {
  lang: string
  title: string
  content: string
}

interface HighlightedCodeBlock extends RawCodeBlock {
  highlightedHtml: string
}

interface RawDocTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'destructive'
}

interface ResolvedDocTip {
  title: string
  body: string
  variant: 'accent' | 'default' | 'destructive'
}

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
  sourceName: string
  defaultExpanded: boolean
  code: string
  highlightedCode: string
  outputFiles: DistOutputFile[]
  treeNodes: DistTreeNode[]
  distSummary: string
}

interface RawDocSection {
  id: string
  heading: string
  badge?: string
  paragraphs: string[]
  bullets?: string[]
  tip?: RawDocTip
  code?: RawCodeBlock
  codes?: RawCodeBlock[]
  table?: { headers: string[]; rows: string[][] }
  demo?: RawDocDemo
}

interface ResolvedDocSection {
  id: string
  heading: string
  badge?: string
  paragraphs: string[]
  bullets?: string[]
  tip?: ResolvedDocTip
  codes?: HighlightedCodeBlock[]
  table?: { headers: string[]; rows: string[][] }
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

async function highlightBlock(block: RawCodeBlock): Promise<HighlightedCodeBlock> {
  const highlightedHtml = await highlightCode(block.content, block.lang)
  return { ...block, highlightedHtml }
}

async function buildCompiledDemo(demo: RawDocDemo): Promise<CompiledDocDemo> {
  const absSourcePath = path.resolve(siteSrcRoot, demo.sourcePath)
  const source = fs.readFileSync(absSourcePath, 'utf-8').trim()
  const sourceName = path.basename(absSourcePath)
  const pageSlug = sourceName
    .replace(/\.vue$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
  const compiled = await compileSfc(source, absSourcePath, {
    props: demo.compileProps,
    format: true,
  })

  const rawFiles = buildDistFilesFromSfc({
    title: demo.title,
    pageSlug,
    html: compiled.html,
    css: compiled.css,
    js: compiled.js,
  })

  const [highlightedCode, outputFiles] = await Promise.all([
    highlightCode(source, 'vue'),
    Promise.all(
      rawFiles.map(async (file): Promise<DistOutputFile> => ({
        ...file,
        highlightedHtml: await highlightCode(file.code, file.lang),
      })),
    ),
  ])

  return {
    id: demo.id,
    title: demo.title,
    description: demo.description,
    badge: demo.badge ?? '',
    sourceName,
    defaultExpanded: demo.defaultExpanded ?? false,
    code: source,
    highlightedCode,
    outputFiles,
    treeNodes: buildDistTreeNodes(outputFiles),
    distSummary: formatDistSummary(outputFiles),
  }
}

export default async function loadDocPaths() {
  const articles = rawArticles as RawDocArticle[]

  const resolvedArticles = await Promise.all(
    articles.map(async (article) => {
      const sections: ResolvedDocSection[] = await Promise.all(
        article.sections.map(async (section) => {
          const rawCodes = section.codes ?? (section.code ? [section.code] : [])
          const [highlightedCodes, resolvedDemo] = await Promise.all([
            rawCodes.length > 0
              ? Promise.all(rawCodes.map((block) => highlightBlock(block)))
              : Promise.resolve(undefined),
            section.demo ? buildCompiledDemo(section.demo) : Promise.resolve(undefined),
          ])

          return {
            id: section.id,
            heading: section.heading,
            ...(section.badge ? { badge: section.badge } : {}),
            paragraphs: section.paragraphs.map(renderInlineMarkdown),
            ...(section.bullets && section.bullets.length > 0
              ? { bullets: section.bullets.map(renderInlineMarkdown) }
              : {}),
            ...(section.tip
              ? {
                  tip: {
                    title: section.tip.title,
                    body: section.tip.body,
                    variant: section.tip.variant ?? 'accent',
                  },
                }
              : {}),
            ...(highlightedCodes ? { codes: highlightedCodes } : {}),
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
