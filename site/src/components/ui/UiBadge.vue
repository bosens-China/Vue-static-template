<script setup lang="ts">
const { variant = 'default' } = defineProps<{
  variant?: 'default' | 'secondary' | 'outline' | 'destructive' | 'soft'
}>()

const variantClasses: Record<string, string> = {
  default: 'border-transparent bg-primary text-primary-foreground',
  secondary: 'border-transparent bg-secondary text-secondary-foreground',
  outline: 'border-border bg-transparent text-foreground',
  destructive: 'border-transparent bg-destructive text-destructive-foreground',
  soft: 'ui-badge-soft border-transparent',
}

const badgeClass = `inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${variantClasses[variant] ?? variantClasses.default}`
</script>

<template>
  <span :class="badgeClass">
    <slot />
  </span>
</template>

<style scoped>
.ui-badge-soft {
  background-color: hsl(var(--primary-soft));
  color: hsl(var(--primary));
  border-color: hsl(var(--primary) / 0.25);
}
</style>
