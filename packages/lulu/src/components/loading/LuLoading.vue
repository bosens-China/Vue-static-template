<script setup lang="ts">
const {
  size = 'md',
  label = '加载中...',
  overlay = false,
  loading = true,
  primary = true,
} = defineProps<{
  size?: 'sm' | 'md' | 'lg'
  label?: string
  overlay?: boolean
  loading?: boolean
  primary?: boolean
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <div v-if="overlay" class="lu-loading-host">
    <div
      class="lu-loading-content"
      :class="loading ? 'lu-loading-content--inert' : undefined"
      :inert="loading || undefined"
    >
      <slot />
    </div>
    <div
      v-if="loading"
      class="lu-loading lu-loading--overlay"
      :class="[`lu-loading--${size}`, primary ? 'lu-loading--primary' : '']"
      role="status"
      aria-live="polite"
      :aria-label="label ? undefined : '加载中'"
    >
      <span class="lu-loading-ring" aria-hidden="true"></span>
      <span v-if="label" class="lu-loading-text">{{ label }}</span>
    </div>
  </div>
  <span
    v-else-if="loading"
    class="lu-loading"
    :class="[`lu-loading--${size}`, primary ? 'lu-loading--primary' : '']"
    role="status"
    aria-live="polite"
    :aria-label="label ? undefined : '加载中'"
  >
    <span class="lu-loading-ring" aria-hidden="true"></span>
    <span v-if="label" class="lu-loading-text">{{ label }}</span>
  </span>
</template>

<style scoped>
.lu-loading-host {
  position: relative;
  border-radius: var(--ui-radius, 4px);
  overflow: hidden;
}

.lu-loading-content--inert {
  opacity: 0.45;
  pointer-events: none;
  user-select: none;
}

.lu-loading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--ui-gray, #767f90);
  font-size: var(--ui-font, 14px);
  line-height: var(--ui-line-height, 20px);
}

.lu-loading--primary .lu-loading-ring {
  border-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 22%, transparent);
  border-top-color: var(--ui-blue, #2a80eb);
}

.lu-loading--overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background-color: color-mix(in srgb, var(--ui-white, #ffffff) 78%, transparent);
  backdrop-filter: blur(1px);
  z-index: 2;
}

.lu-loading-ring {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2.5px solid var(--ui-border, #d0d0d5);
  border-top-color: var(--ui-dark, #4c5161);
  animation: lu-loading-spin 0.85s linear infinite;
  flex-shrink: 0;
}

.lu-loading--sm .lu-loading-ring {
  width: 16px;
  height: 16px;
  border-width: 2px;
}

.lu-loading--lg .lu-loading-ring {
  width: 32px;
  height: 32px;
  border-width: 3px;
}

.lu-loading-text {
  color: var(--ui-dark, #4c5161);
  font-size: 13px;
}

@keyframes lu-loading-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
