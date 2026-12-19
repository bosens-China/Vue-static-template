<script setup lang="ts">
import CodeBlock from '@/components/code/CodeBlock.vue'
import PageToc from '@/components/PageToc.vue'
import DocPager from '@/components/docs/DocPager.vue'
import DocTable from '@/components/docs/DocTable.vue'
import UiAlert from '@/components/ui/UiAlert.vue'

interface ApiCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml?: string
}

interface ApiTip {
  title: string
  bodyHtml: string
  variant: 'accent' | 'default' | 'destructive'
}

interface ApiSection {
  id: string
  heading: string
  badge?: string
  signature?: ApiCodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: { headers: string[]; rows: string[][] }
  codes?: ApiCodeBlock[]
  tip?: ApiTip
}

interface ApiDoc {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: ApiSection[]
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
  article: ApiDoc
  prev?: NavItem | null
  next?: NavItem | null
}>()

const sectionCountLabel = `${article.sections.length} 项 API 条目`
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
            <span class="i-lucide-code-2 text-xs text-primary" aria-hidden="true"></span>
            <span>{{ sectionCountLabel }}</span>
          </span>
        </div>

        <h1
          class="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground break-words m-0"
        >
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

          <CodeBlock
            v-if="section.signature"
            label="类型签名"
            :title="section.signature.title"
            :content="section.signature.content"
            :highlightedHtml="section.signature.highlightedHtml"
            tone="subtle"
          />

          <div v-if="section.paragraphs.length > 0" class="space-y-3.5">
            <p
              v-for="paragraph in section.paragraphs"
              class="text-[15.5px] leading-7 text-foreground/85 m-0"
              v-html="paragraph"
            ></p>
          </div>

          <ul
            v-if="section.bullets"
            class="doc-bullets list-none p-0 m-0 space-y-2.5 text-[15px] leading-7 text-foreground/85"
          >
            <li v-for="item in section.bullets" class="doc-bullet-item flex items-start gap-2.5">
              <span class="doc-bullet-dot mt-2.5 shrink-0" aria-hidden="true"></span>
              <span class="min-w-0" v-html="item"></span>
            </li>
          </ul>

          <DocTable
            v-if="section.table"
            :headers="section.table.headers"
            :rows="section.table.rows"
          />

          <CodeBlock
            v-for="block in section.codes"
            :key="block.title"
            :title="block.title"
            :lang="block.lang"
            :content="block.content"
            :highlightedHtml="block.highlightedHtml"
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
