<script>
const { icon = '01', title, description = '' } = defineProps<{
  icon?: string
  title: string
  description?: string
}>()
</script>

<template>
  <article
    class="feature-card rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6"
  >
    <span
      class="feature-index inline-flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-4"
    >
      {{ icon }}
    </span>
    <h3 class="text-base font-bold text-slate-900 dark:text-slate-100 mb-2">{{ title }}</h3>
    <p class="text-sm leading-relaxed text-slate-600 dark:text-slate-400">{{ description }}</p>
  </article>
</template>

<style scoped>
.feature-card {
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    border-color: #10b981;
    box-shadow: 0 10px 28px rgba(16, 185, 129, 0.1);
  }
}
</style>
