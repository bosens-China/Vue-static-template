<script setup lang="ts">
import '@/styles/article.css'
import { href, usePage } from 'vite-plugin-vue-static'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import DocToc from '@/components/shell/DocToc.vue'
import { enLuluUi, zhLuluUi } from '@/data/en/ui.js'
import type { LuluGuideMeta, PagerLinkItem, TocItem } from '@/data/types.js'

const {
  guide,
  guideHtml,
  toc = [],
  prev = null,
  next = null,
} = defineProps<{
  guide: LuluGuideMeta
  guideHtml: string
  toc?: readonly TocItem[]
  prev?: PagerLinkItem | null
  next?: PagerLinkItem | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi
const markdownHref = isEn
  ? `${page.rootPrefix}en/lulu/${guide.slug}.md`
  : `${page.rootPrefix}lulu/${guide.slug}.md`

const prevLink = prev
  ? { title: prev.title, href: href('/lulu/[slug]', { slug: prev.slug }) }
  : null
const nextLink = next
  ? { title: next.title, href: href('/lulu/[slug]', { slug: next.slug }) }
  : null
</script>

<template>
  <div class="lulu-doc-grid">
    <article class="lulu-doc-article">
      <header class="lulu-doc-header">
        <p class="lulu-doc-eyebrow">{{ guide.group }} · @vue-static-template/lulu</p>
        <h1 class="lulu-doc-h1">{{ guide.title }}</h1>
        <p class="lulu-doc-lead">{{ guide.summary }}</p>
      </header>

      <div class="md-prose" v-html="guideHtml"></div>

      <div v-if="prevLink || nextLink" class="lulu-doc-pager">
        <LuPager
          :prev="prevLink"
          :next="nextLink"
          :prev-label="ui.pagerPrev"
          :next-label="ui.pagerNext"
          :aria-label="isEn ? 'Guide pagination' : '指南翻页导航'"
        />
      </div>
    </article>

    <DocToc :toc="toc" :markdown-href="markdownHref" />
  </div>
</template>
