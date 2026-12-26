<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'
import type { LuSize } from '../../../dist/types.js'

const {
  id = '',
  name = '',
  type = 'text',
  size = 'md',
  placeholder = '',
  modelValue,
  value = '',
  clearable = false,
  disabled = false,
  readonly = false,
  required = false,
  invalid = false,
  minlength,
  maxlength,
  min,
  max,
  pattern,
  prefixIcon,
  suffixIcon,
  width = '',
  ariaLabel = '',
  autocomplete = '',
  inputmode,
} = defineProps<{
  id?: string
  name?: string
  type?: 'text' | 'email' | 'password' | 'search' | 'url' | 'number' | 'tel'
  size?: LuSize
  placeholder?: string
  modelValue?: string
  value?: string
  clearable?: boolean
  disabled?: boolean
  readonly?: boolean
  required?: boolean
  invalid?: boolean
  minlength?: number
  maxlength?: number
  min?: number
  max?: number
  pattern?: string
  prefixIcon?: LuIconName
  suffixIcon?: LuIconName
  width?: string
  ariaLabel?: string
  autocomplete?: string
  inputmode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search'
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  input: [value: string]
  change: [value: string]
  clear: []
}>()

defineSlots<{
  prefix?: () => unknown
  suffix?: () => unknown
}>()

const fallbackId = useId()
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const initialValue = modelValue ?? value
const currentValue = ref(initialValue)
const showClear = computed(
  () => clearable && !disabled && !readonly && currentValue.value.length > 0,
)
let suppressDomEvents = false

watch(
  () => modelValue,
  (nextVal) => {
    if (nextVal === undefined) {
      return
    }
    if (nextVal !== currentValue.value) {
      currentValue.value = nextVal
    }
    if (inputEl.value && inputEl.value.value !== nextVal) {
      inputEl.value.value = nextVal
    }
  },
  { immediate: true },
)

watchEffect((onCleanup) => {
  const form = inputEl.value?.form
  if (!form) {
    return
  }
  const onFormReset = () => {
    currentValue.value = initialValue
    if (modelValue !== undefined && modelValue !== initialValue) {
      emit('update:modelValue', initialValue)
    }
  }
  form.addEventListener('reset', onFormReset)
  onCleanup(() => {
    form.removeEventListener('reset', onFormReset)
  })
})

function handleInput(event: Event) {
  if (suppressDomEvents) {
    return
  }
  const target = event.target as HTMLInputElement | null
  if (!target) {
    return
  }
  currentValue.value = target.value
  emit('update:modelValue', target.value)
  emit('input', target.value)
}

function handleChange(event: Event) {
  if (suppressDomEvents) {
    return
  }
  const target = event.target as HTMLInputElement | null
  if (!target) {
    return
  }
  currentValue.value = target.value
  emit('change', target.value)
}

function handleClear() {
  if (disabled || readonly) {
    return
  }
  currentValue.value = ''
  if (inputEl.value) {
    inputEl.value.value = ''
    suppressDomEvents = true
    try {
      inputEl.value.dispatchEvent(new Event('input', { bubbles: true }))
      inputEl.value.dispatchEvent(new Event('change', { bubbles: true }))
    } finally {
      suppressDomEvents = false
    }
    inputEl.value.focus()
  }
  emit('update:modelValue', '')
  emit('input', '')
  emit('change', '')
  emit('clear')
}
</script>

