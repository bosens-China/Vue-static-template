<script setup lang="ts">
import CodeBlock from '@/components/code/CodeBlock.vue'
import DemoBlock from '@/components/DemoBlock.vue'
import PageToc from '@/components/PageToc.vue'
import DocCards from '@/components/docs/DocCards.vue'
import DocCompare from '@/components/docs/DocCompare.vue'
import DocDiagram from '@/components/docs/DocDiagram.vue'
import DocPager from '@/components/docs/DocPager.vue'
import DocSteps from '@/components/docs/DocSteps.vue'
import DocTable from '@/components/docs/DocTable.vue'
import type { DocDiagramId, DocTone } from '@/data/doc-types'
import type { DistOutputFile, DistTreeNode } from '@/playground/dist-tree'
import QuickStartCounterDemo from '@/components/demos/QuickStartCounterDemo.vue'
import SyntaxDirectivesDemo from '@/components/demos/SyntaxDirectivesDemo.vue'
import UiInteractiveDemo from '@/components/demos/UiInteractiveDemo.vue'
import UiNativeOverlayDemo from '@/components/demos/UiNativeOverlayDemo.vue'
import UiPrimitivesDemo from '@/components/demos/UiPrimitivesDemo.vue'
import UiAlert from '@/components/ui/UiAlert.vue'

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

interface NavItem {
  title: string
  href: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: DocArticle
  prev?: NavItem | null
  next?: NavItem | null
}>()

const sectionCountLabel = `${article.sections.length} 个主题小节`
</script>

<template>
  <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_232px] gap-10 xl:gap-12 items-start">
    <article class="doc-article min-w-0 w-full max-w-[840px]">
      <header class="doc-header space-y-4 pb-7 mb-10 border-b border-border">
        <div class="flex flex-wrap items-center gap-2.5">
          <span
            class="inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold"
            :class="article.badgeClass"
          >
            {{ article.group }}
          </span>
          <span
            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-border bg-muted/45 text-xs text-muted-foreground"
          >
            <span class="i-lucide-list-tree text-xs text-primary" aria-hidden="true"></span>
            <span>{{ sectionCountLabel }}</span>
          </span>
        </div>

        <h1 class="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground m-0">
          {{ article.title }}
        </h1>

        <p class="doc-lead text-base sm:text-[17px] leading-relaxed text-muted-foreground m-0">
          {{ article.summary }}
        </p>
      </header>

      <div class="space-y-12">
        <section
          v-for="section in article.sections"
          :id="section.id"
          class="doc-section space-y-5 pt-10 first:pt-0 border-t border-border/65 first:border-t-0 scroll-mt-24"
        >
          <div class="flex flex-wrap items-center gap-2.5">
            <h2
              class="doc-heading text-xl sm:text-2xl font-bold tracking-tight text-foreground m-0"
            >
              <span>{{ section.heading }}</span>
              <a
                :href="'#' + section.id"
                :aria-label="'跳转到 ' + section.heading"
                class="doc-anchor ml-1.5 no-underline font-mono font-normal"
              >
                #
              </a>
            </h2>
            <span
              v-if="section.badge"
              class="inline-flex items-center px-2 py-0.5 rounded-md border border-border bg-muted/60 text-xs font-medium text-muted-foreground"
            >
              {{ section.badge }}
            </span>
          </div>

          <div v-if="section.paragraphs.length > 0" class="space-y-3.5">
            <p
              v-for="paragraph in section.paragraphs"
              class="text-[15.5px] leading-7 text-foreground/85 m-0"
              v-html="paragraph"
            ></p>
          </div>

          <DocDiagram v-if="section.diagram" :id="section.diagram" />

          <DocCards
            v-if="section.cards"
            :columns="section.cards.columns"
            :items="section.cards.items"
          />

          <DocSteps v-if="section.steps" :items="section.steps" />

          <DocCompare
            v-if="section.compare"
            :left="section.compare.left"
            :right="section.compare.right"
          />

          <ul
            v-if="section.bullets"
            class="doc-bullets list-none p-0 m-0 space-y-2.5 text-[15px] leading-7 text-foreground/85"
          >
            <li v-for="item in section.bullets" class="doc-bullet-item flex items-start gap-2.5">
              <span class="doc-bullet-dot mt-2.5 shrink-0" aria-hidden="true"></span>
              <span class="min-w-0" v-html="item"></span>
            </li>
          </ul>

          <CodeBlock
            v-for="block in section.codes"
            :key="block.title"
            :title="block.title"
            :lang="block.lang"
            :content="block.content"
            :highlightedHtml="block.highlightedHtml"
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

          <DocTable
            v-if="section.table"
            :headers="section.table.headers"
            :rows="section.table.rows"
          />

          <UiAlert
            v-if="section.tip"
            :variant="section.tip.variant"
            :title="section.tip.title"
            :descriptionHtml="section.tip.bodyHtml"
          />
        </section>
      </div>

      <DocPager :prev="prev" :next="next" />
    </article>

    <PageToc :items="article.sections" />
  </div>
</template>

<style scoped>
.doc-lead {
  padding-left: 0.875rem;
  border-left: 3px solid hsl(var(--primary) / 0.55);
}

.doc-anchor {
  color: hsl(var(--primary));
  opacity: 0;
  transition: opacity 0.15s ease;
}

.doc-heading:hover .doc-anchor,
.doc-anchor:focus-visible {
  opacity: 0.85;
}

.doc-bullet-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: hsl(var(--primary));
}
</style>
