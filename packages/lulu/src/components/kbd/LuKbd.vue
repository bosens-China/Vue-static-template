<script setup lang="ts">
const { size = 'md' } = defineProps<{
  size?: 'sm' | 'md'
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <kbd class="lu-kbd" :class="`lu-kbd--${size}`">
    <slot />
  </kbd>
</template>

<style scoped>
.lu-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-bottom-width: 2px;
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
}

.lu-kbd--sm {
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  font-size: 10.5px;
}
</style>
