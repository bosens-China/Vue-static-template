<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'

const {
  title = '展开详情',
  subtitle = '',
  open = false,
  variant = 'default',
  accordionGroup = '',
} = defineProps<{
  title?: string
  subtitle?: string
  open?: boolean
  variant?: 'default' | 'card' | 'ghost'
  accordionGroup?: string
}>()

defineSlots<{
  header?: () => unknown
  extra?: () => unknown
  default?: () => unknown
}>()
</script>

<template>
  <details
    class="lu-collapse"
    :class="`lu-collapse--${variant}`"
    :name="accordionGroup || undefined"
    :open="open || undefined"
  >
    <summary class="lu-collapse-summary">
      <span class="lu-collapse-chevron" aria-hidden="true">
        <LuIcon name="chevron-right" :size="16" />
      </span>
      <span class="lu-collapse-head">
        <slot name="header">
          <span class="lu-collapse-title">{{ title }}</span>
          <span v-if="subtitle" class="lu-collapse-subtitle">{{ subtitle }}</span>
        </slot>
      </span>
      <span class="lu-collapse-extra">
        <slot name="extra" />
      </span>
    </summary>
    <div class="lu-collapse-body">
      <slot />
    </div>
  </details>
</template>

<style scoped>
.lu-collapse {
  border-radius: var(--lu-collapse-radius, var(--ui-radius, 4px));
  color: var(--ui-dark, #4c5161);
}

.lu-collapse--default {
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-white, #ffffff);
}

.lu-collapse--card {
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-light, #f7f9fa);
}

.lu-collapse--ghost {
  border: 0;
  border-top: 1px solid var(--ui-light-border, #ededef);
  border-radius: 0;
  background-color: transparent;
}

.lu-collapse-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  list-style: none;
  cursor: pointer;
  user-select: none;
  font-size: var(--ui-font, 14px);
  font-weight: 500;
  color: var(--ui-heading, #1e2433);
  transition: background-color var(--ui-animate-time, 0.2s) ease;

  &::-webkit-details-marker {
    display: none;
  }

  &:hover {
    background-color: var(--ui-light, #f7f9fa);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: -2px;
  }
}

.lu-collapse-chevron {
  display: inline-flex;
  align-items: center;
  color: var(--ui-gray, #767f90);
  transition: transform var(--ui-animate-time, 0.2s) ease;
}

.lu-collapse[open] > .lu-collapse-summary .lu-collapse-chevron {
  transform: rotate(90deg);
  color: var(--ui-blue, #2a80eb);
}

.lu-collapse-head {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.lu-collapse-title {
  color: var(--ui-heading, #1e2433);
}

.lu-collapse-subtitle {
  font-size: 12px;
  font-weight: 400;
  color: var(--ui-gray, #767f90);
}

.lu-collapse-extra {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.lu-collapse-body {
  padding: 14px 16px;
  border-top: 1px solid var(--ui-light-border, #ededef);
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
