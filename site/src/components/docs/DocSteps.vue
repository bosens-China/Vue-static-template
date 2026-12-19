<script setup lang="ts">
interface ResolvedStepItem {
  title: string
  badge?: string
  descriptionHtml: string
}

const { items = [] } = defineProps<{
  items: ResolvedStepItem[]
}>()
</script>

<template>
  <ol class="doc-steps list-none p-0 m-0 space-y-0">
    <li v-for="(step, idx) in items" class="relative flex gap-4 pb-6 last:pb-0">
      <div class="flex flex-col items-center shrink-0">
        <span
          class="doc-step-num inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-mono font-bold border"
        >
          {{ String(idx + 1).padStart(2, '0') }}
        </span>
        <span
          v-if="idx < items.length - 1"
          class="w-px flex-1 bg-border mt-2"
          aria-hidden="true"
        ></span>
      </div>

      <div class="flex-1 min-w-0 pt-0.5 rounded-xl border border-border/80 bg-card/70 px-4 py-3.5">
        <div class="flex flex-wrap items-center gap-2 mb-1.5">
          <h3 class="text-sm sm:text-[15px] font-bold text-foreground m-0">{{ step.title }}</h3>
          <span
            v-if="step.badge"
            class="inline-flex items-center px-2 py-0.5 rounded-md border border-border bg-muted/60 text-[11px] font-mono text-muted-foreground"
          >
            {{ step.badge }}
          </span>
        </div>
        <p class="text-sm leading-6 text-muted-foreground m-0" v-html="step.descriptionHtml"></p>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.doc-step-num {
  background-color: hsl(var(--primary-soft));
  border-color: hsl(var(--primary) / 0.35);
  color: hsl(var(--primary));
}
</style>
