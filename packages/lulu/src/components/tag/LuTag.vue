<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  variant = 'default',
  appearance = 'subtle',
  size = 'md',
  icon,
} = defineProps<{
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  appearance?: 'subtle' | 'outline' | 'solid'
  size?: 'sm' | 'md'
  icon?: LuIconName
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <span class="lu-tag" :class="[`lu-tag--${variant}`, `lu-tag--${appearance}`, `lu-tag--${size}`]">
    <LuIcon v-if="icon" :name="icon" :size="size === 'sm' ? 12 : 13" />
    <span class="lu-tag-text"><slot /></span>
  </span>
</template>

<style scoped>
.lu-tag {
  --_tag-color: var(--ui-dark, #4c5161);
  --_tag-text: var(--_tag-color);
  --_tag-solid-text: #ffffff;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid transparent;
  border-radius: var(--lu-tag-radius, var(--ui-radius, 4px));
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  vertical-align: middle;
}

.lu-tag--sm {
  height: var(--lu-tag-height, 22px);
  padding: 0 7px;
  font-size: 12px;
}

.lu-tag--md {
  height: var(--lu-tag-height, 26px);
  padding: 0 10px;
  font-size: 12.5px;
}

.lu-tag--default {
  --_tag-color: var(--ui-dark, #4c5161);
  --_tag-solid-text: var(--ui-white, #ffffff);
}

.lu-tag--primary {
  --_tag-color: var(--ui-blue, #2a80eb);
}

.lu-tag--success {
  --_tag-color: var(--ui-green, #1cad70);
  --_tag-text: color-mix(in srgb, var(--ui-green, #1cad70) 62%, var(--ui-heading, #1e2433));
}

.lu-tag--warning {
  --_tag-color: var(--ui-orange, #f59b00);
  --_tag-text: color-mix(in srgb, var(--ui-orange, #f59b00) 55%, var(--ui-heading, #1e2433));
  --_tag-solid-text: #18181b;
}

.lu-tag--danger {
  --_tag-color: var(--ui-red, #eb4646);
}

.lu-tag--subtle {
  color: var(--_tag-text);
  background-color: color-mix(in srgb, var(--_tag-color) 11%, transparent);
  border-color: color-mix(in srgb, var(--_tag-color) 24%, transparent);
}

.lu-tag--outline {
  color: var(--_tag-text);
  background-color: transparent;
  border-color: color-mix(in srgb, var(--_tag-color) 55%, var(--ui-border, #d0d0d5));
}

.lu-tag--solid {
  color: var(--_tag-solid-text, #ffffff);
  background-color: var(--_tag-color);
  border-color: var(--_tag-color);
}
</style>
