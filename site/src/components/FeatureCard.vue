<script setup lang="ts">
import UiBadge from './ui/UiBadge.vue'
import UiCard from './ui/UiCard.vue'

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
  <UiCard rounded="xl" class="feature-card">
    <UiBadge variant="soft" class="feature-index justify-center w-9 h-9 rounded-lg p-0 mb-4">
      {{ icon }}
    </UiBadge>
    <h3 class="text-base font-bold text-foreground mb-2 mt-0">{{ title }}</h3>
    <p class="text-sm leading-relaxed text-muted-foreground m-0">{{ description }}</p>
  </UiCard>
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
  border-radius: 0.5rem;
}
</style>
