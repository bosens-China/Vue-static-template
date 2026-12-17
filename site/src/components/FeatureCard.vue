<script setup lang="ts">
const {
  icon = '01',
  title,
  description = '',
} = defineProps<{
  icon?: string
  title: string
  description?: string
}>()
</script>

<template>
  <article class="feature-card rounded-xl border border-border bg-card text-card-foreground p-6">
    <span
      class="feature-index inline-flex items-center justify-center w-9 h-9 rounded-lg text-xs font-bold mb-4"
    >
      {{ icon }}
    </span>
    <h3 class="text-base font-bold text-foreground mb-2 mt-0">{{ title }}</h3>
    <p class="text-sm leading-relaxed text-muted-foreground m-0">{{ description }}</p>
  </article>
</template>

<style scoped>
.feature-card {
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    border-color: hsl(var(--primary));
    box-shadow: 0 10px 28px hsl(var(--primary) / 0.1);
  }
}

.feature-index {
  background-color: hsl(var(--primary-soft));
  color: hsl(var(--primary));
}
</style>
