<script setup lang="ts">
const {
  variant = 'default',
  title,
  description = '',
  descriptionHtml = '',
} = defineProps<{
  variant?: 'default' | 'destructive' | 'accent'
  title: string
  description?: string
  descriptionHtml?: string
}>()

const variantClassMap: Record<string, string> = {
  default: 'rounded-lg border border-border bg-card text-card-foreground p-4',
  destructive: 'rounded-lg border border-destructive/50 bg-destructive/10 text-destructive p-4',
  accent: 'ui-alert-accent rounded-xl border px-5 py-4',
}

const alertClass = variantClassMap[variant] ?? variantClassMap.default
const iconClass =
  variant === 'destructive' ? 'i-lucide-triangle-alert text-base' : 'i-lucide-info text-base'
</script>

<template>
  <div role="alert" :class="alertClass">
    <div class="flex items-start gap-3">
      <span class="ui-alert-icon mt-0.5 shrink-0" :class="iconClass" aria-hidden="true"></span>
      <div class="space-y-1 min-w-0">
        <p class="ui-alert-title text-xs font-bold uppercase tracking-wider m-0">{{ title }}</p>
        <p
          v-if="descriptionHtml"
          class="text-sm leading-6 opacity-90 m-0"
          v-html="descriptionHtml"
        ></p>
        <p v-else-if="description" class="text-sm leading-6 opacity-90 m-0">{{ description }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ui-alert-accent {
  background-color: hsl(var(--primary-soft));
  border-color: hsl(var(--primary) / 0.3);
  color: hsl(var(--foreground));

  .ui-alert-title,
  .ui-alert-icon {
    color: hsl(var(--primary));
  }
}
</style>
