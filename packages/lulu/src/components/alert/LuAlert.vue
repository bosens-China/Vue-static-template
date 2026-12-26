<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  variant = 'info',
  title = '',
  description = '',
  showIcon = true,
} = defineProps<{
  variant?: 'info' | 'success' | 'warning' | 'danger'
  title?: string
  description?: string
  showIcon?: boolean
}>()

defineSlots<{
  default?: () => unknown
  actions?: () => unknown
}>()

const iconMap: Record<'info' | 'success' | 'warning' | 'danger', LuIconName> = {
  info: 'info',
  success: 'check-circle',
  warning: 'alert-triangle',
  danger: 'alert-circle',
}
</script>

<template>
  <div
    class="lu-alert"
    :class="`lu-alert--${variant}`"
    :role="variant === 'danger' || variant === 'warning' ? 'alert' : 'status'"
  >
    <span v-if="showIcon" class="lu-alert-icon" aria-hidden="true">
      <LuIcon :name="iconMap[variant]" :size="18" />
    </span>
    <div class="lu-alert-content">
      <div v-if="title" class="lu-alert-title">{{ title }}</div>
      <div class="lu-alert-desc">
        <slot>{{ description }}</slot>
      </div>
    </div>
    <div class="lu-alert-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.lu-alert {
  --_alert-tone: var(--ui-blue, #2a80eb);
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: var(--lu-alert-padding, 14px 16px);
  border: 1px solid color-mix(in srgb, var(--_alert-tone) 30%, var(--ui-border, #d0d0d5));
  border-radius: var(--lu-alert-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: color-mix(in srgb, var(--_alert-tone) 7%, var(--ui-white, #ffffff));
  color: var(--ui-dark, #4c5161);
}

.lu-alert--info {
  --_alert-tone: var(--ui-blue, #2a80eb);
}

.lu-alert--success {
  --_alert-tone: var(--ui-green, #1cad70);
}

.lu-alert--warning {
  --_alert-tone: var(--ui-orange, #f59b00);
}

.lu-alert--danger {
  --_alert-tone: var(--ui-red, #eb4646);
}

.lu-alert-icon {
  display: inline-flex;
  align-items: center;
  padding-top: 2px;
  color: var(--_alert-tone);
  flex-shrink: 0;
}

.lu-alert-content {
  flex: 1 1 auto;
  min-width: 0;
}

.lu-alert-title {
  margin: 0 0 2px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--ui-heading, #1e2433);
}

.lu-alert-desc {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--ui-dark, #4c5161);
}

.lu-alert-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;

  &:empty {
    display: none;
  }
}
</style>
