<script setup lang="ts">
import UiAlert from '@/components/ui/UiAlert.vue'

interface ApiCodeBlock {
  lang: string
  title: string
  content: string
  highlightedHtml?: string
}

interface ApiTip {
  title: string
  body: string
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
</script>

<template>
  <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_232px] gap-10 xl:gap-12 items-start">
    <article class="doc-article min-w-0 w-full max-w-[840px] space-y-12">
      <header class="space-y-3 pb-6 border-b border-border">
        <span
          class="inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold"
          :class="article.badgeClass"
        >
          {{ article.group }}
        </span>
        <h1
          class="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground break-words m-0"
        >
          {{ article.title }}
        </h1>
        <p class="text-base leading-relaxed text-muted-foreground m-0">
          {{ article.summary }}
        </p>
      </header>

      <section
        v-for="section in article.sections"
        :id="section.id"
        class="doc-section space-y-4 pb-8 border-b border-border/60 last:border-b-0 last:pb-0 scroll-mt-24"
      >
        <div class="flex flex-wrap items-center gap-2.5">
          <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-foreground m-0">
            {{ section.heading }}
          </h2>
          <span
            v-if="section.badge"
            class="inline-flex items-center px-2 py-0.5 rounded-md border border-border bg-muted/60 text-xs font-medium text-muted-foreground"
          >
            {{ section.badge }}
          </span>
        </div>

        <div
          v-if="section.signature"
          class="rounded-xl overflow-hidden border border-border bg-muted/20"
        >
          <div
            class="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/40 text-xs text-muted-foreground"
          >
            <span class="font-semibold text-foreground/80">类型签名</span>
            <span class="font-mono">{{ section.signature.title }}</span>
          </div>
          <div
            v-if="section.signature.highlightedHtml"
            v-html="section.signature.highlightedHtml"
          ></div>
          <pre
            v-else
            class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
            >{{ section.signature.content }}</pre>
        </div>

        <p
          v-for="paragraph in section.paragraphs"
          class="text-base leading-7 text-foreground/85 m-0"
          v-html="paragraph"
        ></p>

        <ul
          v-if="section.bullets"
          class="space-y-2.5 pl-5 m-0 text-base leading-7 text-foreground/85"
        >
          <li v-for="item in section.bullets" class="doc-bullet" v-html="item"></li>
        </ul>

        <div v-if="section.table" class="overflow-x-auto rounded-xl border border-border">
          <table class="doc-table w-full min-w-[600px] text-left text-sm border-collapse">
            <thead class="bg-muted/60 border-b border-border text-muted-foreground">
              <tr>
                <th
                  v-for="header in section.table.headers"
                  class="px-4 py-3 font-semibold whitespace-nowrap"
                >
                  {{ header }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border bg-card">
              <tr v-for="row in section.table.rows">
                <td
                  v-for="cell in row"
                  class="doc-cell px-4 py-3 text-card-foreground/90 leading-6 align-top"
                >
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          v-for="block in section.codes"
          class="rounded-xl overflow-hidden border border-border bg-muted/30"
        >
          <div
            class="flex items-center justify-between px-4 py-2 border-b border-border text-xs text-muted-foreground"
          >
            <span class="font-mono">{{ block.title }}</span>
            <span class="uppercase">{{ block.lang }}</span>
          </div>
          <div v-if="block.highlightedHtml" v-html="block.highlightedHtml"></div>
          <pre
            v-else
            class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
            >{{ block.content }}</pre>
        </div>

        <UiAlert
          v-if="section.tip"
          :variant="section.tip.variant"
          :title="section.tip.title"
          :description="section.tip.body"
        />
      </section>

      <nav class="pt-8 mt-10 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          v-if="prev"
          :href="prev.href"
          class="pager-link rounded-xl border border-border bg-card p-4 no-underline block"
        >
          <span class="block text-xs text-muted-foreground mb-1">← 上一篇</span>
          <span class="block text-sm font-semibold text-primary">
            {{ prev.title }}
          </span>
        </a>
        <div v-else></div>

        <a
          v-if="next"
          :href="next.href"
          data-prerender="eager"
          class="pager-link rounded-xl border border-border bg-card p-4 no-underline text-right block"
        >
          <span class="block text-xs text-muted-foreground mb-1">下一篇 →</span>
          <span class="block text-sm font-semibold text-primary">
            {{ next.title }}
          </span>
        </a>
      </nav>
    </article>

    <aside class="hidden xl:block sticky top-24 space-y-3 pl-5 border-l border-border">
      <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">本页目录</p>
      <ul class="space-y-2 text-sm list-none p-0 m-0">
        <li v-for="section in article.sections">
          <a :href="'#' + section.id" class="toc-link no-underline text-muted-foreground">
            {{ section.heading }}
          </a>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.doc-table .doc-cell:first-child {
  font-weight: 500;
}

.doc-bullet::marker {
  color: hsl(var(--primary));
}

.doc-section :deep(.doc-inline-code) {
  padding: 0.125rem 0.375rem;
  border-radius: 0.375rem;
  background-color: hsl(var(--muted));
  border: 1px solid hsl(var(--border));
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.875em;
  color: hsl(var(--foreground));
}

.pager-link {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft) / 0.5);
  }
}

.toc-link {
  transition: color 0.15s ease;

  &:hover {
    color: hsl(var(--primary));
  }
}
</style>
