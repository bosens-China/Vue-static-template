<script setup lang="ts">
const {
  value = 0,
  max = 100,
  variant = 'primary',
  label = '',
  showValue = true,
} = defineProps<{
  value?: number
  max?: number
  variant?: 'primary' | 'success' | 'warning' | 'danger'
  label?: string
  showValue?: boolean
}>()
</script>

<template>
  <div class="lu-progress">
    <div v-if="label || showValue" class="lu-progress-header">
      <span v-if="label" class="lu-progress-label">{{ label }}</span>
      <span v-if="showValue" class="lu-progress-value"
        >{{
          Math.round(
            (Math.min(max > 0 ? max : 100, Math.max(0, value)) / (max > 0 ? max : 100)) * 100,
          )
        }}%</span
      >
    </div>
    <progress
      class="lu-progress-bar"
      :class="`lu-progress-bar--${variant}`"
      :value="Math.min(max > 0 ? max : 100, Math.max(0, value))"
      :max="max > 0 ? max : 100"
    >
      {{
        Math.round(
          (Math.min(max > 0 ? max : 100, Math.max(0, value)) / (max > 0 ? max : 100)) * 100,
        )
      }}%
    </progress>
  </div>
</template>

<style scoped>
.lu-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.lu-progress-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  line-height: 1.4;
}

.lu-progress-label {
  color: var(--ui-dark, #4c5161);
  font-weight: 500;
}

.lu-progress-value {
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}

.lu-progress-bar {
  --_bar-color: var(--ui-blue, #2a80eb);
  width: 100%;
  height: var(--lu-progress-height, 8px);
  appearance: none;
  border: 0;
  border-radius: var(--lu-progress-radius, 999px);
  background-color: var(--ui-light-border, #ededef);
  overflow: hidden;

  &::-webkit-progress-bar {
    background-color: var(--ui-light-border, #ededef);
    border-radius: var(--lu-progress-radius, 999px);
  }

  &::-webkit-progress-value {
    background-color: var(--_bar-color);
    border-radius: var(--lu-progress-radius, 999px);
    transition: width var(--ui-animate-time, 0.2s) ease;
  }

  &::-moz-progress-bar {
    background-color: var(--_bar-color);
    border-radius: var(--lu-progress-radius, 999px);
  }
}

.lu-progress-bar--success {
  --_bar-color: var(--ui-green, #1cad70);
}

.lu-progress-bar--warning {
  --_bar-color: var(--ui-orange, #f59b00);
}

.lu-progress-bar--danger {
  --_bar-color: var(--ui-red, #eb4646);
}
</style>
