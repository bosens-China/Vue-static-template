<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuButton from '../button/LuButton.vue'
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  triggerLabel = '显示轻提示',
  message = '操作已完成',
  variant = 'success',
  duration = 2600,
} = defineProps<{
  triggerLabel?: string
  message?: string
  variant?: 'default' | 'success' | 'danger' | 'loading'
  duration?: number
}>()

defineSlots<{
  trigger?: () => unknown
}>()

const toastEl = useTemplateRef<HTMLDivElement>('toastRef')
const visible = ref(false)
let timer: number | undefined

const iconMap: Record<'default' | 'success' | 'danger' | 'loading', LuIconName> = {
  default: 'info',
  success: 'check-circle',
  danger: 'alert-circle',
  loading: 'refresh-cw',
}

function isTriggerDisabled(event?: Event): boolean {
  const target = event?.target instanceof Element ? event.target : null
  if (target?.closest('[disabled], [aria-disabled="true"]')) {
    return true
  }
  const current = event?.currentTarget instanceof Element ? event.currentTarget : null
  if (current?.querySelector('[disabled], [aria-disabled="true"]')) {
    const enabled = target?.closest(
      'button:not([disabled]):not([aria-disabled="true"]), a[href]:not([aria-disabled="true"]), [role="button"]:not([aria-disabled="true"])',
    )
    if (!enabled) {
      return true
    }
  }
  return false
}

function showPopoverEl() {
  const el = toastEl.value as
    | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
    | null
  if (!el || typeof el.showPopover !== 'function') {
    return
  }
  try {
    if (el.matches(':popover-open')) {
      el.hidePopover?.()
    }
    el.showPopover()
  } catch {
    // Fallback to v-show fixed positioning when Top Layer API is unavailable
  }
}

function hidePopoverEl() {
  const el = toastEl.value as (HTMLDivElement & { hidePopover?: () => void }) | null
  if (!el || typeof el.hidePopover !== 'function') {
    return
  }
  try {
    if (el.matches(':popover-open')) {
      el.hidePopover()
    }
  } catch {
    // Ignore if already dismissed
  }
}

function hideTip() {
  hidePopoverEl()
  visible.value = false
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timer = undefined
  }
}

function showTip(event?: Event) {
  if (isTriggerDisabled(event)) {
    return
  }
  visible.value = true
  showPopoverEl()
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timer = undefined
  }
  if (duration > 0) {
    timer = window.setTimeout(() => {
      hideTip()
    }, duration)
  }
}
</script>

<template>
  <div class="lu-lighttip-host">
    <span class="lu-lighttip-trigger" @click="showTip">
      <slot name="trigger">
        <LuButton>{{ triggerLabel }}</LuButton>
      </slot>
    </span>
    <div
      ref="toastRef"
      v-show="visible"
      popover="manual"
      role="status"
      aria-live="polite"
      :class="['lu-lighttip-toast', `lu-lighttip-toast--${variant}`]"
      @click="hideTip"
    >
      <LuIcon :name="iconMap[variant]" :size="16" />
      <span class="lu-lighttip-text">{{ message }}</span>
      <span class="lu-lighttip-dismiss" aria-hidden="true">×</span>
    </div>
  </div>
</template>

<style scoped>
.lu-lighttip-host {
  display: inline-flex;
  align-items: center;
}

.lu-lighttip-trigger {
  display: inline-flex;
}

.lu-lighttip-toast {
  position: fixed;
  top: 24px;
  right: auto;
  bottom: auto;
  left: 50%;
  margin: 0;
  border: 0;
  transform: translateX(-50%);
  z-index: calc(var(--ui-z-index, 100) + 900);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 32px);
  padding: 10px 18px;
  border-radius: var(--lu-light-tip-radius, var(--ui-radius, 4px));
  font-size: var(--ui-font, 14px);
  font-weight: 500;
  line-height: 1.45;
  box-shadow: var(--ui-shadow-md, 0 8px 24px rgba(15, 23, 42, 0.16));
  cursor: pointer;
}

.lu-lighttip-toast--default {
  background-color: var(--ui-tip-bg, #2f3542);
  color: var(--ui-tip-text, #ffffff);
}

.lu-lighttip-toast--success {
  background-color: var(--ui-green, #1cad70);
  color: #ffffff;
}

.lu-lighttip-toast--danger {
  background-color: var(--ui-red, #eb4646);
  color: #ffffff;
}

.lu-lighttip-toast--loading {
  background-color: var(--ui-blue, #2a80eb);
  color: #ffffff;
}

.lu-lighttip-dismiss {
  opacity: 0.78;
  font-size: 16px;
  line-height: 1;
}
</style>
