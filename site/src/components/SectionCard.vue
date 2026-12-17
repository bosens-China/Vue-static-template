<script>
const { subtitle = '' } = defineProps<{
  subtitle?: string
}>()
</script>

<template>
  <section
    class="section-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
  >
    <header class="section-header mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
      <slot name="header" />
      <p v-if="subtitle" class="text-sm text-slate-500 dark:text-slate-400 mt-1">{{ subtitle }}</p>
    </header>
    <div class="section-body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.section-card {
  .section-header {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
}
</style>
