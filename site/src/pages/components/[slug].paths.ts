import { definePaths } from 'vite-plugin-vue-static'
import {
  compileAllComponentDocs,
  compileAllLuluGuideDocs,
  type ComponentMeta,
  type DocSectionBlock,
  type LuluGuideMeta,
  type TocItem,
} from '@/data/lulu/index.js'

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
  readonly sections: readonly DocSectionBlock[]
  readonly toc: readonly TocItem[]
  readonly metaTitle: string
  readonly metaDescription: string
}

type UnifiedEntry = GuideEntryItem | ComponentEntryItem

export default definePaths(async function getComponentChannelPaths() {
  const [compiledGuides, compiledComponents] = await Promise.all([
    compileAllLuluGuideDocs(),
    compileAllComponentDocs(),
  ])

  const entries: UnifiedEntry[] = [
    ...compiledGuides.map((item): GuideEntryItem => ({
      kind: 'guide',
      slug: item.meta.slug,
      label: item.meta.title,
      guide: item.meta,
      guideHtml: item.html,
      toc: item.toc,
      metaTitle: `${item.meta.title} · LuLu 组件库 · Vue Static Template`,
      metaDescription: item.meta.summary,
    })),
    ...compiledComponents.map((item): ComponentEntryItem => ({
      kind: 'component',
      slug: item.meta.slug,
      label: `${item.meta.name} · ${item.meta.title}`,
      doc: item.meta,
      sections: item.sections,
      toc: item.toc,
      metaTitle: `${item.meta.name} ${item.meta.title} · LuLu 组件库 · Vue Static Template`,
      metaDescription: item.meta.summary,
    })),
  ]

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
        sections: entry.kind === 'component' ? entry.sections : [],
        toc: entry.toc,
        prev,
        next,
      },
      meta: {
        title: entry.metaTitle,
        description: entry.metaDescription,
        lang: 'zh-CN',
        meta: {
          'og:title': entry.metaTitle,
          'og:type': 'article',
        },
      },
    }
  })
})
