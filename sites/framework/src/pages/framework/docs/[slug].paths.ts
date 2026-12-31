import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { compilePage, type StaticDataResolver } from '@vue-static-template/core'
import { definePaths } from 'vite-plugin-vue-static'
import { resolveEditorialTable, type ResolvedEditorialTable } from '@/components/doc/table-mode'
import type { DocCodeBlock, DocDemoConfig, DocEntry } from '@/data/doc-types'
import { docArticles } from '@/data/docs'
import { enDocArticles, TRANSLATED_DOC_SLUGS } from '@/i18n/docs-en'
import {
  buildDistFilesFromPage,
  buildDistTreeNodes,
  formatDistSummary,
  type DistOutputFile,
  type DistTreeNode,
} from '@/playground/dist-tree'
import { highlightCode } from '@/utils/highlight'
import { renderInlineMarkdown, type InlineMarkdownOptions } from '@/utils/markdown-inline'

interface HighlightedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedDocTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'warning' | 'destructive'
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
  bullets?: string[]
  tip?: ResolvedDocTip
  codes?: HighlightedCodeBlock[]
  table?: ResolvedEditorialTable
  demo?: CompiledDocDemo
}

const siteSrcRoot = path.resolve(import.meta.dirname, '../../..')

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
    title: block.title ?? '',
    content: block.content,
    highlightedHtml,
  }
}

async function buildCompiledDemo(demo: DocDemoConfig, isEn: boolean): Promise<CompiledDocDemo> {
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
    lang: isEn ? 'en-US' : 'zh-CN',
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
    distSummary: formatDistSummary(outputFiles, isEn),
  }
}

export default definePaths(async ({ locale }) => {
  const isEn = locale === 'en'
  const articles: DocEntry[] = isEn ? enDocArticles : docArticles
  const mdOptions: InlineMarkdownOptions | undefined = isEn
    ? {
        rewriteHref(rawHref) {
          if (rawHref === '../llms.txt') return '../../../framework/llms.txt'
          if (rawHref === '../llms-full.txt') return '../../../framework/llms-full.txt'
          return rawHref
        },
      }
    : undefined

  const resolvedArticles = await Promise.all(
    articles.map(async (article) => {
      const sections: ResolvedDocSection[] = await Promise.all(
        article.sections.map(async (section) => {
          const rawCodes = section.codes ?? (section.code ? [section.code] : [])
          const [highlightedCodes, resolvedDemo] = await Promise.all([
            rawCodes.length > 0
              ? Promise.all(rawCodes.map((block) => highlightBlock(block)))
              : Promise.resolve(undefined),
            section.demo ? buildCompiledDemo(section.demo, isEn) : Promise.resolve(undefined),
          ])

          return {
            id: section.id,
            heading: section.heading,
            ...(section.badge ? { badge: section.badge } : {}),
            paragraphs: section.paragraphs.map((p) => renderInlineMarkdown(p, mdOptions)),
            ...(section.bullets && section.bullets.length > 0
              ? { bullets: section.bullets.map((b) => renderInlineMarkdown(b, mdOptions)) }
              : {}),
            ...(section.tip
              ? {
                  tip: {
                    title: section.tip.title,
                    bodyHtml: renderInlineMarkdown(section.tip.body, mdOptions),
                    variant: section.tip.variant ?? 'accent',
                  },
                }
              : {}),
            ...(highlightedCodes ? { codes: highlightedCodes } : {}),
            ...(section.table ? { table: resolveEditorialTable(section.table, mdOptions) } : {}),
            ...(resolvedDemo ? { demo: resolvedDemo } : {}),
          }
        }),
      )
      return {
        ...article,
        isZhFallback: isEn && !TRANSLATED_DOC_SLUGS.has(article.slug),
        sections,
      }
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
        meta: {
          'og:title': `${article.title} · Vue Static Template`,
          'og:type': 'article',
        },
      },
    }
  })
})
