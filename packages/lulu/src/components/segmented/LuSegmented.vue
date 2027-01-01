<script setup lang="ts">
import { ref, useId, useTemplateRef, watch, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import type { LuSegmentedOption, LuSize } from '../../../dist/types.js'

export type { LuSegmentedOption }

const {
  options = [],
  defaultValue = '',
  name = '',
  size = 'md',
  block = false,
  disabled = false,
  ariaLabel = '分段选项',
} = defineProps<{
  options?: readonly LuSegmentedOption[]
  defaultValue?: string
  name?: string
  size?: LuSize
  block?: boolean
  disabled?: boolean
  ariaLabel?: string
}>()

const model = defineModel<string>()

const emit = defineEmits<{
  change: [value: string]
}>()

const groupId = useId()
const rootEl = useTemplateRef<HTMLDivElement>('rootEl')
const staticDefaultOpt = defaultValue
  ? options.find((opt) => opt.value === defaultValue && !opt.disabled)
  : undefined
const staticInitValue = (staticDefaultOpt ?? options.find((opt) => !opt.disabled))?.value ?? ''
const activeValue = ref('')
let controlled = model.value !== undefined

function getRadioInputs(): HTMLInputElement[] {
  return rootEl.value
    ? Array.from(rootEl.value.querySelectorAll<HTMLInputElement>('input.lu-segmented-input'))
    : []
}

function resolveInitialDomValue(preferred = ''): string {
  const inputs = getRadioInputs()
  if (preferred) {
    const matched = inputs.find((input) => input.value === preferred && !input.disabled)
    if (matched) return preferred
  }
  const defaultChecked = inputs.find((input) => input.defaultChecked && !input.disabled)
  if (defaultChecked) return defaultChecked.value
  return inputs.find((input) => !input.disabled)?.value ?? ''
}

function syncRadioChecked(val: string) {
  getRadioInputs().forEach((input) => {
    const isAct = input.value === val && !input.disabled
    input.checked = isAct
    input.closest('.lu-segmented-item')?.classList.toggle('lu-segmented-item--active', isAct)
  })
}

watch(
  [() => model.value, () => defaultValue, () => rootEl.value],
  ([nextVal, nextDefault]) => {
    if (!rootEl.value) return
    if (nextVal !== undefined) {
      if (nextVal !== activeValue.value) controlled = true
      const matched = getRadioInputs().find((input) => input.value === nextVal && !input.disabled)
      if (!matched) return
      if (nextVal !== activeValue.value) activeValue.value = nextVal
      syncRadioChecked(nextVal)
      return
    }
    const target = activeValue.value || resolveInitialDomValue(nextDefault)
    activeValue.value = target
    syncRadioChecked(target)
  },
  { immediate: true },
)

watchEffect((onCleanup) => {
  const form =
    rootEl.value?.querySelector<HTMLInputElement>('input')?.form ?? rootEl.value?.closest('form')
  if (!form) {
    return
  }
  const onFormReset = () => {
    const next =
      controlled && model.value !== undefined ? model.value : resolveInitialDomValue(defaultValue)
    activeValue.value = next
    if (!controlled) {
      model.value = undefined
    }
    queueMicrotask(() => {
      syncRadioChecked(activeValue.value)
    })
  }
  form.addEventListener('reset', onFormReset)
  onCleanup(() => {
    form.removeEventListener('reset', onFormReset)
  })
})

function handleGroupChange(event: Event) {
  const target = event.target
  if (!(target instanceof HTMLInputElement) || target.type !== 'radio') {
    return
  }
  if (disabled || target.disabled) {
    syncRadioChecked(activeValue.value)
    return
  }
  activeValue.value = target.value
  model.value = target.value
  syncRadioChecked(target.value)
  emit('change', target.value)
}
</script>

<template>
  <div
    ref="rootEl"
    class="lu-segmented"
    :class="[
      `lu-segmented--${size}`,
      block ? 'lu-segmented--block' : '',
      disabled ? 'lu-segmented--disabled' : '',
    ]"
    role="radiogroup"
    :aria-label="ariaLabel"
    @change="handleGroupChange"
  >
    <label
      v-for="opt in options"
      :key="opt.value"
      class="lu-segmented-item"
      :class="[
        opt.value === staticInitValue ? 'lu-segmented-item--active' : '',
        disabled || opt.disabled ? 'lu-segmented-item--disabled' : '',
      ]"
    >
      <input
        type="radio"
        class="lu-segmented-input"
        :name="name || `lu-seg-${groupId}`"
        :value="opt.value"
        :checked="opt.value === staticInitValue"
        :disabled="disabled || opt.disabled"
      />
      <LuIcon v-if="opt.icon" :name="opt.icon" :size="size === 'sm' ? 13 : 15" />
      <span class="lu-segmented-label">{{ opt.label }}</span>
    </label>
  </div>
</template>

<style scoped>
.lu-segmented {
  display: inline-flex;
  align-items: stretch;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--ui-border, #dcdfe6);
  border-radius: calc(var(--lu-segmented-radius, var(--ui-radius, 6px)) + 2px);
  background-color: var(--ui-light, #f7f9fa);
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.lu-segmented--block {
  display: flex;
  width: 100%;
}

.lu-segmented--disabled {
  opacity: var(--ui-opacity, 0.45);
}

.lu-segmented-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  gap: 6px;
  height: calc(var(--ui-component-height, 40px) - 8px);
  padding: 0 12px;
  border-radius: var(--lu-segmented-radius, var(--ui-radius, 6px));
  font-size: calc(var(--ui-font, 14px) - 0.5px);
  font-weight: 500;
  color: var(--ui-gray, #767f90);
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease;

  &:hover:not(.lu-segmented-item--disabled) {
    color: var(--ui-heading, #1e2433);
  }

  &:has(.lu-segmented-input:focus-visible) {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 1px;
  }
}

.lu-segmented--block .lu-segmented-item {
  flex: 1 1 0;
}

.lu-segmented--sm .lu-segmented-item {
  height: calc(var(--ui-component-height, 40px) - 14px);
  padding: 0 10px;
  font-size: 12.5px;
}

.lu-segmented--lg .lu-segmented-item {
  height: calc(var(--ui-component-height, 40px) - 2px);
  padding: 0 16px;
  font-size: 14.5px;
}

.lu-segmented-item--active,
.lu-segmented-item:has(.lu-segmented-input:checked) {
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-heading, #1e2433);
  font-weight: 600;
  box-shadow: var(--ui-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.08));
}

.lu-segmented-item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.lu-segmented--disabled .lu-segmented-item--disabled {
  opacity: 1;
}

.lu-segmented-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  cursor: inherit;
}

.lu-segmented-label {
  white-space: nowrap;
}
</style>
