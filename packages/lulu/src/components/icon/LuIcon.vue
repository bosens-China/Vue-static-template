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
  fill,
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

const iconMeta = resolveIconMeta({ name, icon, paths, viewBox })
</script>

<template>
  <svg
    class="lu-icon"
    :viewBox="iconMeta.viewBox"
    :width="typeof size === 'number' ? size : sizeMap[size]"
    :height="typeof size === 'number' ? size : sizeMap[size]"
    :fill="fill ?? (iconMeta.filled ? 'currentColor' : 'none')"
    :stroke="iconMeta.filled ? 'none' : 'currentColor'"
    :stroke-width="iconMeta.filled ? undefined : strokeWidth"
    :stroke-linecap="iconMeta.filled ? undefined : 'round'"
    :stroke-linejoin="iconMeta.filled ? undefined : 'round'"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <slot>
      <path v-for="d in iconMeta.paths" :d="d" />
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
