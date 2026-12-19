<script setup lang="ts">
interface NavItem {
  title: string
  href: string
}

const { prev = null, next = null } = defineProps<{
  prev?: NavItem | null
  next?: NavItem | null
}>()
</script>

<template>
  <nav class="pt-8 mt-10 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4">
    <a
      v-if="prev"
      :href="prev.href"
      class="pager-link group rounded-xl border border-border bg-card p-4 no-underline flex flex-col justify-between gap-1.5"
    >
      <span class="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <span class="i-lucide-arrow-left text-xs" aria-hidden="true"></span>
        <span>上一篇</span>
      </span>
      <span class="block text-sm font-semibold text-foreground">
        {{ prev.title }}
      </span>
    </a>
    <div v-else></div>

    <a
      v-if="next"
      :href="next.href"
      data-prerender="eager"
      class="pager-link group rounded-xl border border-border bg-card p-4 no-underline flex flex-col items-end justify-between gap-1.5 text-right"
    >
      <span class="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <span>下一篇</span>
        <span class="i-lucide-arrow-right text-xs" aria-hidden="true"></span>
      </span>
      <span class="block text-sm font-semibold text-primary">
        {{ next.title }}
      </span>
    </a>
  </nav>
</template>

<style scoped>
.pager-link {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft) / 0.45);
    box-shadow: 0 6px 20px hsl(var(--primary) / 0.08);
  }
}
</style>
