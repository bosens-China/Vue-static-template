<script setup lang="ts">
import '@/styles/article.css'
import { href, usePage } from 'vite-plugin-vue-static'
import CodeBlock from '@/components/doc/CodeBlock.vue'
import DocPager from '@/components/doc/DocPager.vue'
import DocTable from '@/components/doc/DocTable.vue'
import TipBox from '@/components/doc/TipBox.vue'
import TocAside from '@/components/doc/TocAside.vue'
import type { ResolvedEditorialTable } from '@/components/doc/table-mode'
import { enApiUi } from '@/i18n/api-en'
import { getFrameworkUi } from '@/i18n/ui'

interface ResolvedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedApiTable extends ResolvedEditorialTable {
  heading?: string
}

interface ResolvedApiTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'warning' | 'destructive'
}

interface ResolvedApiLink {
  label: string
  path: string
}

interface ResolvedApiItem {
  id: string
  name: string
  badge?: string
  summaryHtml: string
  signature?: ResolvedCodeBlock
  relatedTypes?: ResolvedCodeBlock
  details?: string[]
  tables?: ResolvedApiTable[]
  examples?: ResolvedCodeBlock[]
  tip?: ResolvedApiTip
  seeAlso?: ResolvedApiLink[]
}

interface ResolvedApiPage {
  slug: string
  group: string
  title: string
  summary: string
  importHint?: string
  items: ResolvedApiItem[]
}

interface ApiPagerTarget {
  title: string
  slug: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: ResolvedApiPage
  prev?: ApiPagerTarget | null
  next?: ApiPagerTarget | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = getFrameworkUi(page.locale).docs
const zhFallbackHref = isEn
  ? (page.alternates?.zh ?? `${page.rootPrefix}framework/api/${article.slug}.html`)
  : ''
const prevHref = prev
  ? prev.slug === ''
    ? href('/framework/api/')
    : href('/framework/api/[slug]', { slug: prev.slug })
  : ''
const nextHref = next ? href('/framework/api/[slug]', { slug: next.slug }) : ''
const markdownHref = `${page.rootPrefix}framework/api/${article.slug}.md`
const tocItems = article.items.map((item) => ({ id: item.id, label: item.name }))
</script>

<template>
  <div class="fw-doc-grid">
    <article class="fw-article">
      <header class="fw-art-head">
        <p class="fw-cat">{{ article.group }}</p>
        <h1 class="fw-h1">{{ article.title }}</h1>
        <p class="fw-lead">{{ article.summary }}</p>
        <code v-if="article.importHint" class="fw-import-hint">{{ article.importHint }}</code>
      </header>

      <TipBox v-if="isEn" :title="enApiUi.zhBodyNoticeTitle" variant="default">
        <span>{{ enApiUi.zhBodyNoticeBody }} </span>
        <a :href="zhFallbackHref" class="fw-inline-link">{{ enApiUi.zhBodyLinkLabel }}</a>
      </TipBox>

      <div>
        <section v-for="item in article.items" :id="item.id" class="fw-section">
          <div class="fw-sec-head">
            <h2 class="fw-h2 is-symbol">
              <span>{{ item.name }}</span>
              <a
                :href="'#' + item.id"
                :aria-label="(isEn ? enApiUi.jumpToPrefix : '跳转到 ') + item.name"
                class="fw-anchor"
              >
                #
              </a>
            </h2>
            <span v-if="item.badge" class="fw-symbol-tag">{{ item.badge }}</span>
          </div>

          <p class="fw-p" v-html="item.summaryHtml"></p>

          <div v-if="item.signature">
            <h3 class="fw-subhead">{{ isEn ? enApiUi.sectionType : '类型' }}</h3>
            <CodeBlock
              :lang="item.signature.lang || 'ts'"
              :title="item.signature.title"
              :content="item.signature.content"
              :highlightedHtml="item.signature.highlightedHtml"
              :copyLabel="ui.copy"
              :copiedLabel="ui.copied"
            />
            <details v-if="item.relatedTypes" class="fw-details">
              <summary>
                <svg
                  class="fw-svg fw-details-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
                <span>{{
                  item.relatedTypes.title || (isEn ? enApiUi.viewRelatedTypes : '查看相关类型定义')
                }}</span>
              </summary>
              <div class="fw-details-body">
                <CodeBlock
                  :lang="item.relatedTypes.lang || 'ts'"
                  :title="item.relatedTypes.title"
                  :content="item.relatedTypes.content"
                  :highlightedHtml="item.relatedTypes.highlightedHtml"
                  :copyLabel="ui.copy"
                  :copiedLabel="ui.copied"
                />
              </div>
            </details>
          </div>

          <div v-if="item.details">
            <h3 class="fw-subhead">{{ isEn ? enApiUi.sectionDetails : '详细信息' }}</h3>
            <ul class="fw-list">
              <li v-for="detail in item.details" v-html="detail"></li>
            </ul>
          </div>

          <div v-if="item.tables">
            <h3 class="fw-subhead">{{ isEn ? enApiUi.sectionParams : '参数与选项' }}</h3>
            <div v-for="tbl in item.tables" class="fw-table-group">
              <h4 v-if="tbl.heading" class="fw-table-group-head">{{ tbl.heading }}</h4>
              <DocTable :table="tbl" />
            </div>
          </div>

          <div v-if="item.examples">
            <h3 class="fw-subhead">{{ isEn ? enApiUi.sectionExamples : '示例' }}</h3>
            <CodeBlock
              v-for="(block, idx) in item.examples"
              :key="`${block.title}-${idx}`"
              :lang="block.lang"
              :title="block.title"
              :content="block.content"
              :highlightedHtml="block.highlightedHtml"
              :copyLabel="ui.copy"
              :copiedLabel="ui.copied"
            />
          </div>

          <TipBox
            v-if="item.tip"
            :title="item.tip.title"
            :bodyHtml="item.tip.bodyHtml"
            :variant="item.tip.variant"
          />

          <div v-if="item.seeAlso">
            <h3 class="fw-subhead">{{ isEn ? enApiUi.sectionSeeAlso : '参考' }}</h3>
            <ul class="fw-see-also">
              <li v-for="link in item.seeAlso">
                <a :href="page.rootPrefix + link.path">{{ link.label }}</a>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <DocPager
        :prevTitle="prev?.title"
        :prevHref="prevHref"
        :nextTitle="next?.title"
        :nextHref="nextHref"
        :prevLabel="isEn ? enApiUi.pagerPrev : '上一篇'"
        :nextLabel="isEn ? enApiUi.pagerNext : '下一篇'"
        :ariaLabel="isEn ? 'API pagination' : 'API 文档翻页导航'"
      />
    </article>

    <TocAside
      :items="tocItems"
      :title="ui.tocTitle"
      :markdownHref="markdownHref"
      :markdownLabel="ui.viewMarkdown"
      :backToTopLabel="ui.backToTop"
    />
  </div>
</template>
