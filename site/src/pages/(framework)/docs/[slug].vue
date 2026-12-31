<script setup lang="ts">
import '@/styles/editorial/article.css'
import '@/styles/editorial/defs.css'
import { href, usePage } from 'vite-plugin-vue-static'
import type { ResolvedEditorialTable } from '@/components/editorial/table-mode'
import DemoBlock from '@/components/DemoBlock.vue'
import QuickStartCounterDemo from '@/components/demos/QuickStartCounterDemo.vue'
import SyntaxDirectivesDemo from '@/components/demos/SyntaxDirectivesDemo.vue'
import { getSiteUi } from '@/i18n'
import type { DistOutputFile, DistTreeNode } from '@/playground/dist-tree'

interface DocCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml?: string
}

interface DocTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'warning' | 'destructive'
}

interface DocDemo {
  id: string
  title: string
  description: string
  badge: string
  sourceName: string
  defaultExpanded: boolean
  code: string
  highlightedCode: string
  outputFiles: DistOutputFile[]
  treeNodes: DistTreeNode[]
  distSummary: string
}

interface DocSection {
  id: string
  heading: string
  badge?: string
  paragraphs: string[]
  bullets?: string[]
  tip?: DocTip
  codes?: DocCodeBlock[]
  table?: ResolvedEditorialTable
  demo?: DocDemo
}

interface DocArticle {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: DocSection[]
}

