<script setup lang="ts">
const {
  name = '',
  label = '',
  forId = '',
  required = false,
  hint = '',
  error = '',
  layout = 'vertical',
  labelWidth = '',
} = defineProps<{
  name?: string
  label?: string
  forId?: string
  required?: boolean
  hint?: string
  error?: string
  layout?: 'vertical' | 'horizontal'
  labelWidth?: string
}>()

defineSlots<{
  label?: () => unknown
  default?: () => unknown
  extra?: () => unknown
}>()
</script>

<template>
  <div
    class="lu-form-item"
    :class="[`lu-form-item--${layout}`, error ? 'lu-form-item--error' : '']"
    :data-lu-field="name || undefined"
    :data-lu-label="label || undefined"
    :data-lu-required="required ? 'true' : undefined"
    :style="
      layout === 'horizontal' && labelWidth
        ? `--lu-form-item-label-width: ${labelWidth}`
        : undefined
    "
  >
    <div class="lu-form-item-head">
      <label class="lu-form-item-label" :for="forId || undefined">
        <slot name="label">{{ label }}</slot>
        <span v-if="required" class="lu-form-item-required" aria-hidden="true">*</span>
      </label>
      <span class="lu-form-item-extra"><slot name="extra" /></span>
    </div>

    <div class="lu-form-item-control">
      <slot />
      <p v-if="error" class="lu-form-item-msg lu-form-item-msg--error" role="alert">{{ error }}</p>
      <p v-else-if="hint" class="lu-form-item-msg">{{ hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.lu-form-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.lu-form-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lu-form-item-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-font, 14px);
  font-weight: 500;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
}

.lu-form-item-label:empty {
  display: none;
}

.lu-form-item-required {
  color: var(--ui-red, #eb4646);
  font-weight: 600;
}

.lu-form-item-extra {
  font-size: 12px;
  color: var(--ui-gray, #767f90);
}

.lu-form-item-extra:empty {
  display: none;
}

.lu-form-item-control {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1 1 auto;
}

.lu-form-item-msg {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--ui-gray, #767f90);
}

.lu-form-item-msg--error {
  color: var(--ui-red, #eb4646);
}

.lu-form-item--error :deep(.lu-input-box),
.lu-form-item--error :deep(.lu-textarea),
.lu-form-item--error :deep(.lu-select),
.lu-form-item[data-lu-invalid='true'] :deep(.lu-input-box),
.lu-form-item[data-lu-invalid='true'] :deep(.lu-textarea),
.lu-form-item[data-lu-invalid='true'] :deep(.lu-select),
.lu-form-item[data-lu-invalid='true'] :deep(.lu-checkbox-group .lu-checkbox-input),
.lu-form-item[data-lu-invalid='true'] :deep(.lu-radio-group .lu-radio-input) {
  border-color: var(--ui-red, #eb4646);
}

.lu-form-item[data-lu-invalid='true'] > .lu-form-item-control > .lu-form-item-msg {
  display: none;
}

.lu-form-item--horizontal {
  flex-direction: row;
  align-items: flex-start;
  gap: 14px;
}

.lu-form-item--horizontal > .lu-form-item-head {
  flex: 0 0 var(--lu-form-item-label-width, 112px);
  width: var(--lu-form-item-label-width, 112px);
  justify-content: flex-end;
  padding-top: 8px;
  text-align: right;
}

@media (max-width: 640px) {
  .lu-form-item--horizontal {
    flex-direction: column;
    gap: 6px;
  }

  .lu-form-item--horizontal > .lu-form-item-head {
    flex: 0 0 auto;
    width: auto;
    justify-content: flex-start;
    padding-top: 0;
    text-align: left;
  }
}
</style>
