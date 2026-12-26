<script setup lang="ts">
import { formatBadgeCount } from '../../../dist/utils/display.js'

const {
  count,
  text = '',
  max = 99,
  dot = false,
  showZero = false,
  hidden = false,
  variant = 'danger',
  offsetX = 0,
  offsetY = 0,
} = defineProps<{
  count?: number
  text?: string
  max?: number
  dot?: boolean
  showZero?: boolean
  hidden?: boolean
  variant?: 'danger' | 'primary' | 'success' | 'warning' | 'default'
  offsetX?: number
  offsetY?: number
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <span class="lu-badge">
    <span class="lu-badge-anchor"><slot /></span>
    <sup
      v-if="!hidden && (dot || Boolean(text || formatBadgeCount(count, max, showZero)))"
      class="lu-badge-sup"
      :class="[`lu-badge-sup--${variant}`, dot ? 'lu-badge-sup--dot' : '']"
      :style="
        offsetX !== 0 || offsetY !== 0
          ? `--_badge-ox: ${offsetX}px; --_badge-oy: ${offsetY}px`
          : undefined
      "
    >
      <template v-if="!dot">{{ text || formatBadgeCount(count, max, showZero) }}</template>
    </sup>
  </span>
</template>

<style scoped>
.lu-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
}

.lu-badge-anchor {
  display: inline-flex;
  align-items: center;
}

.lu-badge-anchor:empty {
  display: none;
}

.lu-badge-sup {
  position: absolute;
  top: calc(0px + var(--_badge-oy, 0px));
  right: calc(0px - var(--_badge-ox, 0px));
  z-index: 2;
  transform: translate(45%, -45%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--lu-badge-height, 18px);
  height: var(--lu-badge-height, 18px);
  padding: 0 5px;
  border-radius: 999px;
  border: 2px solid var(--ui-page-bg, #ffffff);
  font-family: var(--ui-font-mono, monospace);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
  color: #ffffff;
  background-color: var(--ui-red, #eb4646);
  pointer-events: none;
}

.lu-badge-anchor:empty + .lu-badge-sup {
  position: static;
  transform: none;
  border: 0;
  pointer-events: auto;
}

.lu-badge-sup--dot {
  min-width: 10px;
  width: 10px;
  height: 10px;
  padding: 0;
}

.lu-badge-sup--primary {
  background-color: var(--ui-blue, #2a80eb);
}

.lu-badge-sup--success {
  background-color: var(--ui-green, #1cad70);
}

.lu-badge-sup--warning {
  background-color: var(--ui-orange, #f59b00);
  color: #18181b;
}

.lu-badge-sup--default {
  background-color: var(--ui-gray, #767f90);
}
</style>
