<script setup lang="ts">
import '@/styles/editorial/article.css'
import '@/styles/editorial/defs.css'
import '@/styles/api.css'
import { href, usePage } from 'vite-plugin-vue-static'
import type { ResolvedEditorialTable } from '@/components/editorial/table-mode'
import { enApiUi } from '@/i18n/en'

interface ResolvedCodeBlock {
  lang: string
  title: string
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
const copyLabel = isEn ? 'Copy' : '复制'
const zhFallbackHref = isEn
  ? (page.alternates?.zh ?? `${page.rootPrefix}api/${article.slug}.html`)
  : ''
const prevHref = prev
  ? prev.slug === ''
    ? href('/api/')
    : href('/api/[slug]', { slug: prev.slug })
  : ''
const nextHref = next ? href('/api/[slug]', { slug: next.slug }) : ''
const markdownHref = `${page.rootPrefix}api/${article.slug}.md`

const copyPath = 'M9 9h13v13H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'
const checkPath = 'M20 6 9 17l-5-5'
const tipPaths = {
  destructive: 'M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2ZM12 8v4M12 16h.01',
  warning:
    'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4M12 17h.01',
  default: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 16v-4M12 8h.01',
  accent: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4',
}
const tipClassMap = {
  destructive: 'is-danger',
  warning: 'is-warning',
  default: 'is-default',
  accent: undefined,
}

const copyTimers = new WeakMap<HTMLElement, number>()

async function handleCopyCode(event: Event) {
  const btn = event.currentTarget
  if (!(btn instanceof HTMLElement)) return
  const text = btn.closest('.ed-code')?.querySelector('code')?.textContent ?? ''
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  btn.dataset.copied = 'true'
  const prevTimer = copyTimers.get(btn)
  if (prevTimer !== undefined) window.clearTimeout(prevTimer)
  const timer = window.setTimeout(() => {
    delete btn.dataset.copied
    copyTimers.delete(btn)
  }, 1600)
  copyTimers.set(btn, timer)
}

function handleScrollTop() {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
  const sections = Array.from(document.querySelectorAll<HTMLElement>('.api-entry[id]'))
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.ed-toc-link'))
  const setActive = (id: string) =>
    tocLinks.forEach((l) => l.classList.toggle('is-active', l.dataset.tocId === id))
  if (sections.length > 0 && tocLinks.length > 0) {
    setActive(sections[0]!.id)
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting)
        if (hit) setActive((hit.target as HTMLElement).id)
      },
      { rootMargin: '-88px 0px -65% 0px' },
    )
    sections.forEach((s) => io.observe(s))
  }
}
</script>

