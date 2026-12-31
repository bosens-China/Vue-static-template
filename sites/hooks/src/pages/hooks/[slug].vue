<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import DemoAsyncAction from '@/components/demos/async/DemoAsyncAction.vue'
import DemoStore from '@/components/demos/async/DemoStore.vue'
import DemoClickOutside from '@/components/demos/dom/DemoClickOutside.vue'
import DemoElementEffect from '@/components/demos/dom/DemoElementEffect.vue'
import DemoEventListener from '@/components/demos/dom/DemoEventListener.vue'
import DemoIntersectionObserver from '@/components/demos/dom/DemoIntersectionObserver.vue'
import DemoMediaQuery from '@/components/demos/dom/DemoMediaQuery.vue'
import DemoResizeObserver from '@/components/demos/dom/DemoResizeObserver.vue'
import DemoDebounce from '@/components/demos/state/DemoDebounce.vue'
import DemoLocalStorage from '@/components/demos/state/DemoLocalStorage.vue'
import DemoSessionStorage from '@/components/demos/state/DemoSessionStorage.vue'
import DemoThrottle from '@/components/demos/state/DemoThrottle.vue'
import type { ResolvedTable } from '@/data/table-mode'
import type { HookDemoKind, HookMetaBadges } from '@/data/types'
import { copyCodeFromButton, scrollToPageTop } from '@/utils/client'
import { initTocSpy } from '@/utils/toc-spy'

interface HighlightedBlock {
  key: string
  lang: string
  title: string
  highlightedHtml: string
}

interface ResolvedTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'info' | 'warning' | 'danger'
}

interface ResolvedSection {
  id: string
  heading: string
  badge?: string
  signature?: HighlightedBlock
  fullTypes?: HighlightedBlock
  paragraphs: string[]
  bullets?: string[]
  table?: ResolvedTable
  codes?: HighlightedBlock[]
  tip?: ResolvedTip
}

interface ResolvedPage {
  slug: string
  kind: 'guide' | 'hook'
  categoryLabel: string
  title: string
  summary: string
  meta?: HookMetaBadges
  demo?: HookDemoKind
  sections: ResolvedSection[]
  seeAlso?: Array<{ label: string; href: string; external?: boolean }>
}

interface PagerTarget {
  title: string
  slug: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: ResolvedPage
  prev?: PagerTarget | null
  next?: PagerTarget | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const hooksBase = isEn ? `${page.rootPrefix}en/hooks/` : `${page.rootPrefix}hooks/`
const markdownHref = `${hooksBase}${article.slug}.md`

function handleCopy(event: Event) {
  void copyCodeFromButton(event)
}

function handleTop() {
  scrollToPageTop()
}

initTocSpy()
</script>

<template>
  <div class="hk-grid">
    <article class="hk-article">
      <header class="hk-art-head">
        <p class="hk-eyebrow">{{ article.categoryLabel }}</p>
        <h1 class="hk-h1" :class="article.kind === 'hook' ? 'is-mono' : undefined">
          {{ article.title }}
        </h1>
        <p class="hk-lead">{{ article.summary }}</p>

        <div v-if="article.meta" class="hk-meta-strip">
          <span class="hk-meta-pill">
            <strong>{{ isEn ? 'Package' : '包' }}</strong>
            {{ article.meta.pkg }}
          </span>
          <span class="hk-meta-pill">
            <strong>{{ isEn ? 'Cleanup' : '清理' }}</strong>
            {{ article.meta.cleanup }}
          </span>
          <span class="hk-meta-pill">
            <strong>SSR</strong>
            {{ article.meta.ssr }}
          </span>
        </div>
      </header>

      <DemoLocalStorage v-if="article.demo === 'local-storage'" />
      <DemoSessionStorage v-if="article.demo === 'session-storage'" />
      <DemoDebounce v-if="article.demo === 'debounce'" />
      <DemoThrottle v-if="article.demo === 'throttle'" />
      <DemoAsyncAction v-if="article.demo === 'async-action'" />
      <DemoStore v-if="article.demo === 'store'" />
      <DemoElementEffect v-if="article.demo === 'element-effect'" />
      <DemoEventListener v-if="article.demo === 'event-listener'" />
      <DemoResizeObserver v-if="article.demo === 'resize-observer'" />
      <DemoIntersectionObserver v-if="article.demo === 'intersection-observer'" />
      <DemoClickOutside v-if="article.demo === 'click-outside'" />
      <DemoMediaQuery v-if="article.demo === 'media-query'" />

      <section
        v-for="section in article.sections"
        :id="section.id"
        :key="section.id"
        class="hk-section"
      >
        <div class="hk-section-head">
          <h2 class="hk-h2">
            <span>{{ section.heading }}</span>
            <a :href="'#' + section.id" class="hk-anchor" :aria-label="section.heading">#</a>
          </h2>
          <span v-if="section.badge" class="hk-badge">{{ section.badge }}</span>
        </div>

        <div v-if="section.signature" class="hk-code">
          <div class="hk-code-bar">
            <span class="hk-code-title">{{ section.signature.title }}</span>
            <button
              type="button"
              class="hk-copy-btn"
              :aria-label="isEn ? 'Copy code' : '复制代码'"
              @click="handleCopy"
            >
              <span class="hk-copy-idle">
                <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </span>
              <span class="hk-copy-ok">
                <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            </button>
          </div>
          <div class="hk-code-body" v-html="section.signature.highlightedHtml"></div>
        </div>

