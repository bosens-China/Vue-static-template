<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

const { triggerLabel = '打开浮层', title = '' } = defineProps<{
  triggerLabel?: string
  title?: string
}>()

const popoverId = useId()
</script>

<template>
  <div class="inline-block">
    <button
      type="button"
      :popovertarget="popoverId"
      class="ui-popover-trigger inline-flex items-center justify-center h-9 px-4 rounded-md border border-input bg-background text-foreground text-sm font-medium cursor-pointer hover:bg-accent hover:text-accent-foreground"
    >
      {{ triggerLabel }}
    </button>

    <div
      :id="popoverId"
      popover="auto"
      class="ui-popover-panel w-[min(90vw,320px)] rounded-xl border border-border bg-popover text-popover-foreground p-4 shadow-xl"
    >
      <p v-if="title" class="text-sm font-semibold text-foreground mb-1.5 m-0">{{ title }}</p>
      <div class="text-sm text-muted-foreground leading-relaxed">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ui-popover-trigger {
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;

  &:focus-visible {
    outline: 2px solid hsl(var(--ring));
    outline-offset: 2px;
  }
}

.ui-popover-panel {
  margin: auto;
  color: hsl(var(--popover-foreground));
  background-color: hsl(var(--popover));
}

.ui-popover-panel::backdrop {
  background-color: rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(1px);
}
</style>
