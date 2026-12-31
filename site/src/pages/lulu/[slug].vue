<script setup lang="ts">
import '@/styles/editorial/article.css'
import '@vue-static-template/lulu/prose.css'
import { href, usePage } from 'vite-plugin-vue-static'
import DemoSection from '@/components/lulu-docs/DemoSection.vue'
import { handleMdCodeCopyClick } from '@/components/lulu-docs/doc-copy.js'
import ImportBar from '@/components/lulu-docs/ImportBar.vue'
import type { ComponentMeta, DocSectionBlock, LuluGuideMeta, TocItem } from '@/data/lulu/types.js'
import { enLuluUi } from '@/i18n/en'

interface PagerTarget {
  readonly slug: string
  readonly title: string
}

const {
  kind,
  guide = null,
  guideHtml = '',
  doc = null,
  categoryLabel = '',
  sections = [],
  toc = [],
  prev = null,
  next = null,
} = defineProps<{
  kind: 'guide' | 'component'
  guide?: LuluGuideMeta | null
  guideHtml?: string
  doc?: ComponentMeta | null
  categoryLabel?: string
  sections?: readonly DocSectionBlock[]
  toc?: readonly TocItem[]
  prev?: PagerTarget | null
  next?: PagerTarget | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const currentSlug = guide?.slug ?? doc?.slug ?? ''
const markdownHref = currentSlug ? `${page.rootPrefix}lulu/${currentSlug}.md` : ''
const zhFallbackHref =
  isEn && doc ? (page.alternates?.zh ?? `${page.rootPrefix}lulu/${doc.slug}.html`) : ''

const prevHref = prev ? href('/lulu/[slug]', { slug: prev.slug }) : ''
const nextHref = next ? href('/lulu/[slug]', { slug: next.slug }) : ''

function onProseClick(event: Event) {
  void handleMdCodeCopyClick(event)
}

function handleScrollTop() {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
  const headings = Array.from(
    document.querySelectorAll<HTMLElement>('.ed-article h2[id], .ed-article h3[id]'),
  )
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.ed-toc-link'))
  const setActive = (id: string) => {
    for (const link of tocLinks) {
      link.classList.toggle('is-active', link.dataset.tocId === id)
    }
  }
  if (headings.length > 0 && tocLinks.length > 0) {
    setActive(headings[0]!.id)
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive((entry.target as HTMLElement).id)
            break
          }
        }
      },
      { rootMargin: '-88px 0px -65% 0px' },
    )
    for (const heading of headings) observer.observe(heading)
  }
}
</script>

<template>
  <div class="ed-grid">
    <article class="ed-article lulu-article" @click="onProseClick">
      <header v-if="kind === 'guide' && guide" class="ed-art-head">
        <p class="ed-cat">{{ guide.group }} · @vue-static-template/lulu</p>
        <h1 class="ed-h1">{{ guide.title }}</h1>
        <p class="ed-lead">{{ guide.summary }}</p>
      </header>

      <header v-else-if="doc" class="ed-art-head lulu-doc-header">
        <p class="ed-cat">{{ categoryLabel || doc.category }} · {{ doc.tier }}</p>
        <h1 class="ed-h1">
          <span>{{ doc.name }}</span>
          <span class="lulu-title-sub">{{ doc.title }}</span>
        </h1>
        <p class="ed-lead">{{ doc.summary }}</p>
        <ImportBar :name="doc.name" :import-path="doc.importPath" />
      </header>

      <div v-if="kind === 'guide'" class="md-prose" v-html="guideHtml"></div>

      <div v-else-if="doc" class="lulu-doc-body">
        <aside v-if="isEn" class="ed-tip is-default">
          <div class="ed-tip-head">
            <span class="ed-tip-icon" aria-hidden="true">
              <svg class="ed-svg" width="15" height="15" viewBox="0 0 24 24">
                <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 16v-4M12 8h.01" />
              </svg>
            </span>
            <p class="ed-tip-title">{{ enLuluUi.zhOnlyNoticeTitle }}</p>
          </div>
          <div class="ed-tip-body">
            <span>{{ enLuluUi.zhOnlyNoticeBody }}</span>
            <a :href="zhFallbackHref"> {{ enLuluUi.zhOnlyLinkLabel }}</a>
          </div>
        </aside>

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

      <nav
        v-if="prev || next"
        class="ed-pager"
        :aria-label="isEn ? 'Component documentation pagination' : '组件文档翻页导航'"
      >
        <a v-if="prev" :href="prevHref" class="ed-pager-link">
          <span class="ed-pager-k">← {{ isEn ? enLuluUi.pagerPrev : '上一篇' }}</span>
          <span class="ed-pager-v">{{ prev.title }}</span>
        </a>
        <a v-if="next" :href="nextHref" class="ed-pager-link is-next">
          <span class="ed-pager-k">{{ isEn ? enLuluUi.pagerNext : '下一篇' }} →</span>
          <span class="ed-pager-v">{{ next.title }}</span>
        </a>
      </nav>
    </article>

    <aside class="ed-toc" :aria-label="isEn ? 'On this page' : '本页目录'">
      <div class="ed-toc-title">{{ isEn ? 'On this page' : '本页目录' }}</div>
      <ul v-if="toc.length > 0" class="ed-toc-list">
        <li v-for="item in toc" :key="item.id">
          <a
            :href="'#' + item.id"
            class="ed-toc-link"
            :class="item.level === 3 ? 'is-sub' : undefined"
            :data-toc-id="item.id"
          >
            {{ item.title }}
          </a>
        </li>
      </ul>

      <div class="ed-toc-utils">
        <a v-if="markdownHref" :href="markdownHref" class="ed-toc-util" data-no-prerender>
          <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M16 13H8M16 17H8" />
          </svg>
          <span>{{ isEn ? 'View as Markdown' : '查看 Markdown' }}</span>
        </a>
        <button type="button" class="ed-toc-util" @click="handleScrollTop">
          <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
          <span>{{ isEn ? 'Back to top' : '回到顶部' }}</span>
        </button>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.lulu-article {
  max-width: 820px;
}

.lulu-doc-header {
  padding-bottom: 20px;
  margin-bottom: 28px;
}

.lulu-title-sub {
  margin-left: 10px;
  font-size: 0.68em;
  font-weight: 500;
  color: var(--ink3);
}

.lulu-doc-body {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
  max-width: 100%;
}

.ed-toc-link.is-sub {
  padding-left: 24px;
  font-size: 0.78125rem;
}
</style>