        <details v-if="section.fullTypes" class="hk-details">
          <summary>
            {{
              isEn
                ? 'Full TypeScript definitions & overloads'
                : '展开完整 TypeScript 类型定义与重载'
            }}
          </summary>
          <div class="hk-code">
            <div class="hk-code-body" v-html="section.fullTypes.highlightedHtml"></div>
          </div>
        </details>

        <div v-if="section.paragraphs.length > 0" class="hk-prose">
          <p v-for="paragraph in section.paragraphs" class="hk-p" v-html="paragraph"></p>
        </div>

        <ul v-if="section.bullets" class="hk-list">
          <li v-for="item in section.bullets" v-html="item"></li>
        </ul>

        <div v-if="section.table && section.table.display === 'rows'" class="hk-defs">
          <div v-for="entry in section.table.entries" class="hk-def-row">
            <div v-if="section.table.rowStyle === 'meta'" class="hk-def-head">
              <div class="hk-def-term" v-html="entry.termHtml"></div>
              <div v-if="entry.metaHtml" class="hk-def-meta" v-html="entry.metaHtml"></div>
            </div>
            <div
              v-if="section.table.rowStyle === 'meta' && entry.descHtml"
              class="hk-def-desc"
              v-html="entry.descHtml"
            ></div>
            <div
              v-if="section.table.rowStyle === 'kv'"
              class="hk-def-term"
              v-html="entry.termHtml"
            ></div>
            <dl v-if="section.table.rowStyle === 'kv'" class="hk-def-kv">
              <div v-for="field in entry.fields" class="hk-def-pair">
                <dt class="hk-def-k">{{ field.label }}</dt>
                <dd class="hk-def-v" v-html="field.valueHtml"></dd>
              </div>
            </dl>
          </div>
        </div>
        <div v-else-if="section.table" class="hk-table-wrap">
          <table class="hk-table">
            <thead>
              <tr>
                <th v-for="header in section.table.headers">{{ header }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in section.table.rows">
                <td v-for="cell in row" v-html="cell"></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-for="block in section.codes" :key="block.key" class="hk-code">
          <div class="hk-code-bar">
            <span class="hk-code-title">{{ block.title }}</span>
            <button
              type="button"
              class="hk-copy-btn"
              :aria-label="isEn ? 'Copy code' : '复制代码'"
              @click="handleCopy"
            >
              <span class="hk-copy-idle">
                <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </span>
              <span class="hk-copy-ok">
                <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            </button>
          </div>
          <div class="hk-code-body" v-html="block.highlightedHtml"></div>
        </div>

        <aside
          v-if="section.tip"
          class="hk-tip"
          :class="
            section.tip.variant === 'danger'
              ? 'is-danger'
              : section.tip.variant === 'warning'
                ? 'is-warning'
                : undefined
          "
        >
          <p class="hk-tip-title">{{ section.tip.title }}</p>
          <div class="hk-tip-body" v-html="section.tip.bodyHtml"></div>
        </aside>
      </section>

      <section v-if="article.seeAlso && article.seeAlso.length > 0" class="hk-see-also">
        <h2>{{ isEn ? 'See also' : '相关链接' }}</h2>
        <div class="hk-see-list">
          <a v-for="link in article.seeAlso" :key="link.href" :href="link.href" class="hk-see-link">
            <span>{{ link.label }}</span>
            <svg
              v-if="link.external"
              class="hk-svg"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          </a>
        </div>
      </section>

      <nav v-if="prev || next" class="hk-pager" :aria-label="isEn ? 'Pagination' : '翻页导航'">
        <a v-if="prev" :href="hooksBase + prev.slug + '.html'" class="hk-pager-link">
          <span class="hk-pager-k">← {{ isEn ? 'Previous' : '上一篇' }}</span>
          <span class="hk-pager-v">{{ prev.title }}</span>
        </a>
        <a v-if="next" :href="hooksBase + next.slug + '.html'" class="hk-pager-link is-next">
          <span class="hk-pager-k">{{ isEn ? 'Next' : '下一篇' }} →</span>
          <span class="hk-pager-v">{{ next.title }}</span>
        </a>
      </nav>
    </article>

    <aside class="hk-toc" :aria-label="isEn ? 'On this page' : '本页目录'">
      <div class="hk-toc-title">{{ isEn ? 'On this page' : '本页目录' }}</div>
      <ul class="hk-toc-list">
        <li v-for="section in article.sections" :key="section.id">
          <a :href="'#' + section.id" class="hk-toc-link" :data-toc-id="section.id">
            {{ section.heading }}
          </a>
        </li>
      </ul>

      <div class="hk-toc-utils">
        <a :href="markdownHref" class="hk-toc-util" data-no-prerender>
          <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M16 13H8M16 17H8" />
          </svg>
          <span>{{ isEn ? 'View Markdown' : '查看 Markdown' }}</span>
        </a>
        <button type="button" class="hk-toc-util" @click="handleTop">
          <svg class="hk-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
          <span>{{ isEn ? 'Back to top' : '回到顶部' }}</span>
        </button>
      </div>
    </aside>
  </div>
</template>