<template>
  <div class="lu-field" :style="width ? `width: ${width}` : undefined">
    <div
      class="lu-input-box"
      :class="[
        `lu-input-box--${size}`,
        invalid ? 'lu-input-box--error' : '',
        disabled ? 'lu-input-box--disabled' : '',
      ]"
    >
      <span v-if="prefixIcon" class="lu-input-icon" aria-hidden="true">
        <LuIcon :name="prefixIcon" :size="16" />
      </span>
      <span class="lu-input-affix lu-input-prefix"><slot name="prefix" /></span>
      <input
        ref="inputEl"
        :id="id || fallbackId"
        class="lu-input"
        :class="clearable ? 'lu-input--clearable' : undefined"
        :type="type"
        :name="name || undefined"
        :value="initialValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :required="required"
        :minlength="minlength"
        :maxlength="maxlength"
        :min="min"
        :max="max"
        :pattern="pattern"
        :autocomplete="autocomplete || undefined"
        :inputmode="inputmode"
        :aria-label="ariaLabel || placeholder || name || undefined"
        :data-lu-label="ariaLabel || name || undefined"
        :aria-invalid="invalid ? 'true' : undefined"
        @input="handleInput"
        @change="handleChange"
      />
      <button
        v-if="clearable"
        v-show="showClear"
        type="button"
        class="lu-input-clear"
        aria-label="清空输入"
        @click="handleClear"
      >
        <LuIcon name="x" :size="14" />
      </button>
      <span class="lu-input-affix lu-input-suffix"><slot name="suffix" /></span>
      <span v-if="suffixIcon" class="lu-input-icon" aria-hidden="true">
        <LuIcon :name="suffixIcon" :size="16" />
      </span>
    </div>
  </div>
</template>

<style scoped>
.lu-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.lu-input-box {
  display: flex;
  align-items: center;
  height: var(--lu-input-height, var(--ui-component-height, 40px));
  padding: 0 var(--lu-input-padding-x, 11px);
  gap: 7px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-input-radius, var(--ui-radius, 4px));
  background-color: var(--ui-white, #ffffff);
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease;

  &:hover:not(.lu-input-box--disabled):not(:has(.lu-input:disabled)) {
    border-color: var(--ui-dark-border, #ababaf);
  }

  &:focus-within:not(.lu-input-box--disabled):not(:has(.lu-input:disabled)) {
    border-color: var(--ui-blue, #2a80eb);
    box-shadow: 0 0 0 3px var(--ui-focus-ring, rgba(42, 128, 235, 0.16));
  }
}

.lu-input-box--sm {
  height: var(--lu-input-height, calc(var(--ui-component-height, 40px) - 8px));
  padding: 0 var(--lu-input-padding-x, 9px);
}

.lu-input-box--lg {
  height: var(--lu-input-height, calc(var(--ui-component-height, 40px) + 6px));
  padding: 0 var(--lu-input-padding-x, 14px);
}

.lu-input-box--error {
  border-color: var(--ui-red, #eb4646);

  &:hover:not(.lu-input-box--disabled):not(:has(.lu-input:disabled)) {
    border-color: var(--ui-red, #eb4646);
  }

  &:focus-within:not(.lu-input-box--disabled):not(:has(.lu-input:disabled)) {
    border-color: var(--ui-red, #eb4646);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-red, #eb4646) 20%, transparent);
  }
}

.lu-input-box--disabled,
.lu-input-box:has(.lu-input:disabled) {
  background-color: var(--ui-disabled-bg, #f5f7fa);
  border-color: var(--ui-light-border, #ededef);
  cursor: not-allowed;
}

.lu-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--ui-dark, #4c5161);
  font-family: inherit;
  font-size: var(--ui-font, 14px);
  outline: none;

  &::placeholder {
    color: var(--ui-dark-gray, #a2a9b6);
  }

  &:disabled {
    color: var(--ui-gray, #767f90);
    cursor: not-allowed;
  }
}

.lu-input--clearable::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.lu-input-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ui-gray, #767f90);
  flex-shrink: 0;
  cursor: pointer;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    background-color: var(--ui-light, #f7f9fa);
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 1px;
  }
}

.lu-input-icon {
  display: inline-flex;
  align-items: center;
  color: var(--ui-gray, #767f90);
  flex-shrink: 0;
}

.lu-input-affix {
  display: inline-flex;
  align-items: center;
  color: var(--ui-gray, #767f90);
  font-size: 13px;
  white-space: nowrap;

  &:empty {
    display: none;
  }
}
</style>
