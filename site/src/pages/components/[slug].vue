<script setup lang="ts">
import '@vue-static-template/lulu/prose.css'
import '@/styles/article.css'
import { href } from 'vite-plugin-vue-static'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import LuToc from '@vue-static-template/lulu/LuToc.vue'
import type { LuPagerLink } from '@vue-static-template/lulu/types'
import DemoSection from '@/components/lulu-docs/DemoSection.vue'
import { handleMdCodeCopyClick } from '@/components/lulu-docs/doc-copy.js'
import ImportBar from '@/components/lulu-docs/ImportBar.vue'
import type { ComponentMeta, DocSectionBlock, LuluGuideMeta, TocItem } from '@/data/lulu/types.js'

interface PagerTarget {
  readonly slug: string
  readonly title: string
}

const {
  kind,
  guide = null,
  guideHtml = '',
  doc = null,
  sections = [],
  toc = [],
  prev = null,
  next = null,
} = defineProps<{
  kind: 'guide' | 'component'
  guide?: LuluGuideMeta | null
  guideHtml?: string
  doc?: ComponentMeta | null
  sections?: readonly DocSectionBlock[]
  toc?: readonly TocItem[]
  prev?: PagerTarget | null
  next?: PagerTarget | null
}>()

const prevLink: LuPagerLink | null = prev
  ? { title: prev.title, href: href('/components/[slug]', { slug: prev.slug }) }
  : null
const nextLink: LuPagerLink | null = next
  ? { title: next.title, href: href('/components/[slug]', { slug: next.slug }) }
  : null

function onProseClick(event: Event) {
  void handleMdCodeCopyClick(event)
}
</script>

<template>
  <div class="doc-page-grid">
    <article class="doc-article" @click="onProseClick">
      <header v-if="kind === 'guide' && guide" class="doc-header">
        <div class="doc-meta-row">
          <LuTag variant="primary" size="sm">{{ guide.group }}</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">@vue-static-template/lulu</LuTag>
        </div>
        <h1 class="doc-h1">{{ guide.title }}</h1>
        <p class="doc-lead">{{ guide.summary }}</p>
      </header>

      <header v-else-if="doc" class="doc-header lulu-doc-header">
        <div class="doc-meta-row">
          <LuTag variant="primary" size="sm">{{ doc.category }}</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">{{ doc.tier }}</LuTag>
        </div>
        <h1 class="doc-h1">
          <span>{{ doc.name }}</span>
          <span class="lulu-title-zh">{{ doc.title }}</span>
        </h1>
        <p class="doc-lead">{{ doc.summary }}</p>
        <ImportBar :name="doc.name" :import-path="doc.importPath" />
      </header>

      <div v-if="kind === 'guide'" class="md-prose" v-html="guideHtml"></div>

      <div v-else-if="doc" class="lulu-doc-body">
        <template v-for="(block, idx) in sections">
          <div
            v-if="block.kind === 'markdown'"
            :key="`md-${idx}`"
            class="md-prose"
            v-html="block.html"
          ></div>
          <DemoSection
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

      <div class="doc-pager-wrap">
        <LuPager
          :prev="prevLink"
          :next="nextLink"
          prev-label="上一篇"
          next-label="下一篇"
          aria-label="组件文档翻页导航"
        />
      </div>
    </article>

    <div class="doc-toc-col">
      <LuToc :items="toc" :activeOffset="104" />
    </div>
  </div>
</template>

<style scoped>
.lulu-doc-header {
  gap: 10px;
  padding-bottom: 18px;
  margin-bottom: 24px;
}

.lulu-doc-header .doc-lead {
  font-size: 15px;
  line-height: 1.6;
}

.lulu-title-zh {
  margin-left: 10px;
  font-size: 0.68em;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
}

.lulu-doc-body {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
  max-width: 100%;
}
</style>
