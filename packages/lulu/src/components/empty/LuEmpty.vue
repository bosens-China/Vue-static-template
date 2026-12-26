<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  title = '暂无数据',
  description = '',
  icon = 'search',
  compact = false,
} = defineProps<{
  title?: string
  description?: string
  icon?: LuIconName
  compact?: boolean
}>()

defineSlots<{
  action?: () => unknown
}>()
</script>

<template>
  <div class="lu-empty" :class="compact ? 'lu-empty--compact' : undefined">
    <span class="lu-empty-icon" aria-hidden="true">
      <LuIcon :name="icon" :size="compact ? 22 : 28" :stroke-width="1.5" />
    </span>
    <p class="lu-empty-title">{{ title }}</p>
    <p v-if="description" class="lu-empty-desc">{{ description }}</p>
    <div class="lu-empty-action">
      <slot name="action" />
    </div>
  </div>
</template>

<style scoped>
.lu-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 40px 20px;
  border: 1px dashed var(--ui-border, #d0d0d5);
  border-radius: calc(var(--ui-radius, 4px) + 2px);
  background-color: var(--ui-light, #f7f9fa);
}

.lu-empty--compact {
  padding: 24px 16px;
  gap: 6px;
}

.lu-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background-color: var(--ui-white, #ffffff);
  border: 1px solid var(--ui-light-border, #ededef);
  color: var(--ui-dark-gray, #a2a9b6);
}

.lu-empty--compact .lu-empty-icon {
  width: 38px;
  height: 38px;
}

.lu-empty-title {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.lu-empty-desc {
  margin: 0;
  max-width: 42ch;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ui-gray, #767f90);
}

.lu-empty-action {
  margin-top: 4px;

  &:empty {
    display: none;
  }
}
</style>
