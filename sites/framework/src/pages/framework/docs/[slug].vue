<script setup lang="ts">
import '@/styles/article.css'
import { href, usePage } from 'vite-plugin-vue-static'
import DemoBlock from '@/components/demos/DemoBlock.vue'
import QuickStartCounterDemo from '@/components/demos/QuickStartCounterDemo.vue'
import SyntaxDirectivesDemo from '@/components/demos/SyntaxDirectivesDemo.vue'
import CodeBlock from '@/components/doc/CodeBlock.vue'
import DocPager from '@/components/doc/DocPager.vue'
import DocTable from '@/components/doc/DocTable.vue'
import TipBox from '@/components/doc/TipBox.vue'
import TocAside from '@/components/doc/TocAside.vue'
import type { ResolvedEditorialTable } from '@/components/doc/table-mode'
import { getFrameworkUi } from '@/i18n/ui'
import type { DistOutputFile, DistTreeNode } from '@/playground/dist-tree'

interface HighlightedCode {
  lang: string
  title: string
  content: string
  highlightedHtml?: string
}

interface ResolvedTip {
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
  tip?: ResolvedTip
  codes?: HighlightedCode[]
  table?: ResolvedEditorialTable
  demo?: DocDemo
}

interface DocArticle {
  slug: string
  group: string
  title: string
  summary: string
  isZhFallback?: boolean
  sections: DocSection[]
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
  article: DocArticle
  prev?: PagerTarget | null
  next?: PagerTarget | null
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = getFrameworkUi(page.locale).docs

const prevHref = prev ? href('/framework/docs/[slug]', { slug: prev.slug }) : ''
const nextHref = next ? href('/framework/docs/[slug]', { slug: next.slug }) : ''
const markdownHref = `${page.rootPrefix}framework/docs/${article.slug}.md`
const zhFallbackHref = article.isZhFallback
  ? (page.alternates?.zh ?? `${page.rootPrefix}framework/docs/${article.slug}.html`)
  : ''
const tocItems = article.sections.map((section) => ({ id: section.id, label: section.heading }))
</script>

<template>
  <div class="fw-doc-grid">
    <article class="fw-article">
      <header class="fw-art-head">
        <p class="fw-cat">{{ article.group }}</p>
        <h1 class="fw-h1">{{ article.title }}</h1>
        <p class="fw-lead">{{ article.summary }}</p>
      </header>

      <TipBox v-if="article.isZhFallback" :title="ui.zhNoticeTitle" variant="default">
        <span>{{ ui.zhNoticeBody }} </span>
        <a :href="zhFallbackHref" class="fw-inline-link">{{ ui.zhNoticeLink }}</a>
      </TipBox>

      <div>
        <section v-for="section in article.sections" :id="section.id" class="fw-section">
          <div class="fw-sec-head">
            <h2 class="fw-h2">
              <span>{{ section.heading }}</span>
              <a
                :href="'#' + section.id"
                :aria-label="ui.jumpToPrefix + section.heading"
                class="fw-anchor"
              >
                #
              </a>
            </h2>
            <span v-if="section.badge" class="fw-badge">{{ section.badge }}</span>
          </div>

          <div v-if="section.paragraphs.length > 0" class="fw-prose">
            <p v-for="paragraph in section.paragraphs" class="fw-p" v-html="paragraph"></p>
          </div>

          <ul v-if="section.bullets" class="fw-list">
            <li v-for="item in section.bullets" v-html="item"></li>
          </ul>

          <CodeBlock
            v-for="(block, codeIdx) in section.codes"
            :key="`${block.title}-${codeIdx}`"
            :lang="block.lang"
            :title="block.title"
            :content="block.content"
            :highlightedHtml="block.highlightedHtml"
            :copyLabel="ui.copy"
            :copiedLabel="ui.copied"
          />

          <DemoBlock
            v-if="section.demo"
            :title="section.demo.title"
            :description="section.demo.description"
            :sourceName="section.demo.sourceName"
            :distSummary="section.demo.distSummary"
            :hasOutputFiles="section.demo.outputFiles.length > 0"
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
            <template #vue-code>
              <div v-if="section.demo.highlightedCode" v-html="section.demo.highlightedCode"></div>
              <pre v-else><code>{{ section.demo.code }}</code></pre>
            </template>
            <template #dist-tree>
              <template v-for="node in section.demo.treeNodes">
                <div
                  v-if="node.kind === 'folder'"
                  class="fw-demo-folder"
                  :style="`padding-left: ${node.depth * 12 + 8}px`"
                >
                  <span>{{ node.name }}</span>
                </div>
                <button
                  v-else
                  type="button"
                  :data-file="node.filePath"
                  class="fw-demo-file"
                  :class="node.filePath === 'index.html' ? 'is-active' : undefined"
                  :style="`padding-left: ${node.depth * 12 + 8}px`"
                  :aria-current="node.filePath === 'index.html' ? 'true' : 'false'"
                >
                  <span>{{ node.name }}</span>
                  <span>{{ node.sizeText }}</span>
                </button>
              </template>
            </template>
            <template #dist-panels>
              <div
                v-for="file in section.demo.outputFiles"
                :data-panel="file.path"
                :style="file.path === 'index.html' ? undefined : 'display: none'"
              >
                <div v-if="file.highlightedHtml" v-html="file.highlightedHtml"></div>
                <pre v-else><code>{{ file.code }}</code></pre>
              </div>
            </template>
          </DemoBlock>

          <DocTable v-if="section.table" :table="section.table" />

          <TipBox
            v-if="section.tip"
            :title="section.tip.title"
            :bodyHtml="section.tip.bodyHtml"
            :variant="section.tip.variant"
          />
        </section>
      </div>

      <DocPager
        :prevTitle="prev?.title"
        :prevHref="prevHref"
        :nextTitle="next?.title"
        :nextHref="nextHref"
        :prevLabel="ui.prevLabel"
        :nextLabel="ui.nextLabel"
        :ariaLabel="ui.pagerAria"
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
