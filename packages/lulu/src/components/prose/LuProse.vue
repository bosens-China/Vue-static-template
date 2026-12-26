<script setup lang="ts">
import '../../prose.css'
import LuProseEnhancer from './LuProseEnhancer.vue'

const {
  size = 'md',
  maxWidth = '',
  html = '',
  copyable = false,
  zoomable = false,
} = defineProps<{
  size?: 'sm' | 'md' | 'lg'
  maxWidth?: string
  html?: string
  copyable?: boolean
  zoomable?: boolean
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <LuProseEnhancer
    v-if="copyable || zoomable"
    :size="size"
    :max-width="maxWidth"
    :html="html"
    :copyable="copyable"
    :zoomable="zoomable"
  >
    <slot />
  </LuProseEnhancer>
  <div
    v-else-if="html"
    class="lu-prose"
    :class="size !== 'md' ? `lu-prose--${size}` : undefined"
    :style="maxWidth ? `max-width: ${maxWidth}` : undefined"
    v-html="html"
  />
  <div
    v-else
    class="lu-prose"
    :class="size !== 'md' ? `lu-prose--${size}` : undefined"
    :style="maxWidth ? `max-width: ${maxWidth}` : undefined"
  >
    <slot />
  </div>
</template>
