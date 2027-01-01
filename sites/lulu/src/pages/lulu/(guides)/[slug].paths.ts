import { definePaths } from 'vite-plugin-vue-static'
import { buildOrderedPagerList, resolvePagerNeighbors } from '@/data/components.js'
import { compileAllLuluGuideDocs } from '@/data/guides.js'

export default definePaths(async function getLuluGuidePaths({ locale }) {
  const lang = locale === 'en' ? 'en' : 'zh'
  const isEn = lang === 'en'
  const compiledGuides = await compileAllLuluGuideDocs(lang)
  const pagerOrder = buildOrderedPagerList(lang)

  return compiledGuides.map((item) => {
    const guide = item.meta
    const { prev, next } = resolvePagerNeighbors(pagerOrder, guide.slug)
    const metaTitle = isEn
      ? `${guide.title} · LuLu UI · Vue Static Template`
      : `${guide.title} · LuLu 组件库 · Vue Static Template`

    return {
      params: { slug: guide.slug },
      props: {
        guide,
        guideHtml: item.html,
        toc: item.toc,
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
  })
})
