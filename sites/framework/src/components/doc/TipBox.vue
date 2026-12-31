<script setup lang="ts">
const {
  title,
  bodyHtml = '',
  variant = 'accent',
} = defineProps<{
  title: string
  bodyHtml?: string
  variant?: 'accent' | 'default' | 'warning' | 'destructive'
}>()

defineSlots<{
  default?: () => unknown
}>()

const variantClass =
  variant === 'destructive'
    ? 'is-danger'
    : variant === 'warning'
      ? 'is-warning'
      : variant === 'default'
        ? 'is-default'
        : undefined
</script>

<template>
  <aside class="fw-tip" :class="variantClass">
    <div class="fw-tip-head">
      <svg class="fw-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path
          v-if="variant === 'destructive'"
          d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2ZM12 8v4M12 16h.01"
        />
        <path
          v-else-if="variant === 'warning'"
          d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4M12 17h.01"
        />
        <path
          v-else-if="variant === 'default'"
          d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 16v-4M12 8h.01"
        />
        <path v-else d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4" />
      </svg>
      <span>{{ title }}</span>
    </div>
    <div v-if="bodyHtml" class="fw-tip-body" v-html="bodyHtml"></div>
    <div v-else class="fw-tip-body"><slot /></div>
  </aside>
</template>
