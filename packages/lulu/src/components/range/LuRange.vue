<script setup lang="ts">
import { computed, useId, useTemplateRef, watchEffect } from 'vite-plugin-vue-static'
import { clampRangeValue, computeRangePercent } from '../../../dist/utils/range.js'

const {
  id = '',
  label = '',
  name = '',
  min = 0,
  max = 100,
  step = 1,
  value = 50,
  unit = '',
  disabled = false,
} = defineProps<{
  id?: string
  label?: string
  name?: string
  min?: number
  max?: number
  step?: number
  value?: number
  unit?: string
  disabled?: boolean
}>()

const fallbackValue = clampRangeValue(value, min, max, step)
const model = defineModel<number>({ default: fallbackValue })

const emit = defineEmits<{
  change: [value: number]
}>()

const fallbackId = useId()
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const clampedValue = computed(() => clampRangeValue(model.value, min, max, step))
const initialValue = clampedValue.value
const percent = computed(() => computeRangePercent(clampedValue.value, min, max))
const displayValue = computed(() => `${clampedValue.value}${unit}`)
const trackStyle = computed(() => `--_range-percent: ${percent.value}%`)

watchEffect(() => {
  const el = inputEl.value
  const next = String(clampedValue.value)
  if (el && el.value !== next) {
    el.value = next
  }
})

watchEffect((onCleanup) => {
  const form = inputEl.value?.form
  if (!form) {
    return
  }
  const onFormReset = () => {
    model.value = initialValue
    if (inputEl.value && inputEl.value.value !== String(initialValue)) {
      inputEl.value.value = String(initialValue)
    }
  }
  form.addEventListener('reset', onFormReset)
  onCleanup(() => {
    form.removeEventListener('reset', onFormReset)
  })
})

function handleInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  if (!target) {
    return
  }
  const next = clampRangeValue(Number(target.value), min, max, step)
  model.value = next
  emit('change', next)
}
</script>

<template>
  <div class="lu-range-field" :class="disabled ? 'lu-range-field--disabled' : undefined">
    <div class="lu-range-header">
      <label v-if="label" :for="id || fallbackId" class="lu-range-label">{{ label }}</label>
      <output :for="id || fallbackId" class="lu-range-output">{{ displayValue }}</output>
    </div>
    <div class="lu-range-control" :style="trackStyle">
      <input
        ref="inputEl"
        :id="id || fallbackId"
        type="range"
        class="lu-range-input"
        :name="name || undefined"
        :min="min"
        :max="max"
        :step="step"
        :value="clampedValue"
        :disabled="disabled"
        :aria-label="label || '滑块调节'"
        @input="handleInput"
      />
    </div>
    <div class="lu-range-scale">
      <span>{{ min }}{{ unit }}</span>
      <span>{{ max }}{{ unit }}</span>
    </div>
  </div>
</template>

<style scoped>
.lu-range-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.lu-range-field--disabled {
  opacity: var(--ui-opacity, 0.45);
}

.lu-range-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lu-range-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-dark, #4c5161);
}

.lu-range-output {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-blue, #2a80eb);
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}

.lu-range-control {
  position: relative;
  display: flex;
  align-items: center;
  height: 24px;
}

.lu-range-input {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  height: var(--lu-range-track-height, 6px);
  margin: 0;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--ui-blue, #2a80eb) 0%,
    var(--ui-blue, #2a80eb) var(--_range-percent, 50%),
    var(--ui-light-border, #ebeef2) var(--_range-percent, 50%),
    var(--ui-light-border, #ebeef2) 100%
  );
  outline: none;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 4px;
  }

  &:disabled {
    cursor: not-allowed;
  }

  &::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid var(--ui-blue, #2a80eb);
    background-color: var(--ui-white, #ffffff);
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.18);
    transition: transform var(--ui-animate-time, 0.2s) ease;
  }

  &::-webkit-slider-thumb:hover {
    transform: scale(1.1);
  }

  &::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid var(--ui-blue, #2a80eb);
    background-color: var(--ui-white, #ffffff);
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.18);
  }
}

.lu-range-scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
}
</style>
