<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  variant = 'default',
  size = 'md',
  href = '',
  target = '',
  nativeType = 'button',
  icon,
  iconOnly = false,
  circle = false,
  disabled = false,
  loading = false,
  block = false,
  ariaLabel = '',
} = defineProps<{
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'ghost' | 'text'
  size?: 'sm' | 'md' | 'lg'
  href?: string
  target?: string
  nativeType?: 'button' | 'submit' | 'reset'
  icon?: LuIconName
  iconOnly?: boolean
  circle?: boolean
  disabled?: boolean
  loading?: boolean
  block?: boolean
  ariaLabel?: string
}>()

defineSlots<{
  icon?: () => unknown
  default?: () => unknown
}>()
</script>

<template>
  <a
    v-if="href"
    :href="disabled || loading ? undefined : href"
    :target="target || undefined"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
    class="lu-button"
    :class="[
      `lu-button--${variant}`,
      `lu-button--${size}`,
      iconOnly ? 'lu-button--icon-only' : '',
      circle ? 'lu-button--circle' : '',
      block ? 'lu-button--block' : '',
      loading ? 'lu-button--loading' : '',
    ]"
    :aria-label="ariaLabel || undefined"
    :aria-disabled="disabled || loading ? 'true' : undefined"
    :tabindex="disabled || loading ? -1 : undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <span v-if="loading" class="lu-button-spinner" aria-hidden="true"></span>
    <span v-else-if="icon" class="lu-button-icon" aria-hidden="true">
      <LuIcon :name="icon" :size="size === 'sm' ? 15 : size === 'lg' ? 18 : 16" />
    </span>
    <slot v-if="!loading" name="icon" />
    <span v-if="!iconOnly" class="lu-button-label"><slot /></span>
  </a>
  <button
    v-else
    :type="nativeType"
    class="lu-button"
    :class="[
      `lu-button--${variant}`,
      `lu-button--${size}`,
      iconOnly ? 'lu-button--icon-only' : '',
      circle ? 'lu-button--circle' : '',
      block ? 'lu-button--block' : '',
      loading ? 'lu-button--loading' : '',
    ]"
    :disabled="disabled || loading"
    :aria-label="ariaLabel || undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <span v-if="loading" class="lu-button-spinner" aria-hidden="true"></span>
    <span v-else-if="icon" class="lu-button-icon" aria-hidden="true">
      <LuIcon :name="icon" :size="size === 'sm' ? 15 : size === 'lg' ? 18 : 16" />
    </span>
    <slot v-if="!loading" name="icon" />
    <span v-if="!iconOnly" class="lu-button-label"><slot /></span>
  </button>
</template>

<style scoped>
.lu-button {
  --_btn-height: var(--lu-button-height, var(--ui-component-height, 40px));
  --_btn-radius: var(--lu-button-radius, var(--ui-radius, 4px));
  --_btn-padding-x: var(--lu-button-padding-x, 16px);
  --_btn-font-size: var(--lu-button-font-size, var(--ui-font, 14px));
  --_btn-icon-size: var(--lu-button-icon-size, 16px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: var(--_btn-height);
  padding: 0 var(--_btn-padding-x);
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--_btn-radius);
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  font-family: inherit;
  font-size: var(--_btn-font-size);
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  user-select: none;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease;

  &:hover:not(:disabled, [aria-disabled='true']) {
    border-color: var(--ui-dark-border, #ababaf);
    background-color: var(--ui-light, #f7f9fa);
    color: var(--ui-heading, #1e2433);
  }

  &:active:not(:disabled, [aria-disabled='true']) {
    transform: translateY(1px);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }

  &:disabled,
  &[aria-disabled='true'] {
    opacity: var(--ui-opacity, 0.45);
    cursor: not-allowed;
  }
}

.lu-button--sm {
  --_btn-height: var(--lu-button-height, calc(var(--ui-component-height, 40px) - 8px));
  --_btn-padding-x: var(--lu-button-padding-x, 12px);
  --_btn-font-size: var(--lu-button-font-size, calc(var(--ui-font, 14px) - 1px));
  --_btn-icon-size: var(--lu-button-icon-size, 15px);
}

.lu-button--lg {
  --_btn-height: var(--lu-button-height, calc(var(--ui-component-height, 40px) + 6px));
  --_btn-padding-x: var(--lu-button-padding-x, 22px);
  --_btn-font-size: var(--lu-button-font-size, calc(var(--ui-font, 14px) + 1px));
  --_btn-icon-size: var(--lu-button-icon-size, 18px);
}

.lu-button--icon-only {
  width: var(--_btn-height);
  padding: 0;
}

.lu-button--circle {
  border-radius: 9999px;
}

.lu-button--block {
  display: flex;
  width: 100%;
}

.lu-button--primary {
  border-color: var(--ui-blue, #2a80eb);
  background-color: var(--ui-blue, #2a80eb);
  color: #ffffff;

  &:hover:not(:disabled, [aria-disabled='true']) {
    border-color: var(--ui-dark-blue, #0057c3);
    background-color: var(--ui-dark-blue, #0057c3);
    color: #ffffff;
  }
}

.lu-button--success {
  border-color: var(--ui-green, #1cad70);
  background-color: var(--ui-green, #1cad70);
  color: #ffffff;

  &:hover:not(:disabled, [aria-disabled='true']) {
    filter: brightness(0.92);
    color: #ffffff;
  }
}

.lu-button--warning {
  border-color: var(--ui-orange, #f59b00);
  background-color: var(--ui-orange, #f59b00);
  color: #18181b;

  &:hover:not(:disabled, [aria-disabled='true']) {
    filter: brightness(0.92);
    color: #18181b;
  }
}

.lu-button--danger {
  border-color: var(--ui-red, #eb4646);
  background-color: var(--ui-red, #eb4646);
  color: #ffffff;

  &:hover:not(:disabled, [aria-disabled='true']) {
    filter: brightness(0.92);
    color: #ffffff;
  }
}

.lu-button--ghost {
  border-color: color-mix(in srgb, var(--ui-border, #d0d0d5) 60%, transparent);
  background-color: color-mix(in srgb, var(--ui-dark, #4c5161) 4%, transparent);
  color: var(--ui-dark, #4c5161);

  &:hover:not(:disabled, [aria-disabled='true']) {
    border-color: var(--ui-border, #d0d0d5);
    background-color: color-mix(in srgb, var(--ui-dark, #4c5161) 9%, transparent);
    color: var(--ui-heading, #1e2433);
  }
}

.lu-button--text {
  border-color: transparent;
  background-color: transparent;
  color: var(--ui-blue, #2a80eb);

  &:hover:not(:disabled, [aria-disabled='true']) {
    border-color: transparent;
    background-color: var(--ui-list-hover, #f0f7ff);
    color: var(--ui-dark-blue, #0057c3);
  }
}

.lu-button-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--_btn-icon-size);
}

.lu-button-icon :deep(svg),
.lu-button-icon :deep(.lu-icon) {
  width: var(--_btn-icon-size);
  height: var(--_btn-icon-size);
}

.lu-button-spinner {
  width: 1em;
  height: 1em;
  border: 2px solid color-mix(in srgb, currentColor 30%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  animation: lu-btn-spin 0.75s linear infinite;
}

.lu-button-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

@keyframes lu-btn-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
