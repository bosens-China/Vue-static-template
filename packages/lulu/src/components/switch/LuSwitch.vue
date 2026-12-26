<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch, watchEffect } from 'vite-plugin-vue-static'
import type { LuSize } from '../../../dist/types.js'

const {
  id = '',
  label = '',
  name = '',
  value = 'on',
  size = 'md',
  modelValue,
  checked = false,
  disabled = false,
  required = false,
  onLabel = '已开启',
  offLabel = '已关闭',
  showStatus = false,
} = defineProps<{
  id?: string
  label?: string
  name?: string
  value?: string
  size?: LuSize
  modelValue?: boolean
  checked?: boolean
  disabled?: boolean
  required?: boolean
  onLabel?: string
  offLabel?: string
  showStatus?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [checked: boolean]
  change: [checked: boolean]
}>()

const fallbackId = useId()
const switchInput = useTemplateRef<HTMLInputElement>('switchInput')
const initialChecked = modelValue ?? checked
const enabled = ref(initialChecked)
const ariaChecked = computed(() => (enabled.value ? 'true' : 'false'))
const statusText = computed(() => (enabled.value ? onLabel : offLabel))

watchEffect(() => {
  const el = switchInput.value
  if (el && el.checked !== enabled.value) {
    el.checked = enabled.value
  }
})

watch(
  () => modelValue,
  (nextChecked) => {
    if (nextChecked === undefined) {
      return
    }
    const normalized = Boolean(nextChecked)
    if (normalized !== enabled.value) {
      enabled.value = normalized
    }
    if (switchInput.value && switchInput.value.checked !== normalized) {
      switchInput.value.checked = normalized
    }
  },
  { immediate: true },
)

watchEffect((onCleanup) => {
  const form = switchInput.value?.form
  if (!form) {
    return
  }
  const onFormReset = () => {
    enabled.value = initialChecked
    if (switchInput.value) {
      switchInput.value.checked = initialChecked
    }
  }
  form.addEventListener('reset', onFormReset)
  onCleanup(() => {
    form.removeEventListener('reset', onFormReset)
  })
})

function handleToggle() {
  if (disabled) {
    return
  }
  enabled.value = !enabled.value
  if (switchInput.value) {
    switchInput.value.checked = enabled.value
    switchInput.value.dispatchEvent(new Event('change', { bubbles: true }))
  }
  emit('update:modelValue', enabled.value)
  emit('change', enabled.value)
}
</script>

<template>
  <div class="lu-switch-field">
    <div
      class="lu-switch-wrap"
      :class="[`lu-switch-wrap--${size}`, disabled ? 'lu-switch-wrap--disabled' : '']"
    >
      <input
        ref="switchInput"
        type="checkbox"
        class="lu-switch-native"
        :name="name || undefined"
        :value="value"
        :checked="initialChecked"
        :disabled="disabled"
        :required="required"
        :data-lu-label="label || name || undefined"
        tabindex="-1"
        aria-hidden="true"
      />
      <button
        :id="id || fallbackId"
        type="button"
        role="switch"
        :aria-checked="ariaChecked"
        :aria-label="label || statusText"
        :disabled="disabled"
        class="lu-switch"
        :class="{ 'lu-switch--on': enabled }"
        @click="handleToggle"
      >
        <span class="lu-switch-thumb" aria-hidden="true"></span>
      </button>
      <span v-if="label" class="lu-switch-label" @click="handleToggle">{{ label }}</span>
      <span v-if="showStatus" class="lu-switch-status">{{ statusText }}</span>
    </div>
  </div>
</template>

<style scoped>
.lu-switch-field {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  vertical-align: middle;
}
.lu-switch-wrap {
  --_sw-w: var(--lu-switch-width, 44px);
  --_sw-h: var(--lu-switch-height, 24px);
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  vertical-align: middle;
}

.lu-switch-native {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
  pointer-events: none;
}

.lu-switch-wrap--sm {
  --_sw-w: var(--lu-switch-width, 36px);
  --_sw-h: var(--lu-switch-height, 20px);
  gap: 8px;
}

.lu-switch-wrap--lg {
  --_sw-w: var(--lu-switch-width, 52px);
  --_sw-h: var(--lu-switch-height, 28px);
  gap: 12px;
}

.lu-switch-wrap--disabled {
  opacity: var(--ui-opacity, 0.45);
}

.lu-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: var(--_sw-w);
  height: var(--_sw-h);
  padding: 2px;
  border: 0;
  border-radius: 999px;
  background-color: var(--ui-dark-gray, #a2a9b6);
  cursor: pointer;
  flex-shrink: 0;
  box-sizing: border-box;
  transition: background-color var(--ui-animate-time, 0.2s) ease;

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: not-allowed;
  }

  &.lu-switch--on {
    background-color: var(--ui-blue, #2a80eb);

    .lu-switch-thumb {
      transform: translateX(calc(var(--_sw-w) - var(--_sw-h)));
    }
  }
}

.lu-switch-thumb {
  width: calc(var(--_sw-h) - 4px);
  height: calc(var(--_sw-h) - 4px);
  border-radius: 50%;
  background-color: #ffffff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25);
  transition: transform var(--ui-animate-time, 0.2s) cubic-bezier(0.16, 1, 0.3, 1);
}

.lu-switch-label {
  font-size: var(--ui-font, 14px);
  color: var(--ui-dark, #4c5161);
  cursor: pointer;
  user-select: none;
}

.lu-switch-wrap--sm .lu-switch-label {
  font-size: calc(var(--ui-font, 14px) - 1px);
}

.lu-switch-wrap--lg .lu-switch-label {
  font-size: calc(var(--ui-font, 14px) + 1px);
}

.lu-switch-status {
  font-size: 12px;
  color: var(--ui-gray, #767f90);
  white-space: nowrap;
}
</style>
