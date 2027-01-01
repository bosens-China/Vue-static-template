import { definePaths } from 'vite-plugin-vue-static'
import {
  buildOrderedPagerList,
  compileComponentDocsByCategories,
  resolvePagerNeighbors,
} from '@/data/components.js'
import { enLuluCategoryLabels } from '@/data/en/ui.js'
import { RICH_CATEGORIES } from '@/data/types.js'

export default definePaths(async function getRichComponentPaths({ locale }) {
  const lang = locale === 'en' ? 'en' : 'zh'
  const isEn = lang === 'en'
  const compiled = await compileComponentDocsByCategories(RICH_CATEGORIES, lang)
  const pagerOrder = buildOrderedPagerList(lang)

  return compiled.map((item) => {
    const doc = item.meta
    const categoryLabel = isEn ? (enLuluCategoryLabels[doc.category] ?? doc.category) : doc.category
    const { prev, next } = resolvePagerNeighbors(pagerOrder, doc.slug)
    const metaTitle = isEn
      ? `${doc.name} ${doc.title} · LuLu UI · Vue Static Template`
      : `${doc.name} ${doc.title} · LuLu 组件库 · Vue Static Template`

    return {
      params: { slug: doc.slug },
      props: {
        doc,
        categoryLabel,
        sections: item.sections,
        toc: item.toc,
        prev,
        next,
      },
      meta: {
        title: metaTitle,
        description: doc.summary,
        meta: {
          'og:title': metaTitle,
          'og:type': 'article',
        },
      },
    }
  })
})
