<script setup lang="ts">
import { useTemplateRef, watch } from 'vite-plugin-vue-static'
import LuButton from '../button/LuButton.vue'
import LuIcon from '../icon/LuIcon.vue'
import type { LuSize } from '../../../dist/types.js'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  open,
  showTrigger = true,
  title = '抽屉面板',
  description = '',
  placement = 'right',
  size = 'md',
  width = '',
  showFooter = false,
  confirmText = '确定',
  cancelText = '取消',
  confirmVariant = 'primary',
  closeOnBackdrop = true,
  triggerLabel = '打开抽屉',
  triggerVariant = 'default',
  triggerSize = 'md',
  triggerIcon,
  triggerIconOnly = false,
  triggerAriaLabel = '',
} = defineProps<{
  open?: boolean
  showTrigger?: boolean
  title?: string
  description?: string
  placement?: 'right' | 'left'
  size?: LuSize
  width?: string
  showFooter?: boolean
  confirmText?: string
  cancelText?: string
  confirmVariant?: 'primary' | 'danger'
  closeOnBackdrop?: boolean
  triggerLabel?: string
  triggerVariant?: 'default' | 'primary' | 'ghost' | 'text'
  triggerSize?: LuSize
  triggerIcon?: LuIconName
  triggerIconOnly?: boolean
  triggerAriaLabel?: string
}>()

const emit = defineEmits<{
  'update:open': [open: boolean]
  open: []
  close: []
  confirm: []
  cancel: []
}>()

defineSlots<{
  trigger?: () => unknown
  header?: () => unknown
  default?: () => unknown
  footer?: () => unknown
}>()

const drawerEl = useTemplateRef<HTMLDialogElement>('drawerEl')

let handledClose = false
let backdropPressStarted = false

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

function openDrawer(event?: Event) {
  if (isTriggerDisabled(event)) {
    return
  }
  if (drawerEl.value && !drawerEl.value.open) {
    handledClose = false
    backdropPressStarted = false
    drawerEl.value.showModal()
    emit('open')
    emit('update:open', true)
  }
}

function closeDrawer() {
  if (drawerEl.value?.open) {
    handledClose = true
    drawerEl.value.close('cancel')
    emit('cancel')
    emit('close')
    emit('update:open', false)
  }
}

function confirmDrawer() {
  if (drawerEl.value?.open) {
    handledClose = true
    drawerEl.value.close('confirm')
  }
  emit('confirm')
  emit('close')
  emit('update:open', false)
}

function handleNativeCancel(event: Event) {
  event.preventDefault()
  closeDrawer()
}

function handleNativeClose() {
  if (drawerEl.value?.open) {
    return
  }
  backdropPressStarted = false
  if (handledClose) {
    handledClose = false
    return
  }
  emit('cancel')
  emit('close')
  emit('update:open', false)
}

function syncOpenState(next: boolean | undefined) {
  if (next === undefined || !drawerEl.value) {
    return
  }
  if (next) {
    if (!drawerEl.value.open) {
      handledClose = false
      backdropPressStarted = false
      drawerEl.value.showModal()
      emit('open')
    }
  } else if (drawerEl.value.open) {
    handledClose = true
    drawerEl.value.close()
    emit('close')
  }
}

watch([() => open, () => drawerEl.value], ([next]) => syncOpenState(next), { immediate: true })

function handleBackdropPointerDown(event: PointerEvent) {
  backdropPressStarted = event.target === drawerEl.value
}

function handleBackdropClick(event: MouseEvent) {
  const shouldClose = backdropPressStarted && event.target === drawerEl.value
  backdropPressStarted = false
  if (closeOnBackdrop && shouldClose) {
    closeDrawer()
  }
}
</script>

