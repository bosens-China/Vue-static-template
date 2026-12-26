<script setup lang="ts">
import { ref, useId } from 'vite-plugin-vue-static'
import type { LuCheckboxOption, LuSize } from '../../../dist/types.js'

export type { LuCheckboxOption }

const {
  id = '',
  label = '',
  name = '',
  value = 'on',
  size = 'md',
  checked = false,
  disabled = false,
  indeterminate = false,
  required = false,
  options,
  defaultValues = [],
  direction = 'horizontal',
} = defineProps<{
  id?: string
  label?: string
  name?: string
  value?: string
  size?: LuSize
  checked?: boolean
  disabled?: boolean
  indeterminate?: boolean
  required?: boolean
  options?: readonly LuCheckboxOption[]
  defaultValues?: readonly string[]
  direction?: 'horizontal' | 'vertical'
}>()

defineSlots<{
  default?: () => unknown
}>()

const fallbackId = useId()
const isIndeterminate = ref(indeterminate)

function clearIndeterminate() {
  isIndeterminate.value = false
}
</script>

<template>
  <div
    v-if="options && options.length > 0"
    class="lu-checkbox-group"
    :class="`lu-checkbox-group--${direction}`"
    role="group"
    :data-lu-required="required ? 'true' : undefined"
    :data-lu-label="label || name || undefined"
  >
    <label
      v-for="(opt, idx) in options"
      :key="opt.value"
      :for="`${id || fallbackId}-${idx}`"
      class="lu-checkbox"
      :class="[`lu-checkbox--${size}`, disabled || opt.disabled ? 'lu-checkbox--disabled' : '']"
    >
      <input
        :id="`${id || fallbackId}-${idx}`"
        type="checkbox"
        class="lu-checkbox-input"
        :name="name || undefined"
        :value="opt.value"
        :checked="defaultValues.includes(opt.value)"
        :disabled="disabled || opt.disabled"
      />
      <span class="lu-checkbox-label">{{ opt.label }}</span>
    </label>
  </div>
  <label
    v-else
    :for="id || fallbackId"
    class="lu-checkbox"
    :class="[`lu-checkbox--${size}`, disabled ? 'lu-checkbox--disabled' : '']"
  >
    <input
      v-if="indeterminate"
      :id="id || fallbackId"
      type="checkbox"
      class="lu-checkbox-input"
      :class="{ 'lu-checkbox-input--indeterminate': isIndeterminate }"
      :name="name || undefined"
      :value="value"
      :checked="checked"
      :disabled="disabled"
      :required="required"
      :data-lu-label="label || name || undefined"
      :aria-checked="isIndeterminate ? 'mixed' : undefined"
      @change="clearIndeterminate"
    />
    <input
      v-else
      :id="id || fallbackId"
      type="checkbox"
      class="lu-checkbox-input"
      :name="name || undefined"
      :value="value"
      :checked="checked"
      :disabled="disabled"
      :required="required"
      :data-lu-label="label || name || undefined"
    />
    <span class="lu-checkbox-label">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>

<style scoped>
.lu-checkbox-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
}

.lu-checkbox-group--vertical {
  flex-direction: column;
  gap: 10px;
}

.lu-checkbox {
  --_cb-size: var(--lu-checkbox-size, 18px);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 24px;
  color: var(--ui-dark, #4c5161);
  font-size: var(--ui-font, 14px);
  line-height: var(--ui-line-height, 20px);
  cursor: pointer;
  user-select: none;
}

.lu-checkbox--sm {
  --_cb-size: var(--lu-checkbox-size, 15px);
  gap: 6px;
  min-height: 20px;
  font-size: calc(var(--ui-font, 14px) - 1px);
}

.lu-checkbox--lg {
  --_cb-size: var(--lu-checkbox-size, 21px);
  gap: 10px;
  min-height: 28px;
  font-size: calc(var(--ui-font, 14px) + 1px);
}

.lu-checkbox--disabled {
  opacity: var(--ui-opacity, 0.45);
  cursor: not-allowed;
}

.lu-checkbox-input {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: var(--_cb-size);
  height: var(--_cb-size);
  margin: 0;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-checkbox-radius, var(--ui-radius, 4px));
  background-color: var(--ui-white, #ffffff);
  cursor: inherit;
  flex-shrink: 0;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease;

  &:hover:not(:disabled) {
    border-color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }

  &:checked {
    border-color: var(--ui-blue, #2a80eb);
    background-color: var(--ui-blue, #2a80eb);
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 16 16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M3.2 8.2L6.4 11.4L12.8 4.6' fill='none' stroke='%23ffffff' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    background-position: center;
    background-repeat: no-repeat;
    background-size: calc(var(--_cb-size) * 0.72) calc(var(--_cb-size) * 0.72);
  }

  &.lu-checkbox-input--indeterminate:not(:checked) {
    border-color: var(--ui-blue, #2a80eb);
    background-color: var(--ui-blue, #2a80eb);
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 16 16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M3.5 8H12.5' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round'/%3E%3C/svg%3E");
    background-position: center;
    background-repeat: no-repeat;
    background-size: calc(var(--_cb-size) * 0.72) calc(var(--_cb-size) * 0.72);
  }
}

.lu-checkbox-label:empty {
  display: none;
}
</style>
