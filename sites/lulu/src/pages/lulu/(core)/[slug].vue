<script setup lang="ts">
import '@/styles/article.css'
import { href, usePage } from 'vite-plugin-vue-static'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import CoreDemoSection from '@/components/demos/CoreDemoSection.vue'
import ComponentPageHeader from '@/components/shell/ComponentPageHeader.vue'
import DocToc from '@/components/shell/DocToc.vue'
import { enLuluUi, zhLuluUi } from '@/data/en/ui.js'
import type { ComponentMeta, DocSectionBlock, PagerLinkItem, TocItem } from '@/data/types.js'

const {
  doc,
  categoryLabel = '',
  sections = [],
  toc = [],
  prev = null,
  next = null,
} = defineProps<{
  doc: ComponentMeta
  categoryLabel?: string
  sections?: readonly DocSectionBlock[]
  toc?: readonly TocItem[]
  prev?: PagerLinkItem | null
  next?: PagerLinkItem | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi
const markdownHref = isEn
  ? `${page.rootPrefix}en/lulu/${doc.slug}.md`
  : `${page.rootPrefix}lulu/${doc.slug}.md`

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
      <ComponentPageHeader :doc="doc" :category-label="categoryLabel" />

      <div class="lulu-doc-body">
        <template v-for="(block, idx) in sections">
          <div
            v-if="block.kind === 'markdown'"
            :key="`md-${idx}`"
            class="md-prose"
            v-html="block.html"
          ></div>
          <CoreDemoSection
            v-else
            :key="`demo-${block.demoId}-${idx}`"
            :category="doc.category"
            :slug="doc.slug"
            :demo-id="block.demoId"
            :anchor-id="block.anchorId"
            :title="block.title"
            :description="block.description"
            :code="block.code"
            :highlighted-html="block.highlightedHtml"
          />
        </template>
      </div>

      <div v-if="prevLink || nextLink" class="lulu-doc-pager">
        <LuPager
          :prev="prevLink"
          :next="nextLink"
          :prev-label="ui.pagerPrev"
          :next-label="ui.pagerNext"
          :aria-label="isEn ? 'Component documentation pagination' : '组件文档翻页导航'"
        />
      </div>
    </article>

    <DocToc :toc="toc" :markdown-href="markdownHref" />
  </div>
</template>
