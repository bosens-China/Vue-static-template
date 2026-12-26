import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import {
  createSlugger,
  highlightVueCode,
  parseMarkdownWithDemoDirectives,
  renderMarkdownHtml,
} from './markdown.js'
import {
  CATEGORY_ORDER,
  type CompiledComponentDoc,
  type ComponentCategory,
  type ComponentCategoryGroup,
  type ComponentMeta,
  type DocSectionBlock,
  type TocItem,
} from './types.js'

export const LULU_COMPONENTS_ROOT = path.resolve(
  import.meta.dirname,
  '../../content/lulu/components',
)

const CATEGORY_RANK = new Map<ComponentCategory, number>(
  CATEGORY_ORDER.map((category, index) => [category, index]),
)

export function parseComponentFrontmatter(
  dir: string,
  rawMarkdown: string,
): { meta: ComponentMeta; body: string } {
  const parsed = matter(rawMarkdown)
  const data = parsed.data as Record<string, unknown>
  const meta: ComponentMeta = {
    dir,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? `lu-${dir}`),
    title: String(data.title ?? ''),
    category: (data.category as ComponentCategory) ?? '基础',
    order: Number(data.order ?? 999),
    tier: String(data.tier ?? '纯静态 · 0 B JS'),
    importPath: String(data.importPath ?? ''),
    usageCode: String(data.usageCode ?? ''),
    summary: String(data.summary ?? ''),
  }
  return { meta, body: parsed.content }
}

export function loadAllComponentMetas(componentsRoot = LULU_COMPONENTS_ROOT): ComponentMeta[] {
  const entries = fs.readdirSync(componentsRoot, { withFileTypes: true })
  const list: ComponentMeta[] = []
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue
    }
    const mdPath = path.join(componentsRoot, entry.name, 'index.md')
    if (!fs.existsSync(mdPath)) {
      continue
    }
    const raw = fs.readFileSync(mdPath, 'utf8')
    const { meta } = parseComponentFrontmatter(entry.name, raw)
    list.push(meta)
  }
  return list.sort((a, b) => {
    const catDiff = (CATEGORY_RANK.get(a.category) ?? 999) - (CATEGORY_RANK.get(b.category) ?? 999)
    return catDiff || a.order - b.order || a.slug.localeCompare(b.slug)
  })
}

export function groupComponentsByCategory(
  metas: readonly ComponentMeta[] = loadAllComponentMetas(),
): ComponentCategoryGroup[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: metas.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0)
}

export function getComponentMetaBySlug(
  slug: string,
  componentsRoot = LULU_COMPONENTS_ROOT,
): ComponentMeta | null {
  return loadAllComponentMetas(componentsRoot).find((item) => item.slug === slug) ?? null
}

export async function compileComponentDoc(
  dir: string,
  componentsRoot = LULU_COMPONENTS_ROOT,
): Promise<CompiledComponentDoc> {
  const compDir = path.join(componentsRoot, dir)
  const mdPath = path.join(compDir, 'index.md')
  const raw = fs.readFileSync(mdPath, 'utf8')
  const { meta, body } = parseComponentFrontmatter(dir, raw)
  const slugger = createSlugger()
  const toc: TocItem[] = []
  const rawChunks = parseMarkdownWithDemoDirectives(body)

  const sections: DocSectionBlock[] = []
  for (const chunk of rawChunks) {
    if (chunk.kind === 'markdown') {
      const html = await renderMarkdownHtml(chunk.markdown, { slugger, toc })
      sections.push({ kind: 'markdown', html })
    } else {
      const demoFilePath = path.resolve(compDir, chunk.file)
      if (!fs.existsSync(demoFilePath)) {
        throw new Error(
          `[lulu-docs] Missing demo file "${chunk.file}" referenced by "${dir}/index.md"`,
        )
      }
      const code = fs.readFileSync(demoFilePath, 'utf8').trimEnd()
      const highlightedHtml = await highlightVueCode(code)
      const anchorId = slugger(`demo-${chunk.demoId}`, `demo-${chunk.demoId}`)
      toc.push({
        id: anchorId,
        title: chunk.title,
        level: 3,
      })
      sections.push({
        kind: 'demo',
        demoId: chunk.demoId,
        anchorId,
        title: chunk.title,
        description: chunk.description,
        file: chunk.file,
        code,
        highlightedHtml,
      })
    }
  }

  return { meta, sections, toc }
}

export async function compileComponentDocBySlug(
  slug: string,
  componentsRoot = LULU_COMPONENTS_ROOT,
): Promise<CompiledComponentDoc> {
  const target = getComponentMetaBySlug(slug, componentsRoot)
  if (!target) {
    throw new Error(`[lulu-docs] Component "${slug}" not found in ${componentsRoot}`)
  }
  return compileComponentDoc(target.dir, componentsRoot)
}

export async function compileAllComponentDocs(
  componentsRoot = LULU_COMPONENTS_ROOT,
): Promise<CompiledComponentDoc[]> {
  const metas = loadAllComponentMetas(componentsRoot)
  return Promise.all(metas.map((item) => compileComponentDoc(item.dir, componentsRoot)))
}
