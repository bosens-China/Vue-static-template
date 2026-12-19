<script setup lang="ts">
interface ResolvedCompareColumn {
  title: string
  badge?: string
  tone: 'positive' | 'negative'
  itemsHtml: string[]
}

const { left, right } = defineProps<{
  left: ResolvedCompareColumn
  right: ResolvedCompareColumn
}>()

const columns = [left, right]
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div
      v-for="col in columns"
      class="rounded-xl border overflow-hidden bg-card"
      :class="
        col.tone === 'positive'
          ? 'border-emerald-200 dark:border-emerald-900/70'
          : 'border-rose-200 dark:border-rose-900/70'
      "
    >
      <div
        class="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
        :class="
          col.tone === 'positive'
            ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-900/60'
            : 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-900/60'
        "
      >
        <div class="flex items-center gap-2 min-w-0">
          <span
            v-if="col.tone === 'positive'"
            class="i-lucide-circle-check text-base text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          ></span>
          <span
            v-else
            class="i-lucide-circle-x text-base text-rose-600 dark:text-rose-400 shrink-0"
            aria-hidden="true"
          ></span>
          <h3 class="text-sm font-bold text-foreground leading-snug m-0">{{ col.title }}</h3>
        </div>
        <span
          v-if="col.badge"
          class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
          :class="
            col.tone === 'positive'
              ? 'bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-100/90 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'
          "
        >
          {{ col.badge }}
        </span>
      </div>

      <ul class="list-none p-4 m-0 space-y-2.5 text-sm leading-6 text-foreground/85">
        <li v-for="item in col.itemsHtml" class="flex items-start gap-2.5">
          <span
            v-if="col.tone === 'positive'"
            class="i-lucide-check text-sm text-emerald-600 dark:text-emerald-400 mt-1 shrink-0"
            aria-hidden="true"
          ></span>
          <span
            v-else
            class="i-lucide-x text-sm text-rose-500 dark:text-rose-400 mt-1 shrink-0"
            aria-hidden="true"
          ></span>
          <span class="min-w-0" v-html="item"></span>
        </li>
      </ul>
    </div>
  </div>
</template>