interface DocPagerTarget {
  title: string
  slug: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: DocArticle
  prev?: DocPagerTarget | null
  next?: DocPagerTarget | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const docsUi = getSiteUi(page.locale).docsPage

const copyLabel = isEn ? 'Copy' : '复制'
const copiedLabel = isEn ? 'Copied' : '已复制'
const prevHref = prev ? href('/docs/[slug]', { slug: prev.slug }) : ''
const nextHref = next ? href('/docs/[slug]', { slug: next.slug }) : ''
const markdownHref = `${page.rootPrefix}docs/${article.slug}.md`

const copyTimers = new WeakMap<HTMLElement, number>()

async function handleCopyCode(event: Event) {
  const btn = event.currentTarget
  if (!(btn instanceof HTMLElement)) return
  const codeEl = btn.closest('.ed-code')?.querySelector('code')
  const text = codeEl?.textContent ?? ''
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
  const sections = Array.from(document.querySelectorAll<HTMLElement>('.ed-section[id]'))
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.ed-toc-link'))
  const setActive = (id: string) => {
    for (const link of tocLinks) {
      link.classList.toggle('is-active', link.dataset.tocId === id)
    }
  }
  if (sections.length > 0 && tocLinks.length > 0) {
    setActive(sections[0]!.id)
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
    for (const section of sections) observer.observe(section)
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
      </header>

      <div>
        <section v-for="section in article.sections" :id="section.id" class="ed-section">
          <div class="ed-section-head">
            <h2 class="ed-h2">
              <span>{{ section.heading }}</span>
              <a
                :href="'#' + section.id"
                :aria-label="docsUi.jumpToPrefix + section.heading"
                class="ed-anchor"
              >
                #
              </a>
            </h2>
            <span v-if="section.badge" class="ed-meta">{{ section.badge }}</span>
          </div>

          <div v-if="section.paragraphs.length > 0" class="ed-prose">
            <p v-for="paragraph in section.paragraphs" class="ed-p" v-html="paragraph"></p>
          </div>

          <ul v-if="section.bullets" class="ed-list">
            <li v-for="item in section.bullets" v-html="item"></li>
          </ul>

          <div
            v-for="(block, codeIdx) in section.codes"
            :key="`${block.title}-${codeIdx}`"
            class="ed-code"
          >
            <div class="ed-code-bar">
              <span class="ed-code-lang">{{ block.lang }}</span>
              <button
                type="button"
                class="ed-copy-btn"
                :aria-label="copyLabel"
                @click="handleCopyCode"
              >
                <span class="ed-copy-idle">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                </span>
                <span class="ed-copy-ok" :aria-label="copiedLabel">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
              </button>
            </div>
            <div
              v-if="block.highlightedHtml"
              class="ed-code-body"
              v-html="block.highlightedHtml"
            ></div>
            <div v-else class="ed-code-body">
              <pre><code>{{ block.content }}</code></pre>
            </div>
          </div>

          <DemoBlock
            v-if="section.demo"
            :title="section.demo.title"
            :description="section.demo.description"
            :badge="section.demo.badge"
            :sourceName="section.demo.sourceName"
            :code="section.demo.code"
            :highlightedCode="section.demo.highlightedCode"
            :outputFiles="section.demo.outputFiles"
            :treeNodes="section.demo.treeNodes"
            :distSummary="section.demo.distSummary"
            :defaultExpanded="section.demo.defaultExpanded"
          >
            <QuickStartCounterDemo
              v-if="section.demo.id === 'quick-start-counter'"
              :label="isEn ? 'Like counter' : '点赞计数'"
              :currentLabel="isEn ? 'Current' : '当前值'"
              :doubleLabel="isEn ? 'Double' : '双倍值'"
              :resetLabel="isEn ? 'Reset' : '重置'"
            />
            <SyntaxDirectivesDemo v-else-if="section.demo.id === 'syntax-directives'" />
          </DemoBlock>

          <div v-if="section.table && section.table.display === 'rows'" class="ed-defs">
            <div v-for="entry in section.table.entries" class="ed-def-row">
              <div v-if="section.table.rowStyle === 'meta'" class="ed-def-head">
                <div class="ed-def-term" v-html="entry.termHtml"></div>
                <div v-if="entry.metaHtml" class="ed-def-meta" v-html="entry.metaHtml"></div>
              </div>
              <div
                v-if="section.table.rowStyle === 'meta' && entry.descHtml"
                class="ed-def-desc"
                v-html="entry.descHtml"
              ></div>
              <div
                v-if="section.table.rowStyle === 'kv'"
                class="ed-def-term"
                v-html="entry.termHtml"
              ></div>
              <dl v-if="section.table.rowStyle === 'kv'" class="ed-def-kv">
                <div v-for="field in entry.fields" class="ed-def-pair">
                  <dt class="ed-def-k">{{ field.label }}</dt>
                  <dd class="ed-def-v" v-html="field.valueHtml"></dd>
                </div>
              </dl>
            </div>
          </div>
          <div v-else-if="section.table" class="ed-table-wrap">
            <table class="ed-table">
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

          <aside
            v-if="section.tip"
            class="ed-tip"
            :class="
              section.tip.variant === 'destructive'
                ? 'is-danger'
                : section.tip.variant === 'warning'
                  ? 'is-warning'
                  : section.tip.variant === 'default'
                    ? 'is-default'
                    : undefined
            "
          >
            <div class="ed-tip-head">
              <span class="ed-tip-icon" aria-hidden="true">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path
                    v-if="section.tip.variant === 'destructive'"
                    d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2ZM12 8v4M12 16h.01"
                  />
                  <path
                    v-else-if="section.tip.variant === 'warning'"
                    d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4M12 17h.01"
                  />
                  <path
                    v-else-if="section.tip.variant === 'default'"
                    d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 16v-4M12 8h.01"
                  />
                  <path v-else d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4" />
                </svg>
              </span>
              <p class="ed-tip-title">{{ section.tip.title }}</p>
            </div>
            <div class="ed-tip-body" v-html="section.tip.bodyHtml"></div>
          </aside>
        </section>
      </div>

      <nav v-if="prev || next" class="ed-pager" :aria-label="docsUi.pagerAriaLabel">
        <a v-if="prev" :href="prevHref" class="ed-pager-link">
          <span class="ed-pager-k">← {{ docsUi.prevLabel }}</span>
          <span class="ed-pager-v">{{ prev.title }}</span>
        </a>
        <a v-if="next" :href="nextHref" class="ed-pager-link is-next">
          <span class="ed-pager-k">{{ docsUi.nextLabel }} →</span>
          <span class="ed-pager-v">{{ next.title }}</span>
        </a>
      </nav>
    </article>

    <aside class="ed-toc" :aria-label="isEn ? 'On this page' : '本页目录'">
      <div class="ed-toc-title">{{ isEn ? 'On this page' : '本页目录' }}</div>
      <ul class="ed-toc-list">
        <li v-for="section in article.sections" :key="section.id">
          <a :href="'#' + section.id" class="ed-toc-link" :data-toc-id="section.id">
            {{ section.heading }}
          </a>
        </li>
      </ul>

      <div class="ed-toc-utils">
        <a :href="markdownHref" class="ed-toc-util" data-no-prerender>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M16 13H8M16 17H8" />
          </svg>
          <span>{{ isEn ? 'View as Markdown' : '查看 Markdown' }}</span>
        </a>
        <button type="button" class="ed-toc-util" @click="handleScrollTop">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
          <span>{{ isEn ? 'Back to top' : '回到顶部' }}</span>
        </button>
      </div>
    </aside>
  </div>
</template>