<template>
  <div class="ed-grid">
    <article class="ed-article">
      <header class="ed-art-head">
        <p class="ed-cat">{{ article.group }}</p>
        <h1 class="ed-h1">{{ article.title }}</h1>
        <p class="ed-lead">{{ article.summary }}</p>
        <code v-if="article.importHint" class="api-import-hint">{{ article.importHint }}</code>
      </header>

      <aside v-if="isEn" class="ed-tip is-default api-zh-notice">
        <div class="ed-tip-head">
          <span class="ed-tip-icon" aria-hidden="true">
            <svg class="ed-svg" width="15" height="15" viewBox="0 0 24 24">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 16v-4M12 8h.01" />
            </svg>
          </span>
          <p class="ed-tip-title">{{ enApiUi.zhBodyNoticeTitle }}</p>
        </div>
        <div class="ed-tip-body">
          <span>{{ enApiUi.zhBodyNoticeBody }}</span>
          <a :href="zhFallbackHref">{{ enApiUi.zhBodyLinkLabel }}</a>
        </div>
      </aside>

      <div class="api-entry-list">
        <section v-for="item in article.items" :id="item.id" class="api-entry">
          <div class="ed-section-head">
            <h2 class="api-symbol-title">
              <span>{{ item.name }}</span>
              <a
                :href="'#' + item.id"
                :aria-label="(isEn ? enApiUi.jumpToPrefix : '跳转到 ') + item.name"
                class="ed-anchor"
              >
                #
              </a>
            </h2>
            <span v-if="item.badge" class="ed-meta">{{ item.badge }}</span>
          </div>

          <p class="ed-p" v-html="item.summaryHtml"></p>

          <div v-if="item.signature" class="api-block">
            <h3 class="api-subhead">{{ isEn ? enApiUi.sectionType : '类型' }}</h3>
            <div class="ed-code">
              <div class="ed-code-bar">
                <span class="ed-code-lang">{{ item.signature.lang || 'ts' }}</span>
                <button
                  type="button"
                  class="ed-copy-btn"
                  :aria-label="copyLabel"
                  @click="handleCopyCode"
                >
                  <span class="ed-copy-idle">
                    <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                      <path :d="copyPath" />
                    </svg>
                  </span>
                  <span class="ed-copy-ok">
                    <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                      <path :d="checkPath" />
                    </svg>
                  </span>
                </button>
              </div>
              <div class="ed-code-body" v-html="item.signature.highlightedHtml"></div>
            </div>

            <details v-if="item.relatedTypes" class="api-details-fold">
              <summary>
                {{
                  item.relatedTypes.title || (isEn ? enApiUi.viewRelatedTypes : '查看相关类型定义')
                }}
              </summary>
              <div class="api-details-fold-body">
                <div class="ed-code">
                  <div class="ed-code-bar">
                    <span class="ed-code-lang">{{ item.relatedTypes.lang || 'ts' }}</span>
                    <button
                      type="button"
                      class="ed-copy-btn"
                      :aria-label="copyLabel"
                      @click="handleCopyCode"
                    >
                      <span class="ed-copy-idle">
                        <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                          <path :d="copyPath" />
                        </svg>
                      </span>
                      <span class="ed-copy-ok">
                        <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                          <path :d="checkPath" />
                        </svg>
                      </span>
                    </button>
                  </div>
                  <div class="ed-code-body" v-html="item.relatedTypes.highlightedHtml"></div>
                </div>
              </div>
            </details>
          </div>

          <div v-if="item.details" class="api-block">
            <h3 class="api-subhead">{{ isEn ? enApiUi.sectionDetails : '详细信息' }}</h3>
            <ul class="ed-list">
              <li v-for="detail in item.details" v-html="detail"></li>
            </ul>
          </div>

          <div v-if="item.tables" class="api-block">
            <h3 class="api-subhead">{{ isEn ? enApiUi.sectionParams : '参数与选项' }}</h3>
            <div v-for="tbl in item.tables" class="api-table-group">
              <h4 v-if="tbl.heading" class="api-table-group-title">{{ tbl.heading }}</h4>
              <div v-if="tbl.display === 'rows'" class="ed-defs">
                <div v-for="entry in tbl.entries" class="ed-def-row">
                  <div v-if="tbl.rowStyle === 'meta'" class="ed-def-head">
                    <div class="ed-def-term" v-html="entry.termHtml"></div>
                    <div v-if="entry.metaHtml" class="ed-def-meta" v-html="entry.metaHtml"></div>
                  </div>
                  <div
                    v-if="tbl.rowStyle === 'meta' && entry.descHtml"
                    class="ed-def-desc"
                    v-html="entry.descHtml"
                  ></div>
                  <div
                    v-if="tbl.rowStyle === 'kv'"
                    class="ed-def-term"
                    v-html="entry.termHtml"
                  ></div>
                  <dl v-if="tbl.rowStyle === 'kv'" class="ed-def-kv">
                    <div v-for="field in entry.fields" class="ed-def-pair">
                      <dt class="ed-def-k">{{ field.label }}</dt>
                      <dd class="ed-def-v" v-html="field.valueHtml"></dd>
                    </div>
                  </dl>
                </div>
              </div>
              <div v-else class="ed-table-wrap">
                <table class="ed-table">
                  <thead>
                    <tr>
                      <th v-for="header in tbl.headers">{{ header }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in tbl.rows">
                      <td v-for="cell in row" v-html="cell"></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div v-if="item.examples" class="api-block">
            <h3 class="api-subhead">{{ isEn ? enApiUi.sectionExamples : '示例' }}</h3>
            <div v-for="block in item.examples" :key="block.title" class="ed-code">
              <div class="ed-code-bar">
                <span class="ed-code-lang">{{ block.lang }}</span>
                <button
                  type="button"
                  class="ed-copy-btn"
                  :aria-label="copyLabel"
                  @click="handleCopyCode"
                >
                  <span class="ed-copy-idle">
                    <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                      <path :d="copyPath" />
                    </svg>
                  </span>
                  <span class="ed-copy-ok">
                    <svg class="ed-svg" width="14" height="14" viewBox="0 0 24 24">
                      <path :d="checkPath" />
                    </svg>
                  </span>
                </button>
              </div>
              <div class="ed-code-body" v-html="block.highlightedHtml"></div>
            </div>
          </div>

          <aside v-if="item.tip" class="ed-tip" :class="tipClassMap[item.tip.variant]">
            <div class="ed-tip-head">
              <span class="ed-tip-icon" aria-hidden="true">
                <svg class="ed-svg" width="15" height="15" viewBox="0 0 24 24">
                  <path :d="tipPaths[item.tip.variant]" />
                </svg>
              </span>
              <p class="ed-tip-title">{{ item.tip.title }}</p>
            </div>
            <div class="ed-tip-body" v-html="item.tip.bodyHtml"></div>
          </aside>

          <div v-if="item.seeAlso" class="api-block">
            <h3 class="api-subhead">{{ isEn ? enApiUi.sectionSeeAlso : '参考' }}</h3>
            <ul class="api-see-also">
              <li v-for="link in item.seeAlso">
                <a :href="page.rootPrefix + link.path">{{ link.label }}</a>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <nav
        v-if="prev || next"
        class="ed-pager"
        :aria-label="isEn ? 'API pagination' : 'API 文档翻页导航'"
      >
        <a v-if="prev" :href="prevHref" class="ed-pager-link">
          <span class="ed-pager-k">← {{ isEn ? enApiUi.pagerPrev : '上一篇' }}</span>
          <span class="ed-pager-v">{{ prev.title }}</span>
        </a>
        <a v-if="next" :href="nextHref" class="ed-pager-link is-next">
          <span class="ed-pager-k">{{ isEn ? enApiUi.pagerNext : '下一篇' }} →</span>
          <span class="ed-pager-v">{{ next.title }}</span>
        </a>
      </nav>
    </article>

    <aside class="ed-toc" :aria-label="isEn ? 'On this page' : '本页目录'">
      <div class="ed-toc-title">{{ isEn ? 'On this page' : '本页目录' }}</div>
      <ul class="ed-toc-list">
        <li v-for="item in article.items" :key="item.id">
          <a :href="'#' + item.id" class="ed-toc-link" :data-toc-id="item.id">{{ item.name }}</a>
        </li>
      </ul>
      <div class="ed-toc-utils">
        <a :href="markdownHref" class="ed-toc-util" data-no-prerender>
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
