<script setup lang="ts">
import type { DocTone } from '@/data/doc-types'

interface ResolvedCardItem {
  icon: string
  title: string
  badge?: string
  tone?: DocTone
  descriptionHtml: string
  href?: string
  hrefLabel?: string
}

const { columns = 2, items = [] } = defineProps<{
  columns?: 2 | 3
  items: ResolvedCardItem[]
}>()

const gridClass =
  columns === 3 ? 'grid grid-cols-1 md:grid-cols-3 gap-4' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'

const iconToneMap: Record<string, string> = {
  primary:
    'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-800/70',
  info: 'bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 border-sky-200/80 dark:border-sky-800/70',
  warning:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 border-amber-200/80 dark:border-amber-800/70',
  danger:
    'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 border-rose-200/80 dark:border-rose-800/70',
  neutral: 'bg-muted text-foreground/80 border-border',
}

const badgeToneMap: Record<string, string> = {
  primary:
    'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
  info: 'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/70',
  warning:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
  danger:
    'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70',
  neutral: 'bg-muted/80 text-muted-foreground border-border',
}
</script>

<template>
  <div :class="gridClass">
    <div
      v-for="item in items"
      class="doc-card rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3"
    >
      <div class="space-y-3">
        <div class="flex items-start justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="inline-flex items-center justify-center w-8 h-8 rounded-lg border shrink-0"
              :class="iconToneMap[item.tone ?? 'primary']"
            >
              <span :class="item.icon" class="text-base" aria-hidden="true"></span>
            </span>
            <h3 class="text-sm sm:text-[15px] font-bold text-foreground leading-snug m-0">
              {{ item.title }}
            </h3>
          </div>
          <span
            v-if="item.badge"
            class="inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0"
            :class="badgeToneMap[item.tone ?? 'primary']"
          >
            {{ item.badge }}
          </span>
        </div>

        <p class="text-sm leading-6 text-muted-foreground m-0" v-html="item.descriptionHtml"></p>
      </div>

      <div v-if="item.href" class="pt-2 border-t border-border/70">
        <a
          :href="item.href"
          class="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
        >
          <span>{{ item.hrefLabel ?? '查看详情' }}</span>
          <span class="i-lucide-arrow-right text-xs" aria-hidden="true"></span>
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc-card {
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary) / 0.45);
    box-shadow: 0 6px 20px hsl(var(--primary) / 0.06);
  }
}
</style>
