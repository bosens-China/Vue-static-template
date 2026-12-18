<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

interface AccordionItem {
  title: string
  content: string
  open?: boolean
}

const { items = [], name = '' } = defineProps<{
  items?: AccordionItem[]
  name?: string
}>()

const groupId = useId()
const groupName = name || `accordion-${groupId}`
</script>

<template>
  <div class="ui-accordion divide-y divide-border rounded-lg border border-border bg-card">
    <details
      v-for="item in items"
      :name="groupName"
      :open="item.open || undefined"
      class="ui-accordion-item group px-4"
    >
      <summary
        class="ui-accordion-trigger flex items-center justify-between gap-4 py-3.5 text-sm font-medium text-foreground cursor-pointer list-none"
      >
        <span>{{ item.title }}</span>
        <span
          class="ui-accordion-chevron i-lucide-chevron-down text-base text-muted-foreground shrink-0 group-open:rotate-180"
          aria-hidden="true"
        ></span>
      </summary>
      <div class="pb-4 text-sm leading-relaxed text-muted-foreground">
        {{ item.content }}
      </div>
    </details>
  </div>
</template>

<style scoped>
.ui-accordion-trigger::-webkit-details-marker {
  display: none;
}

.ui-accordion-trigger:hover {
  color: hsl(var(--primary));
}

.ui-accordion-chevron {
  transition: transform 0.2s ease;
}
</style>
