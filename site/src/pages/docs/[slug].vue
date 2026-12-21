<script setup lang="ts">
import '@/styles/article.css'
import { href } from 'vite-plugin-vue-static'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
import LuCompare from '@vue-static-template/lulu/LuCompare.vue'
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuPager from '@vue-static-template/lulu/LuPager.vue'
import LuSteps from '@vue-static-template/lulu/LuSteps.vue'
import LuTable from '@vue-static-template/lulu/LuTable.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import LuToc from '@vue-static-template/lulu/LuToc.vue'
import type { LuIconName, LuPagerLink, LuTocItem } from '@vue-static-template/lulu/types'
import DemoBlock from '@/components/DemoBlock.vue'
import DocDiagram from '@/components/docs/DocDiagram.vue'
import QuickStartCounterDemo from '@/components/demos/QuickStartCounterDemo.vue'
import SyntaxDirectivesDemo from '@/components/demos/SyntaxDirectivesDemo.vue'
import UiInteractiveDemo from '@/components/demos/UiInteractiveDemo.vue'
import UiNativeOverlayDemo from '@/components/demos/UiNativeOverlayDemo.vue'
import UiPrimitivesDemo from '@/components/demos/UiPrimitivesDemo.vue'
import type { DocDiagramId, DocTone } from '@/data/doc-types'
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
  variant: 'accent' | 'default' | 'destructive'
}

interface ResolvedDocCards {
  columns: 2 | 3
  items: Array<{
    icon: string
    title: string
    badge?: string
    tone?: DocTone
    descriptionHtml: string
    href?: string
    hrefLabel?: string
  }>
}

interface ResolvedDocStep {
  title: string
  badge?: string
  description: string
  descriptionHtml: string
}

interface ResolvedDocCompareColumn {
  title: string
  badge?: string
  tone: 'positive' | 'negative'
  itemsHtml: string[]
}

interface ResolvedDocCompare {
  left: ResolvedDocCompareColumn
  right: ResolvedDocCompareColumn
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
  diagram?: DocDiagramId
  cards?: ResolvedDocCards
  steps?: ResolvedDocStep[]
  compare?: ResolvedDocCompare
  bullets?: string[]
  tip?: DocTip
  codes?: DocCodeBlock[]
  table?: { headers: string[]; rows: string[][] }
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

const prevLink: LuPagerLink | null = prev
  ? { title: prev.title, href: href('/docs/[slug]', { slug: prev.slug }) }
  : null
const nextLink: LuPagerLink | null = next
  ? { title: next.title, href: href('/docs/[slug]', { slug: next.slug }) }
  : null

const CARD_ICON_MAP: Record<string, LuIconName> = {
  'i-lucide-ban': 'alert-circle',
  'i-lucide-blocks': 'layout-grid',
  'i-lucide-book-open': 'book-open',
  'i-lucide-bot': 'zap',
  'i-lucide-box': 'package',
  'i-lucide-cloud': 'globe',
  'i-lucide-component': 'layout-grid',
  'i-lucide-file-code': 'code',
  'i-lucide-file-code-2': 'code',
  'i-lucide-file-text': 'file-text',
  'i-lucide-folder-open': 'folder',
  'i-lucide-gauge': 'zap',
  'i-lucide-hand': 'check-circle',
  'i-lucide-layers': 'layers',
  'i-lucide-link': 'link',
  'i-lucide-list-tree': 'list',
  'i-lucide-package': 'package',
  'i-lucide-paintbrush': 'palette',
  'i-lucide-palette': 'palette',
  'i-lucide-repeat-1': 'refresh-cw',
  'i-lucide-rocket': 'zap',
  'i-lucide-shield-check': 'shield-check',
  'i-lucide-sparkles': 'star',
  'i-lucide-zap': 'zap',
}

const sectionCountLabel = `${article.sections.length} 个主题小节`
const tocItems: readonly LuTocItem[] = article.sections.map((section) => ({
  id: section.id,
  title: section.heading,
  level: 2,
}))
</script>

<template>
  <div class="doc-page-grid">
    <article class="doc-article">
      <header class="doc-header">
        <div class="doc-meta-row">
          <LuTag variant="primary" size="sm">{{ article.group }}</LuTag>
          <LuTag variant="default" appearance="outline" size="sm" icon="list">
            {{ sectionCountLabel }}
          </LuTag>
        </div>

