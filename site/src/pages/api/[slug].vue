<script setup lang="ts">
import '@/styles/article.css'
import '@/styles/api.css'
import { href, usePage } from 'vite-plugin-vue-static'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import LuTable from '@vue-static-template/lulu/LuTable.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import LuToc from '@vue-static-template/lulu/LuToc.vue'
import type { LuPagerLink, LuTocItem } from '@vue-static-template/lulu/types'

interface ResolvedCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml: string
}

interface ResolvedParamTable {
  heading?: string
  headers: string[]
  rows: string[][]
}

interface ResolvedApiTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'destructive'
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
  tables?: ResolvedParamTable[]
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

const prevLink: LuPagerLink | null = prev
  ? {
      title: prev.title,
      href: prev.slug === '' ? href('/api/') : href('/api/[slug]', { slug: prev.slug }),
    }
  : null
const nextLink: LuPagerLink | null = next
  ? { title: next.title, href: href('/api/[slug]', { slug: next.slug }) }
  : null

const tocItems: readonly LuTocItem[] = article.items.map((item) => ({
  id: item.id,
  title: item.name,
  level: 2,
}))
</script>

<template>
  <div class="api-page-grid">
    <article class="api-article">
      <header class="api-header">
        <div class="api-meta-row">
          <LuTag variant="primary" size="sm">{{ article.group }}</LuTag>
        </div>

        <h1 class="api-h1">{{ article.title }}</h1>
        <p class="doc-lead">{{ article.summary }}</p>

        <code v-if="article.importHint" class="api-import-hint">{{ article.importHint }}</code>
      </header>

      <div class="api-entry-list">
        <section v-for="item in article.items" :id="item.id" class="api-entry">
          <div class="api-entry-head">
            <h2 class="api-symbol-title">
              <span>{{ item.name }}</span>
              <a :href="'#' + item.id" :aria-label="'跳转到 ' + item.name" class="api-anchor">#</a>
            </h2>
            <LuTag v-if="item.badge" size="sm">{{ item.badge }}</LuTag>
          </div>

          <p class="api-entry-summary" v-html="item.summaryHtml"></p>

          <div v-if="item.signature" class="api-block">
            <h3 class="api-subhead">类型</h3>
            <LuCodeBlock
              :title="item.signature.title"
              :lang="item.signature.lang || 'ts'"
              :code="item.signature.content"
              :highlightedHtml="item.signature.highlightedHtml"
            />
            <details v-if="item.relatedTypes" class="api-details-fold">
              <summary>{{ item.relatedTypes.title || '查看相关类型定义' }}</summary>
              <div class="api-details-fold-body">
                <LuCodeBlock
                  :title="item.relatedTypes.title"
                  :lang="item.relatedTypes.lang || 'ts'"
                  :code="item.relatedTypes.content"
                  :highlightedHtml="item.relatedTypes.highlightedHtml"
                />
              </div>
            </details>
          </div>

          <div v-if="item.details" class="api-block">
            <h3 class="api-subhead">详细信息</h3>
            <ul class="doc-bullet-list">
              <li v-for="detail in item.details" class="doc-bullet-item">
                <span class="doc-bullet-dot" aria-hidden="true"></span>
                <span v-html="detail"></span>
              </li>
            </ul>
          </div>

          <div v-if="item.tables" class="api-block">
            <h3 class="api-subhead">参数与选项</h3>
            <div v-for="tbl in item.tables" class="api-table-group">
              <h4 v-if="tbl.heading" class="api-table-group-title">{{ tbl.heading }}</h4>
              <LuTable
                :columns="tbl.headers.map((label, idx) => ({ key: `c${idx}`, label }))"
                striped
              >
                <template #tbody>
                  <tbody>
                    <tr v-for="row in tbl.rows">
                      <td v-for="cell in row" v-html="cell"></td>
                    </tr>
                  </tbody>
                </template>
              </LuTable>
            </div>
          </div>

          <div v-if="item.examples" class="api-block">
            <h3 class="api-subhead">示例</h3>
            <LuCodeBlock
              v-for="block in item.examples"
              :key="block.title"
              :title="block.title"
              :lang="block.lang"
              :code="block.content"
              :highlightedHtml="block.highlightedHtml"
            />
          </div>

          <LuAlert
            v-if="item.tip"
            :variant="
              item.tip.variant === 'destructive'
                ? 'danger'
                : item.tip.variant === 'accent'
                  ? 'success'
                  : 'info'
            "
            :title="item.tip.title"
          >
            <span v-html="item.tip.bodyHtml"></span>
          </LuAlert>

          <div v-if="item.seeAlso" class="api-block">
            <h3 class="api-subhead">参考</h3>
            <ul class="api-see-also">
              <li v-for="link in item.seeAlso">
                <a :href="page.rootPrefix + link.path">{{ link.label }}</a>
              </li>
            </ul>
          </div>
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