<template>
  <span class="lu-drawer-host">
    <span v-if="showTrigger" class="lu-drawer-trigger-slot" @click="openDrawer">
      <slot name="trigger">
        <LuButton
          :variant="triggerVariant"
          :size="triggerSize"
          :icon="triggerIcon"
          :icon-only="triggerIconOnly"
          :aria-label="triggerAriaLabel || triggerLabel"
        >
          {{ triggerLabel }}
        </LuButton>
      </slot>
    </span>

    <dialog
      ref="drawerEl"
      :class="['lu-drawer', `lu-drawer--${placement}`, `lu-drawer--${size}`]"
      :style="width ? `--lu-drawer-width: ${width}` : undefined"
      :aria-label="title"
      @pointerdown="handleBackdropPointerDown"
      @click="handleBackdropClick"
      @cancel="handleNativeCancel"
      @close="handleNativeClose"
    >
      <div class="lu-drawer-panel">
        <header class="lu-drawer-header">
          <div class="lu-drawer-head-text">
            <slot name="header">
              <h2 class="lu-drawer-title">{{ title }}</h2>
              <p v-if="description" class="lu-drawer-desc">{{ description }}</p>
            </slot>
          </div>
          <button type="button" class="lu-drawer-close" aria-label="关闭抽屉" @click="closeDrawer">
            <LuIcon name="x" :size="18" />
          </button>
        </header>

        <div class="lu-drawer-body"><slot /></div>

        <footer v-if="showFooter" class="lu-drawer-footer">
          <slot name="footer">
            <LuButton variant="default" size="sm" @click="closeDrawer">
              {{ cancelText }}
            </LuButton>
            <LuButton :variant="confirmVariant" size="sm" @click="confirmDrawer">
              {{ confirmText }}
            </LuButton>
          </slot>
        </footer>
      </div>
    </dialog>
  </span>
</template>

<style scoped>
.lu-drawer-host,
.lu-drawer-trigger-slot {
  display: inline-flex;
  align-items: center;
}

.lu-drawer {
  --_drawer-default-w: 420px;
  position: fixed;
  inset: 0;
  width: min(var(--lu-drawer-width, var(--_drawer-default-w)), calc(100vw - 24px));
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  margin: 0;
  padding: 0;
  border: 0;
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  box-shadow: var(--ui-shadow-md, 0 12px 32px rgba(15, 23, 42, 0.2));
  overflow: hidden;

  &::backdrop {
    background-color: var(--ui-backdrop, rgba(15, 23, 42, 0.45));
    backdrop-filter: blur(2px);
  }
}

.lu-drawer--sm {
  --_drawer-default-w: 340px;
}
.lu-drawer--lg {
  --_drawer-default-w: 560px;
}

.lu-drawer--right {
  margin-left: auto;
  border-left: 1px solid var(--ui-border, #d0d0d5);
  &[open] {
    animation: lu-drawer-in-right 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }
}

.lu-drawer--left {
  margin-right: auto;
  border-right: 1px solid var(--ui-border, #d0d0d5);
  &[open] {
    animation: lu-drawer-in-left 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }
}

.lu-drawer-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: var(--ui-white, #ffffff);
}

.lu-drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px var(--lu-drawer-padding, 20px);
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  flex-shrink: 0;
}

.lu-drawer-head-text {
  min-width: 0;
}
.lu-drawer-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
}
.lu-drawer-desc {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ui-gray, #767f90);
}

.lu-drawer-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--ui-radius, 4px);
  background: transparent;
  color: var(--ui-gray, #767f90);
  cursor: pointer;
  flex-shrink: 0;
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

.lu-drawer-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.22)) transparent;
  padding: var(--lu-drawer-padding, 20px);

  &::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.22));
  }
}

.lu-drawer-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px var(--lu-drawer-padding, 20px);
  border-top: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-light, #f7f9fa);
  flex-shrink: 0;
}

@keyframes lu-drawer-in-right {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
@keyframes lu-drawer-in-left {
  from {
    opacity: 0;
    transform: translateX(-24px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