        <h1 class="doc-h1">{{ article.title }}</h1>
        <p class="doc-lead">{{ article.summary }}</p>
      </header>

      <div class="doc-sections">
        <section v-for="section in article.sections" :id="section.id" class="doc-section">
          <div class="doc-heading-row">
            <h2 class="doc-heading">
              <span>{{ section.heading }}</span>
              <a
                :href="'#' + section.id"
                :aria-label="'跳转到 ' + section.heading"
                class="doc-anchor"
              >
                #
              </a>
            </h2>
            <LuTag v-if="section.badge" size="sm">{{ section.badge }}</LuTag>
          </div>

          <div v-if="section.paragraphs.length > 0" class="doc-stack-sm">
            <p v-for="paragraph in section.paragraphs" class="doc-body-text" v-html="paragraph"></p>
          </div>

          <DocDiagram v-if="section.diagram" :id="section.diagram" />

          <LuGrid v-if="section.cards" :cols="section.cards.columns" :smCols="1" gap="md">
            <LuCard
              v-for="item in section.cards.items"
              :key="item.title"
              :title="item.title"
              :icon="CARD_ICON_MAP[item.icon] ?? 'info'"
              :badge="item.badge ?? ''"
              hoverable
              padding="md"
            >
              <p class="doc-card-desc" v-html="item.descriptionHtml"></p>
              <template v-if="item.href" #footer>
                <a :href="item.href" class="doc-card-link">
                  <span>{{ item.hrefLabel ?? '查看详情' }}</span>
                  <LuIcon name="arrow-right" :size="13" />
                </a>
              </template>
            </LuCard>
          </LuGrid>

          <LuSteps v-if="section.steps" :items="section.steps" direction="vertical" />

          <LuCompare
            v-if="section.compare"
            :left="{
              title: section.compare.left.title,
              badge: section.compare.left.badge,
              tone: section.compare.left.tone,
            }"
            :right="{
              title: section.compare.right.title,
              badge: section.compare.right.badge,
              tone: section.compare.right.tone,
            }"
          >
            <template #left>
              <ul class="compare-html-list">
                <li v-for="item in section.compare.left.itemsHtml" v-html="item"></li>
              </ul>
            </template>
            <template #right>
              <ul class="compare-html-list">
                <li v-for="item in section.compare.right.itemsHtml" v-html="item"></li>
              </ul>
            </template>
          </LuCompare>

          <ul v-if="section.bullets" class="doc-bullet-list">
            <li v-for="item in section.bullets" class="doc-bullet-item">
              <span class="doc-bullet-dot" aria-hidden="true"></span>
              <span v-html="item"></span>
            </li>
          </ul>

          <LuCodeBlock
            v-for="block in section.codes"
            :key="block.title"
            :title="block.title"
            :lang="block.lang"
            :code="block.content"
            :highlightedHtml="block.highlightedHtml ?? ''"
          />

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
            <QuickStartCounterDemo v-if="section.demo.id === 'quick-start-counter'" />
            <SyntaxDirectivesDemo v-else-if="section.demo.id === 'syntax-directives'" />
            <UiPrimitivesDemo v-else-if="section.demo.id === 'ui-primitives'" />
            <UiNativeOverlayDemo v-else-if="section.demo.id === 'ui-native-overlay'" />
            <UiInteractiveDemo v-else-if="section.demo.id === 'ui-interactive'" />
          </DemoBlock>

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

      <div class="doc-pager-wrap">
        <LuPager :prev="prevLink" :next="nextLink" />
      </div>
    </article>

    <div class="doc-toc-col">
      <LuToc :items="tocItems" :activeOffset="104" />
    </div>
  </div>
</template>
