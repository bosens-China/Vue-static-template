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
  type ComponentAlias,
  type ComponentCategory,
  type ComponentCategoryGroup,
  type ComponentMeta,
  type DocSectionBlock,
  type PagerLinkItem,
  type TocItem,
} from './types.js'
import { loadAllLuluGuideMetas } from './guides.js'

export const LULU_COMPONENTS_ROOT = path.resolve(import.meta.dirname, '../content/components')

export const COMPONENT_ALIASES: readonly ComponentAlias[] = [
  {
    name: 'LuTextarea',
    parentSlug: 'lu-input',
    anchor: 'demo-textarea-basic',
    titleZh: '多行文本域（归属 LuInput 文档）',
    titleEn: 'Textarea (documented in LuInput)',
    summaryZh: '多行文本输入控件，支持字数统计、自适应高度与表单校验联动。',
    summaryEn: 'Multiline textarea control with character limit, rows control, and LuForm sync.',
  },
  {
    name: 'LuFormItem',
    parentSlug: 'lu-form',
    anchor: 'luformitem-props',
    titleZh: '表单项包装器（归属 LuForm 文档）',
    titleEn: 'Form Item (documented in LuForm)',
    summaryZh: '0 B JS 表单项布局与校验反馈容器，支持标签对齐、必填标识与错误提示。',
    summaryEn: 'Zero-JS form item layout wrapper with labels, required marks, and error feedback.',
  },
  {
    name: 'LuContainer',
    parentSlug: 'lu-layout',
    anchor: 'demo-container-sizes',
    titleZh: '居中容器（归属 LuLayout 文档）',
    titleEn: 'Container (documented in LuLayout)',
    summaryZh: '0 B JS 居中定宽容器，内置 sm / md / lg / xl / full 五档宽度预设。',
    summaryEn: 'Zero-JS centered max-width wrapper with sm, md, lg, xl, and full presets.',
  },
  {
    name: 'LuDropdown',
    parentSlug: 'lu-drop',
    titleZh: '下拉菜单别名（指向 LuDrop）',
    titleEn: 'Dropdown alias (points to LuDrop)',
    summaryZh: 'LuDrop 的语义化导出别名，支持方向键导航与外部点击关闭。',
    summaryEn:
      'Semantic export alias for LuDrop with keyboard navigation and outside-click dismiss.',
  },
]

const ALIASES_BY_SLUG = new Map<string, string[]>()
for (const alias of COMPONENT_ALIASES) {
  const existing = ALIASES_BY_SLUG.get(alias.parentSlug) ?? []
  existing.push(alias.name)
  ALIASES_BY_SLUG.set(alias.parentSlug, existing)
}

const CATEGORY_RANK = new Map<ComponentCategory, number>(
  CATEGORY_ORDER.map((category, index) => [category, index]),
)

export function parseComponentFrontmatter(
  dir: string,
  rawMarkdown: string,
): { meta: ComponentMeta; body: string } {
  const parsed = matter(rawMarkdown)
  const data = parsed.data as Record<string, unknown>
  const slug = String(data.slug ?? `lu-${dir}`)
  const tier = String(data.tier ?? '纯静态 · 0 B JS')
  const meta: ComponentMeta = {
    dir,
    name: String(data.name ?? ''),
    slug,
    title: String(data.title ?? ''),
    category: (data.category as ComponentCategory) ?? '基础',
    order: Number(data.order ?? 999),
    tier,
    isZeroJs: tier.includes('0 B'),
    importPath: String(data.importPath ?? ''),
    usageCode: String(data.usageCode ?? ''),
    summary: String(data.summary ?? ''),
    aliases: ALIASES_BY_SLUG.get(slug) ?? [],
  }
  return { meta, body: parsed.content }
}

