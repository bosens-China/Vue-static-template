<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import type { LuSize } from '../../../dist/types.js'

const {
  id = '',
  name = '',
  size = 'md',
  placeholder = '',
  modelValue,
  value = '',
  clearable = false,
  rows = 4,
  maxlength,
  disabled = false,
  readonly = false,
  required = false,
  invalid = false,
  width = '',
  ariaLabel = '',
} = defineProps<{
  id?: string
  name?: string
  size?: LuSize
  placeholder?: string
  modelValue?: string
  value?: string
  clearable?: boolean
  rows?: number
  maxlength?: number
  disabled?: boolean
  readonly?: boolean
  required?: boolean
  invalid?: boolean
  width?: string
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  input: [value: string]
  change: [value: string]
  clear: []
}>()

const fallbackId = useId()
const textareaEl = useTemplateRef<HTMLTextAreaElement>('textareaEl')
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
    if (textareaEl.value && textareaEl.value.value !== nextVal) {
      textareaEl.value.value = nextVal
    }
  },
  { immediate: true },
)

watchEffect((onCleanup) => {
  const form = textareaEl.value?.form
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
  const target = event.target as HTMLTextAreaElement | null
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
  const target = event.target as HTMLTextAreaElement | null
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
  if (textareaEl.value) {
    textareaEl.value.value = ''
    suppressDomEvents = true
    try {
      textareaEl.value.dispatchEvent(new Event('input', { bubbles: true }))
      textareaEl.value.dispatchEvent(new Event('change', { bubbles: true }))
    } finally {
      suppressDomEvents = false
    }
    textareaEl.value.focus()
  }
  emit('update:modelValue', '')
  emit('input', '')
  emit('change', '')
  emit('clear')
}
</script>

<template>
  <div class="lu-textarea-field" :style="width ? `width: ${width}` : undefined">
    <div v-if="maxlength" class="lu-textarea-top">
      <span class="lu-textarea-limit">上限 {{ maxlength }} 字</span>
    </div>
    <div class="lu-textarea-wrap">
      <textarea
        ref="textareaEl"
        :id="id || fallbackId"
        class="lu-textarea"
        :class="[
          `lu-textarea--${size}`,
          invalid ? 'lu-textarea--error' : '',
          clearable ? 'lu-textarea--clearable' : '',
        ]"
        :name="name || undefined"
        :rows="rows"
        :maxlength="maxlength"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :required="required"
        :aria-label="ariaLabel || placeholder || name || undefined"
        :data-lu-label="ariaLabel || name || undefined"
        :aria-invalid="invalid ? 'true' : undefined"
        @input="handleInput"
        @change="handleChange"
        >{{ initialValue }}</textarea>
      <button
        v-if="clearable"
        v-show="showClear"
        type="button"
        class="lu-textarea-clear"
        aria-label="清空内容"
        @click="handleClear"
      >
        <LuIcon name="x" :size="14" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.lu-textarea-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.lu-textarea-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lu-textarea-limit {
  margin-left: auto;
  font-size: 12px;
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
}

.lu-textarea-wrap {
  position: relative;
  width: 100%;
}

.lu-textarea {
  display: block;
  width: 100%;
  padding: var(--lu-textarea-padding, 10px 12px);
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-textarea-radius, var(--ui-radius, 4px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  font-family: inherit;
  font-size: var(--ui-font, 14px);
  line-height: 1.55;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease;

  &::placeholder {
    color: var(--ui-dark-gray, #a2a9b6);
  }

  &:hover:not(:disabled) {
    border-color: var(--ui-dark-border, #ababaf);
  }

  &:focus:not(:disabled) {
    border-color: var(--ui-blue, #2a80eb);
    box-shadow: 0 0 0 3px var(--ui-focus-ring, rgba(42, 128, 235, 0.16));
  }

  &:disabled {
    background-color: var(--ui-disabled-bg, #f5f7fa);
    opacity: 0.72;
    cursor: not-allowed;
  }
}

.lu-textarea--sm {
  padding: var(--lu-textarea-padding, 7px 10px);
  font-size: calc(var(--ui-font, 14px) - 1px);
}

.lu-textarea--lg {
  padding: var(--lu-textarea-padding, 12px 14px);
  font-size: calc(var(--ui-font, 14px) + 1px);
}

.lu-textarea--error {
  border-color: var(--ui-red, #eb4646);

  &:hover:not(:disabled) {
    border-color: var(--ui-red, #eb4646);
  }

  &:focus:not(:disabled) {
    border-color: var(--ui-red, #eb4646);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-red, #eb4646) 20%, transparent);
  }
}

.lu-textarea--clearable {
  padding-right: 34px;
}

.lu-textarea-clear {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ui-gray, #767f90);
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
</style>
