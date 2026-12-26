<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'
import type { LuRadioOption, LuSize } from '../../../dist/types.js'

export type { LuRadioOption }

const {
  id = '',
  label = '',
  name = '',
  value = '',
  size = 'md',
  checked = false,
  disabled = false,
  required = false,
  options,
  defaultValue = '',
  direction = 'horizontal',
} = defineProps<{
  id?: string
  label?: string
  name?: string
  value?: string
  size?: LuSize
  checked?: boolean
  disabled?: boolean
  required?: boolean
  options?: readonly LuRadioOption[]
  defaultValue?: string
  direction?: 'horizontal' | 'vertical'
}>()

defineSlots<{
  default?: () => unknown
}>()

const fallbackId = useId()
</script>

<template>
  <div
    v-if="options && options.length > 0"
    class="lu-radio-group"
    :class="`lu-radio-group--${direction}`"
    role="radiogroup"
    :data-lu-label="label || name || undefined"
  >
    <label
      v-for="(opt, idx) in options"
      :key="opt.value"
      :for="`${id || fallbackId}-${idx}`"
      class="lu-radio"
      :class="[`lu-radio--${size}`, disabled || opt.disabled ? 'lu-radio--disabled' : '']"
    >
      <input
        :id="`${id || fallbackId}-${idx}`"
        type="radio"
        class="lu-radio-input"
        :name="name || `lu-radio-${fallbackId}`"
        :value="opt.value"
        :checked="opt.value === defaultValue"
        :disabled="disabled || opt.disabled"
        :required="required"
      />
      <span class="lu-radio-label">{{ opt.label }}</span>
    </label>
  </div>
  <label
    v-else
    :for="id || fallbackId"
    class="lu-radio"
    :class="[`lu-radio--${size}`, disabled ? 'lu-radio--disabled' : '']"
  >
    <input
      :id="id || fallbackId"
      type="radio"
      class="lu-radio-input"
      :name="name || undefined"
      :value="value"
      :checked="checked"
      :disabled="disabled"
      :required="required"
      :data-lu-label="label || name || undefined"
    />
    <span class="lu-radio-label">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>

<style scoped>
.lu-radio-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
}

.lu-radio-group--vertical {
  flex-direction: column;
  gap: 10px;
}

.lu-radio {
  --_radio-size: var(--lu-radio-size, 18px);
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

.lu-radio--sm {
  --_radio-size: var(--lu-radio-size, 15px);
  gap: 6px;
  min-height: 20px;
  font-size: calc(var(--ui-font, 14px) - 1px);
}

.lu-radio--lg {
  --_radio-size: var(--lu-radio-size, 21px);
  gap: 10px;
  min-height: 28px;
  font-size: calc(var(--ui-font, 14px) + 1px);
}

.lu-radio--disabled {
  opacity: var(--ui-opacity, 0.45);
  cursor: not-allowed;
}

.lu-radio-input {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: var(--_radio-size);
  height: var(--_radio-size);
  margin: 0;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: 50%;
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

  &::after {
    content: '';
    position: absolute;
    inset: calc(var(--_radio-size) * 0.22);
    border-radius: 50%;
    background-color: var(--ui-blue, #2a80eb);
    transform: scale(0);
    transition: transform var(--ui-animate-time, 0.2s) ease;
  }

  &:checked {
    border-color: var(--ui-blue, #2a80eb);

    &::after {
      transform: scale(1);
    }
  }
}

.lu-radio-label:empty {
  display: none;
}
</style>
