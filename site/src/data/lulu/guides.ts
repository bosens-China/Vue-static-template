import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { createSlugger, renderMarkdownHtml } from './markdown.js'
import type { CompiledLuluGuideDoc, LuluGuideMeta, TocItem } from './types.js'

export const LULU_GUIDES_ROOT = path.resolve(import.meta.dirname, '../../content/lulu/guides')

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

export function loadAllLuluGuideMetas(guidesRoot = LULU_GUIDES_ROOT): LuluGuideMeta[] {
  const entries = fs.readdirSync(guidesRoot, { withFileTypes: true })
  const list: LuluGuideMeta[] = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) {
      continue
    }
    const raw = fs.readFileSync(path.join(guidesRoot, entry.name), 'utf8')
    const { meta } = parseGuideFrontmatter(entry.name, raw)
    list.push(meta)
  }
  return list.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
}

export async function compileLuluGuideDoc(
  slug: string,
  guidesRoot = LULU_GUIDES_ROOT,
): Promise<CompiledLuluGuideDoc> {
  const metas = loadAllLuluGuideMetas(guidesRoot)
  const target = metas.find((item) => item.slug === slug)
  if (!target) {
    throw new Error(`[lulu-guides] Guide "${slug}" not found in ${guidesRoot}`)
  }
  const raw = fs.readFileSync(path.join(guidesRoot, target.file), 'utf8')
  const { meta, body } = parseGuideFrontmatter(target.file, raw)
  const slugger = createSlugger()
  const toc: TocItem[] = []
  const html = await renderMarkdownHtml(body, { slugger, toc })
  return { meta, html, toc }
}

export async function compileAllLuluGuideDocs(
  guidesRoot = LULU_GUIDES_ROOT,
): Promise<CompiledLuluGuideDoc[]> {
  const metas = loadAllLuluGuideMetas(guidesRoot)
  return Promise.all(metas.map((item) => compileLuluGuideDoc(item.slug, guidesRoot)))
}
