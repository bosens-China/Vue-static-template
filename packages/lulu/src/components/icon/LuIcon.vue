<script setup lang="ts">
import {
  resolveIconMeta,
  type LuIconDefinition,
  type LuIconName,
} from '../../../dist/utils/icons.js'

const {
  name = 'info',
  icon,
  paths,
  viewBox,
  size = 18,
  strokeWidth = 1.8,
  fill = 'none',
  label = '',
} = defineProps<{
  name?: LuIconName
  icon?: LuIconDefinition
  paths?: string | readonly string[]
  viewBox?: string
  size?: number | 'sm' | 'md' | 'lg'
  strokeWidth?: number
  fill?: string
  label?: string
}>()

defineSlots<{
  default?: () => unknown
}>()

const sizeMap: Record<'sm' | 'md' | 'lg', number> = {
  sm: 15,
  md: 18,
  lg: 22,
}
</script>

<template>
  <svg
    class="lu-icon"
    :viewBox="resolveIconMeta({ name, icon, paths, viewBox }).viewBox"
    :width="typeof size === 'number' ? size : sizeMap[size]"
    :height="typeof size === 'number' ? size : sizeMap[size]"
    :fill="fill"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <slot>
      <path v-for="d in resolveIconMeta({ name, icon, paths, viewBox }).paths" :d="d" />
    </slot>
  </svg>
</template>

<style scoped>
.lu-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
  color: currentColor;
}
</style>
