import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { createSlugger, renderMarkdownHtml } from './markdown.js'
import type { CompiledLuluGuideDoc, LuluGuideMeta, TocItem } from './types.js'

export const LULU_GUIDES_ROOT = path.resolve(import.meta.dirname, '../content/guides')

export function parseGuideFrontmatter(
  file: string,
  rawMarkdown: string,
): { meta: LuluGuideMeta; body: string } {
  const parsed = matter(rawMarkdown)
  const data = parsed.data as Record<string, unknown>
  const slug = String(data.slug ?? file.replace(/\.md$/, ''))
  const meta: LuluGuideMeta = {
    file,
    slug,
    title: String(data.title ?? slug),
    group: String(data.group ?? '使用指南'),
    order: Number(data.order ?? 999),
    summary: String(data.summary ?? ''),
  }
  return { meta, body: parsed.content }
}

export function loadAllLuluGuideMetas(
  locale: 'zh' | 'en' = 'zh',
  guidesRoot = LULU_GUIDES_ROOT,
): LuluGuideMeta[] {
  const entries = fs.readdirSync(guidesRoot, { withFileTypes: true })
  const list: LuluGuideMeta[] = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue
    const zhRaw = fs.readFileSync(path.join(guidesRoot, entry.name), 'utf8')
    const { meta: zhMeta } = parseGuideFrontmatter(entry.name, zhRaw)
    if (locale === 'en') {
      const enPath = path.join(guidesRoot, 'en', entry.name)
      if (!fs.existsSync(enPath)) {
        throw new Error(`[lulu-guides] Missing English guide "${entry.name}" in ${enPath}`)
      }
      const enRaw = fs.readFileSync(enPath, 'utf8')
      const { meta: enMeta } = parseGuideFrontmatter(entry.name, enRaw)
      list.push({
        ...enMeta,
        slug: zhMeta.slug,
        order: zhMeta.order,
      })
    } else {
      list.push(zhMeta)
    }
  }
  return list.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
}

export async function compileLuluGuideDoc(
  slug: string,
  locale: 'zh' | 'en' = 'zh',
  guidesRoot = LULU_GUIDES_ROOT,
): Promise<CompiledLuluGuideDoc> {
  const metas = loadAllLuluGuideMetas(locale, guidesRoot)
  const target = metas.find((item) => item.slug === slug)
  if (!target) {
    throw new Error(`[lulu-guides] Guide "${slug}" not found in ${guidesRoot}`)
  }
  const mdPath =
    locale === 'en' ? path.join(guidesRoot, 'en', target.file) : path.join(guidesRoot, target.file)
  const raw = fs.readFileSync(mdPath, 'utf8')
  const { body } = parseGuideFrontmatter(target.file, raw)
  const slugger = createSlugger()
  const toc: TocItem[] = []
  const html = await renderMarkdownHtml(body, { slugger, toc, locale })
  return { meta: target, html, toc }
}

export async function compileAllLuluGuideDocs(
  locale: 'zh' | 'en' = 'zh',
  guidesRoot = LULU_GUIDES_ROOT,
): Promise<CompiledLuluGuideDoc[]> {
  const metas = loadAllLuluGuideMetas(locale, guidesRoot)
  return Promise.all(metas.map((item) => compileLuluGuideDoc(item.slug, locale, guidesRoot)))
}
