import { definePaths } from 'vite-plugin-vue-static'
import {
  compileAllComponentDocs,
  compileAllLuluGuideDocs,
  createSlugger,
  renderMarkdownHtml,
  type ComponentMeta,
  type DocSectionBlock,
  type LuluGuideMeta,
  type TocItem,
} from '@/data/lulu/index.js'
import { enLuluCategoryLabels, enLuluComponentMeta, enLuluGuides } from '@/i18n/en'

interface PagerTarget {
  readonly slug: string
  readonly title: string
}

interface GuideEntryItem {
  readonly kind: 'guide'
  readonly slug: string
  readonly label: string
  readonly guide: LuluGuideMeta
  readonly guideHtml: string
  readonly toc: readonly TocItem[]
  readonly metaTitle: string
  readonly metaDescription: string
}

interface ComponentEntryItem {
  readonly kind: 'component'
  readonly slug: string
  readonly label: string
  readonly doc: ComponentMeta
  readonly categoryLabel: string
  readonly sections: readonly DocSectionBlock[]
  readonly toc: readonly TocItem[]
  readonly metaTitle: string
  readonly metaDescription: string
}

type UnifiedEntry = GuideEntryItem | ComponentEntryItem

export default definePaths(async function getComponentChannelPaths({ locale }) {
  const isEn = locale === 'en'
  const [compiledGuides, compiledComponents] = await Promise.all([
    compileAllLuluGuideDocs(),
    compileAllComponentDocs(),
  ])

  const guideEntries: GuideEntryItem[] = await Promise.all(
    compiledGuides.map(async (item): Promise<GuideEntryItem> => {
      const en = isEn ? enLuluGuides[item.meta.slug] : undefined
      if (en) {
        const slugger = createSlugger()
        const toc: TocItem[] = []
        const html = await renderMarkdownHtml(en.markdownBody, { slugger, toc, locale: 'en' })
        const guide: LuluGuideMeta = {
          ...item.meta,
          title: en.title,
          group: en.group,
          summary: en.summary,
        }
        return {
          kind: 'guide',
          slug: item.meta.slug,
          label: en.title,
          guide,
          guideHtml: html,
          toc,
          metaTitle: `${en.title} · LuLu UI · Vue Static Template`,
          metaDescription: en.summary,
        }
      }
      return {
        kind: 'guide',
        slug: item.meta.slug,
        label: item.meta.title,
        guide: item.meta,
        guideHtml: item.html,
        toc: item.toc,
        metaTitle: `${item.meta.title} · LuLu 组件库 · Vue Static Template`,
        metaDescription: item.meta.summary,
      }
    }),
  )

  const componentEntries: ComponentEntryItem[] = compiledComponents.map(
    (item): ComponentEntryItem => {
      const en = isEn ? enLuluComponentMeta[item.meta.slug] : undefined
      const categoryLabel = isEn
        ? (enLuluCategoryLabels[item.meta.category] ?? item.meta.category)
        : item.meta.category
      // Keep raw Chinese `doc.category` for DemoSection dispatch; pass `categoryLabel` for display.
      const doc: ComponentMeta = en
        ? {
            ...item.meta,
            title: en.title,
            summary: en.summary,
            tier: en.tierLabel,
          }
        : item.meta
      const label = `${doc.name} · ${doc.title}`
      return {
        kind: 'component',
        slug: doc.slug,
        label,
        doc,
        categoryLabel,
        sections: item.sections,
        toc: item.toc,
        metaTitle: isEn
          ? `${doc.name} ${doc.title} · LuLu UI · Vue Static Template`
          : `${doc.name} ${doc.title} · LuLu 组件库 · Vue Static Template`,
        metaDescription: doc.summary,
      }
    },
  )

  const entries: UnifiedEntry[] = [...guideEntries, ...componentEntries]

  return entries.map((entry, index) => {
    const prevEntry = index > 0 ? entries[index - 1] : null
    const nextEntry = index < entries.length - 1 ? entries[index + 1] : null
    const prev: PagerTarget | null = prevEntry
      ? { slug: prevEntry.slug, title: prevEntry.label }
      : null
    const next: PagerTarget | null = nextEntry
      ? { slug: nextEntry.slug, title: nextEntry.label }
      : null

    return {
      params: { slug: entry.slug },
      props: {
        kind: entry.kind,
        guide: entry.kind === 'guide' ? entry.guide : null,
        guideHtml: entry.kind === 'guide' ? entry.guideHtml : '',
        doc: entry.kind === 'component' ? entry.doc : null,
        categoryLabel: entry.kind === 'component' ? entry.categoryLabel : '',
        sections: entry.kind === 'component' ? entry.sections : [],
        toc: entry.toc,
        prev,
        next,
      },
      meta: {
        title: entry.metaTitle,
        description: entry.metaDescription,
        meta: {
          'og:title': entry.metaTitle,
          'og:type': 'article',
        },
      },
    }
  })
})
