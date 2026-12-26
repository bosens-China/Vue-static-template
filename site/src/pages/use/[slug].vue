<script setup lang="ts">
import '@/styles/article.css'
import { href } from 'vite-plugin-vue-static'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import LuTable from '@vue-static-template/lulu/LuTable.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import LuToc from '@vue-static-template/lulu/LuToc.vue'
import type { LuPagerLink, LuTocItem } from '@vue-static-template/lulu/types'
import UseStoreLiveDemo from '@/components/demos/UseStoreLiveDemo.vue'

interface UseCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml?: string
}

interface UseTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'destructive'
}

interface UseSection {
  id: string
  heading: string
  badge?: string
  signature?: UseCodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: { headers: string[]; rows: string[][] }
  codes?: UseCodeBlock[]
  tip?: UseTip
}

interface UseDoc {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: UseSection[]
}

interface UsePagerTarget {
  title: string
  slug: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: UseDoc
  prev?: UsePagerTarget | null
  next?: UsePagerTarget | null
}>()

const prevLink: LuPagerLink | null = prev
  ? { title: prev.title, href: href('/use/[slug]', { slug: prev.slug }) }
  : null
const nextLink: LuPagerLink | null = next
  ? { title: next.title, href: href('/use/[slug]', { slug: next.slug }) }
  : null

const sectionCountLabel = `${article.sections.length} 个主题小节`
const tocItems: readonly LuTocItem[] = article.sections.map((section) => ({
  id: section.id,
  title: section.heading,
  level: 2,
}))
</script>

<template>
  <div class="api-page-grid">
    <article class="api-article">
      <header class="api-header">
        <div class="api-meta-row">
          <LuTag variant="primary" size="sm">{{ article.group }}</LuTag>
          <LuTag variant="default" appearance="outline" size="sm" icon="zap">
            {{ sectionCountLabel }}
          </LuTag>
        </div>

        <h1 class="api-h1">{{ article.title }}</h1>
        <p class="doc-lead">{{ article.summary }}</p>
      </header>

      <UseStoreLiveDemo v-if="article.slug === 'store'" />

      <div class="api-sections">
        <section v-for="section in article.sections" :id="section.id" class="api-section">
          <div class="api-heading-row">
            <h2 class="api-heading">
              <span>{{ section.heading }}</span>
              <a
                :href="'#' + section.id"
                :aria-label="'跳转到 ' + section.heading"
                class="api-anchor"
              >
                #
              </a>
            </h2>
            <LuTag v-if="section.badge" size="sm">{{ section.badge }}</LuTag>
          </div>

          <LuCodeBlock
            v-if="section.signature"
            label="类型签名"
            :title="section.signature.title"
            :lang="section.signature.lang || 'ts'"
            :code="section.signature.content"
            :highlightedHtml="section.signature.highlightedHtml ?? ''"
          />

          <div v-if="section.paragraphs.length > 0" class="api-stack-sm">
            <p v-for="paragraph in section.paragraphs" class="doc-body-text" v-html="paragraph"></p>
          </div>

          <ul v-if="section.bullets" class="doc-bullet-list">
            <li v-for="item in section.bullets" class="doc-bullet-item">
              <span class="doc-bullet-dot" aria-hidden="true"></span>
              <span v-html="item"></span>
            </li>
          </ul>

          <LuTable
            v-if="section.table"
            :columns="section.table.headers.map((label, idx) => ({ key: `c${idx}`, label }))"
            striped
          >
            <template #tbody>
              <tbody>
                <tr v-for="row in section.table.rows">
                  <td v-for="cell in row" v-html="cell"></td>
                </tr>
              </tbody>
            </template>
          </LuTable>

          <LuCodeBlock
            v-for="block in section.codes"
            :key="block.title"
            :title="block.title"
            :lang="block.lang"
            :code="block.content"
            :highlightedHtml="block.highlightedHtml ?? ''"
          />

          <LuAlert
            v-if="section.tip"
            :variant="
              section.tip.variant === 'destructive'
                ? 'danger'
                : section.tip.variant === 'accent'
                  ? 'success'
                  : 'info'
            "
            :title="section.tip.title"
          >
            <span v-html="section.tip.bodyHtml"></span>
          </LuAlert>
        </section>
      </div>

      <div class="api-pager-wrap">
        <LuPager :prev="prevLink" :next="nextLink" />
      </div>
    </article>

    <div class="api-toc-col">
      <LuToc :items="tocItems" :activeOffset="104" />
    </div>
  </div>
</template>