export function loadAllComponentMetas(
  locale: 'zh' | 'en' = 'zh',
  componentsRoot = LULU_COMPONENTS_ROOT,
): ComponentMeta[] {
  const entries = fs.readdirSync(componentsRoot, { withFileTypes: true })
  const list: ComponentMeta[] = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const zhPath = path.join(componentsRoot, entry.name, 'index.md')
    if (!fs.existsSync(zhPath)) continue
    const zhRaw = fs.readFileSync(zhPath, 'utf8')
    const { meta: zhMeta } = parseComponentFrontmatter(entry.name, zhRaw)
    if (locale === 'en') {
      const enPath = path.join(componentsRoot, entry.name, 'index.en.md')
      if (!fs.existsSync(enPath)) {
        throw new Error(
          `[lulu-docs] Missing English component doc "${entry.name}/index.en.md" in ${componentsRoot}`,
        )
      }
      const enRaw = fs.readFileSync(enPath, 'utf8')
      const { meta: enMeta } = parseComponentFrontmatter(entry.name, enRaw)
      list.push({
        ...zhMeta,
        title: enMeta.title,
        tier: enMeta.tier,
        isZeroJs: enMeta.tier.includes('0 B'),
        usageCode: enMeta.usageCode || zhMeta.usageCode,
        summary: enMeta.summary,
      })
    } else {
      list.push(zhMeta)
    }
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

export function buildOrderedPagerList(locale: 'zh' | 'en'): PagerLinkItem[] {
  const guides = loadAllLuluGuideMetas(locale)
  const components = loadAllComponentMetas(locale)
  const list: PagerLinkItem[] = []
  for (const guide of guides) {
    list.push({
      slug: guide.slug,
      title: guide.title,
    })
  }
  for (const comp of components) {
    list.push({
      slug: comp.slug,
      title: `${comp.name} · ${comp.title}`,
    })
  }
  return list
}

export function resolvePagerNeighbors(
  ordered: readonly PagerLinkItem[],
  slug: string,
): { prev: PagerLinkItem | null; next: PagerLinkItem | null } {
  const idx = ordered.findIndex((item) => item.slug === slug)
  if (idx === -1) return { prev: null, next: null }
  return {
    prev: idx > 0 ? ordered[idx - 1]! : null,
    next: idx < ordered.length - 1 ? ordered[idx + 1]! : null,
  }
}

export async function compileComponentDoc(
  dir: string,
  locale: 'zh' | 'en' = 'zh',
  componentsRoot = LULU_COMPONENTS_ROOT,
): Promise<CompiledComponentDoc> {
  const compDir = path.join(componentsRoot, dir)
  const zhPath = path.join(compDir, 'index.md')
  const zhRaw = fs.readFileSync(zhPath, 'utf8')
  const { meta: zhMeta, body: zhBody } = parseComponentFrontmatter(dir, zhRaw)

  let meta: ComponentMeta = zhMeta
  let body = zhBody
  if (locale === 'en') {
    const enPath = path.join(compDir, 'index.en.md')
    if (!fs.existsSync(enPath)) {
      throw new Error(`[lulu-docs] Missing English component doc "${dir}/index.en.md"`)
    }
    const enRaw = fs.readFileSync(enPath, 'utf8')
    const parsedEn = parseComponentFrontmatter(dir, enRaw)
    meta = {
      ...zhMeta,
      title: parsedEn.meta.title,
      tier: parsedEn.meta.tier,
      isZeroJs: parsedEn.meta.tier.includes('0 B'),
      usageCode: parsedEn.meta.usageCode || zhMeta.usageCode,
      summary: parsedEn.meta.summary,
    }
    body = parsedEn.body
  }

  const slugger = createSlugger()
  const toc: TocItem[] = []
  const rawChunks = parseMarkdownWithDemoDirectives(body)

  const sections: DocSectionBlock[] = []
  for (const chunk of rawChunks) {
    if (chunk.kind === 'markdown') {
      const html = await renderMarkdownHtml(chunk.markdown, { slugger, toc, locale })
      sections.push({ kind: 'markdown', html })
    } else {
      const demoFilePath = path.resolve(compDir, chunk.file)
      if (!fs.existsSync(demoFilePath)) {
        const mdFile = locale === 'en' ? 'index.en.md' : 'index.md'
        throw new Error(
          `[lulu-docs] Missing demo file "${chunk.file}" referenced by "${dir}/${mdFile}"`,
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

export async function compileComponentDocsByCategories(
  categories: ReadonlySet<ComponentCategory>,
  locale: 'zh' | 'en' = 'zh',
  componentsRoot = LULU_COMPONENTS_ROOT,
): Promise<CompiledComponentDoc[]> {
  const metas = loadAllComponentMetas(locale, componentsRoot).filter((item) =>
    categories.has(item.category),
  )
  return Promise.all(metas.map((item) => compileComponentDoc(item.dir, locale, componentsRoot)))
}
