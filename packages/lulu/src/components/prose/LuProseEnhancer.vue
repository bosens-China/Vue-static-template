<script setup lang="ts">
import { useTemplateRef, watchEffect } from 'vite-plugin-vue-static'
import { initProseCodeCopy, initProseImageZoom } from '../../../dist/utils/prose.js'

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

const proseEl = useTemplateRef<HTMLDivElement>('proseEl')

watchEffect((onCleanup) => {
  const el = proseEl.value
  const shouldCopy = copyable
  const shouldZoom = zoomable
  if (!el) {
    return
  }
  const cleanups: Array<() => void> = []
  if (shouldCopy) {
    cleanups.push(initProseCodeCopy(el))
  }
  if (shouldZoom) {
    cleanups.push(initProseImageZoom(el))
  }
  onCleanup(() => {
    for (const fn of cleanups) {
      fn()
    }
  })
})
</script>

<template>
  <div
    v-if="html"
    ref="proseEl"
    class="lu-prose"
    :class="size !== 'md' ? `lu-prose--${size}` : undefined"
    :style="maxWidth ? `max-width: ${maxWidth}` : undefined"
    v-html="html"
  />
  <div
    v-else
    ref="proseEl"
    class="lu-prose"
    :class="size !== 'md' ? `lu-prose--${size}` : undefined"
    :style="maxWidth ? `max-width: ${maxWidth}` : undefined"
  >
    <slot />
  </div>
</template>
