<script setup lang="ts">
import DemoBlock from '@/components/DemoBlock.vue'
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
  body: string
  variant: 'accent' | 'default' | 'destructive'
}

interface DocDemo {
  id: string
  title: string
  description: string
  badge: string
  defaultExpanded: boolean
  code: string
  highlightedCode: string
  compiledHtml: string
  highlightedCompiledHtml: string
  compiledCss: string
  highlightedCompiledCss: string
  compiledJs: string
  highlightedCompiledJs: string
}

interface DocSection {
  id: string
  heading: string
  badge?: string
  paragraphs: string[]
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
        <h1 class="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground m-0">
          {{ article.title }}
        </h1>
        <p class="text-base leading-relaxed text-muted-foreground m-0">
          {{ article.summary }}
        </p>
      </header>

      <section
        v-for="section in article.sections"
        :id="section.id"
        class="doc-section space-y-4 scroll-mt-24"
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

        <DemoBlock
          v-if="section.demo"
          :title="section.demo.title"
          :description="section.demo.description"
          :badge="section.demo.badge"
          :code="section.demo.code"
          :highlightedCode="section.demo.highlightedCode"
          :compiledHtml="section.demo.compiledHtml"
          :highlightedCompiledHtml="section.demo.highlightedCompiledHtml"
          :compiledCss="section.demo.compiledCss"
          :highlightedCompiledCss="section.demo.highlightedCompiledCss"
          :compiledJs="section.demo.compiledJs"
          :highlightedCompiledJs="section.demo.highlightedCompiledJs"
          :defaultExpanded="section.demo.defaultExpanded"
        >
          <QuickStartCounterDemo v-if="section.demo.id === 'quick-start-counter'" />
          <SyntaxDirectivesDemo v-else-if="section.demo.id === 'syntax-directives'" />
          <UiPrimitivesDemo v-else-if="section.demo.id === 'ui-primitives'" />
          <UiNativeOverlayDemo v-else-if="section.demo.id === 'ui-native-overlay'" />
          <UiInteractiveDemo v-else-if="section.demo.id === 'ui-interactive'" />
        </DemoBlock>

        <div v-if="section.table" class="overflow-x-auto rounded-xl border border-border">
          <table class="doc-table w-full min-w-[640px] text-left text-sm border-collapse">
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
