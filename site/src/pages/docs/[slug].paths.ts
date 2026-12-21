import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { definePaths } from 'vite-plugin-vue-static'
import { compilePage, type StaticDataResolver } from '@vue-static-template/core'
import { highlightCode } from '@/utils/highlight'
import { docArticles } from '@/data/docs'
import type { DocCodeBlock, DocDemoConfig, DocDiagramId, DocEntry, DocTone } from '@/data/doc-types'
import { renderInlineMarkdown, stripInlineMarkdown } from '@/data/llms'
import {
  buildDistFilesFromPage,
  buildDistTreeNodes,
  formatDistSummary,
  type DistOutputFile,
  type DistTreeNode,
} from '@/playground/dist-tree'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedDocTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'destructive'
}

interface ResolvedDocCards {
  columns: 2 | 3
  items: Array<{
    icon: string
    title: string
    badge?: string
    tone?: DocTone
    descriptionHtml: string
    href?: string
    hrefLabel?: string
  }>
}

interface ResolvedDocStep {
  title: string
  badge?: string
  description: string
  descriptionHtml: string
}

interface ResolvedDocCompareColumn {
  title: string
  badge?: string
  tone: 'positive' | 'negative'
  itemsHtml: string[]
}

interface ResolvedDocCompare {
  left: ResolvedDocCompareColumn
  right: ResolvedDocCompareColumn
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

interface ResolvedDocSection {
  id: string
  heading: string
  badge?: string
  paragraphs: string[]
  diagram?: DocDiagramId
  cards?: ResolvedDocCards
  steps?: ResolvedDocStep[]
  compare?: ResolvedDocCompare
  bullets?: string[]
  tip?: ResolvedDocTip
  codes?: HighlightedCodeBlock[]
  table?: { headers: string[]; rows: string[][] }
  demo?: CompiledDocDemo
}

const siteSrcRoot = path.resolve(import.meta.dirname, '../..')
const siteRoot = path.resolve(siteSrcRoot, '..')
const siteRequire = createRequire(path.join(siteRoot, 'package.json'))

const demoResolver: StaticDataResolver = {
  resolveImport(specifier, importer) {
    if (specifier.startsWith('@/')) {
      const target = path.resolve(siteSrcRoot, specifier.slice(2))
      return fs.existsSync(target) ? target : null
    }
    if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(importer), specifier)
      return fs.existsSync(target) ? target : null
    }
    if (specifier.startsWith('@vue-static-template/lulu/')) {
      try {
        return siteRequire.resolve(specifier)
      } catch {
        return null
      }
    }
    return null
  },
  readFile(filePath) {
    return fs.readFileSync(filePath, 'utf-8')
  },
  async loadStaticData(filePath) {
    return (await import(pathToFileURL(filePath).href)) as Record<string, unknown>
  },
}

async function highlightBlock(block: DocCodeBlock): Promise<HighlightedCodeBlock> {
  const highlightedHtml = await highlightCode(block.content, block.lang)
  return {
    lang: block.lang,
    title: block.title ?? '示例',
    content: block.content,
    highlightedHtml,
  }
}

async function buildCompiledDemo(demo: DocDemoConfig): Promise<CompiledDocDemo> {
  const absSourcePath = path.resolve(siteSrcRoot, demo.sourcePath)
  const source = fs.readFileSync(absSourcePath, 'utf-8').trim()
  const sourceName = path.basename(absSourcePath)
  const pageSlug = sourceName
    .replace(/\.vue$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
  const compiled = await compilePage({
    entryFile: absSourcePath,
    pagePrefix: pageSlug,
    resolver: demoResolver,
    props: demo.compileProps,
    format: true,
  })

  const rawFiles = buildDistFilesFromPage({
    title: demo.title,
    html: compiled.html,
    styles: compiled.styles,
    scripts: compiled.scripts,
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

export default definePaths(async () => {
  const articles: DocEntry[] = docArticles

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
            ...(section.diagram ? { diagram: section.diagram } : {}),
            ...(section.cards
              ? {
                  cards: {
                    columns: section.cards.columns ?? 2,
                    items: section.cards.items.map((item) => ({
                      icon: item.icon,
                      title: item.title,
                      ...(item.badge ? { badge: item.badge } : {}),
                      ...(item.tone ? { tone: item.tone } : {}),
                      descriptionHtml: renderInlineMarkdown(item.description),
                      ...(item.href ? { href: item.href } : {}),
                      ...(item.hrefLabel ? { hrefLabel: item.hrefLabel } : {}),
                    })),
                  },
                }
              : {}),
            ...(section.steps && section.steps.length > 0
              ? {
                  steps: section.steps.map((step) => ({
                    title: step.title,
                    ...(step.badge ? { badge: step.badge } : {}),
                    description: stripInlineMarkdown(step.description),
                    descriptionHtml: renderInlineMarkdown(step.description),
                  })),
                }
              : {}),
            ...(section.compare
              ? {
                  compare: {
                    left: {
                      title: section.compare.left.title,
                      ...(section.compare.left.badge ? { badge: section.compare.left.badge } : {}),
                      tone: section.compare.left.tone,
                      itemsHtml: section.compare.left.items.map(renderInlineMarkdown),
                    },
                    right: {
                      title: section.compare.right.title,
                      ...(section.compare.right.badge
                        ? { badge: section.compare.right.badge }
                        : {}),
                      tone: section.compare.right.tone,
                      itemsHtml: section.compare.right.items.map(renderInlineMarkdown),
                    },
                  },
                }
              : {}),
            ...(section.bullets && section.bullets.length > 0
              ? { bullets: section.bullets.map(renderInlineMarkdown) }
              : {}),
            ...(section.tip
              ? {
                  tip: {
                    title: section.tip.title,
                    bodyHtml: renderInlineMarkdown(section.tip.body),
                    variant: section.tip.variant ?? 'accent',
                  },
                }
              : {}),
            ...(highlightedCodes ? { codes: highlightedCodes } : {}),
            ...(section.table
              ? {
                  table: {
                    headers: section.table.headers,
                    rows: section.table.rows.map((row) => row.map(renderInlineMarkdown)),
                  },
                }
              : {}),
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
        prev: prevArticle ? { title: prevArticle.title, slug: prevArticle.slug } : null,
        next: nextArticle ? { title: nextArticle.title, slug: nextArticle.slug } : null,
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
})
