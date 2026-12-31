import { definePaths } from 'vite-plugin-vue-static'
import { buildOrderedPagerList, resolvePagerNeighbors } from '@/data/components.js'
import { compileAllLuluGuideDocs } from '@/data/guides.js'
import { createSlugger, renderMarkdownHtml } from '@/data/markdown.js'
import { enLuluGuides } from '@/data/en/guides.js'
import type { LuluGuideMeta, TocItem } from '@/data/types.js'

export default definePaths(async function getLuluGuidePaths({ locale }) {
  const lang = locale === 'en' ? 'en' : 'zh'
  const isEn = lang === 'en'
  const compiledGuides = await compileAllLuluGuideDocs()
  const pagerOrder = buildOrderedPagerList(lang)

  return Promise.all(
    compiledGuides.map(async (item) => {
      const en = isEn ? enLuluGuides[item.meta.slug] : undefined
      let guide: LuluGuideMeta = item.meta
      let guideHtml = item.html
      let toc: readonly TocItem[] = item.toc

      if (en) {
        const slugger = createSlugger()
        const enToc: TocItem[] = []
        guideHtml = await renderMarkdownHtml(en.markdownBody, {
          slugger,
          toc: enToc,
          locale: 'en',
        })
        guide = {
          ...item.meta,
          title: en.title,
          group: en.group,
          summary: en.summary,
        }
        toc = enToc
      }

      const { prev, next } = resolvePagerNeighbors(pagerOrder, guide.slug)
      const metaTitle = isEn
        ? `${guide.title} · LuLu UI · Vue Static Template`
        : `${guide.title} · LuLu 组件库 · Vue Static Template`

      return {
        params: { slug: guide.slug },
        props: {
          guide,
          guideHtml,
          toc,
          prev,
          next,
        },
        meta: {
          title: metaTitle,
          description: guide.summary,
          meta: {
            'og:title': metaTitle,
            'og:type': 'article',
          },
        },
      }
    }),
  )
})
