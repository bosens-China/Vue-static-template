<script setup lang="ts">
const {
  title = '',
  description = '',
  flush = false,
  rounded = 'lg',
} = defineProps<{
  title?: string
  description?: string
  flush?: boolean
  rounded?: 'lg' | 'xl' | '2xl'
}>()

const roundedClasses: Record<string, string> = {
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
}

const cardClass = `${roundedClasses[rounded] ?? roundedClasses.lg} border border-border bg-card text-card-foreground shadow-sm`
const bodyClass = flush ? '' : title || description ? 'p-6 pt-2' : 'p-6'
</script>

<template>
  <section :class="cardClass">
    <header class="flex flex-col gap-1.5 p-6 pb-4 empty:hidden">
      <slot name="header">
        <h3 v-if="title" class="text-lg font-semibold leading-none tracking-tight m-0">
          {{ title }}
        </h3>
        <p v-if="description" class="text-sm text-muted-foreground m-0">
          {{ description }}
        </p>
      </slot>
    </header>
    <div :class="bodyClass">
      <slot />
    </div>
    <footer class="flex items-center gap-2 px-6 pb-6 pt-0 empty:hidden">
      <slot name="footer" />
    </footer>
  </section>
</template>
