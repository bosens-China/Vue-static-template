<script setup lang="ts">
const { title = '', description = '' } = defineProps<{
  title?: string
  description?: string
}>()
</script>

<template>
  <section class="rounded-lg border border-border bg-card text-card-foreground shadow-sm">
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
    <div class="p-6 pt-2">
      <slot />
    </div>
    <footer class="flex items-center gap-2 px-6 pb-6 pt-0 empty:hidden">
      <slot name="footer" />
    </footer>
  </section>
</template>
