<script setup lang="ts">
import { useTemplateRef, watch } from 'vite-plugin-vue-static'
import LuButton from '../button/LuButton.vue'
import LuIcon from '../icon/LuIcon.vue'
import type { LuSize } from '../../../dist/types.js'

const {
  open,
  showTrigger = true,
  title = '提示信息',
  description = '',
  size = 'md',
  width = '',
  triggerLabel = '打开弹窗',
  triggerVariant = 'primary',
  confirmText = '确定',
  cancelText = '取消',
  confirmVariant = 'primary',
  showFooter = true,
  closeOnBackdrop = true,
} = defineProps<{
  open?: boolean
  showTrigger?: boolean
  title?: string
  description?: string
  size?: LuSize
  width?: string
  triggerLabel?: string
  triggerVariant?: 'default' | 'primary' | 'danger' | 'ghost'
  confirmText?: string
  cancelText?: string
  confirmVariant?: 'primary' | 'danger'
  showFooter?: boolean
  closeOnBackdrop?: boolean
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

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const sizeWidthMap: Record<'sm' | 'md' | 'lg', string> = {
  sm: '380px',
  md: '480px',
  lg: '640px',
}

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

function openDialog(event?: Event) {
  if (isTriggerDisabled(event) || !dialogEl.value) {
    return
  }
  if (!dialogEl.value.open) {
    handledClose = false
    backdropPressStarted = false
    dialogEl.value.showModal()
    emit('open')
    emit('update:open', true)
  }
}

function closeWithCancel() {
  if (dialogEl.value?.open) {
    handledClose = true
    dialogEl.value.close('cancel')
  }
  emit('cancel')
  emit('close')
  emit('update:open', false)
}

function handleConfirm() {
  if (dialogEl.value?.open) {
    handledClose = true
    dialogEl.value.close('confirm')
  }
  emit('confirm')
  emit('close')
  emit('update:open', false)
}

function handleNativeCancel(event: Event) {
  event.preventDefault()
  closeWithCancel()
}

function handleNativeClose() {
  if (dialogEl.value?.open) {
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
  if (next === undefined || !dialogEl.value) {
    return
  }
  if (next) {
    if (!dialogEl.value.open) {
      handledClose = false
      backdropPressStarted = false
      dialogEl.value.showModal()
      emit('open')
    }
  } else if (dialogEl.value.open) {
    handledClose = true
    dialogEl.value.close()
    emit('close')
  }
}

watch([() => open, () => dialogEl.value], ([next]) => syncOpenState(next), { immediate: true })

function handleBackdropPointerDown(event: PointerEvent) {
  backdropPressStarted = event.target === dialogEl.value
}

function handleBackdropClick(event: MouseEvent) {
  const shouldClose = backdropPressStarted && event.target === dialogEl.value
  backdropPressStarted = false
  if (closeOnBackdrop && shouldClose) {
    closeWithCancel()
  }
}
</script>

<template>
  <div class="lu-dialog-host">
    <span v-if="showTrigger" class="lu-dialog-trigger" @click="openDialog">
      <slot name="trigger">
        <LuButton :variant="triggerVariant">{{ triggerLabel }}</LuButton>
      </slot>
    </span>

    <dialog
      ref="dialogEl"
      class="lu-dialog"
      :style="`width: min(${width || sizeWidthMap[size]}, calc(100vw - 32px))`"
      :aria-label="title"
      @pointerdown="handleBackdropPointerDown"
      @click="handleBackdropClick"
      @cancel="handleNativeCancel"
      @close="handleNativeClose"
    >
      <div class="lu-dialog-panel">
        <header class="lu-dialog-header">
          <div class="lu-dialog-head-text">
            <slot name="header">
              <h2 class="lu-dialog-title">{{ title }}</h2>
              <p v-if="description" class="lu-dialog-desc">{{ description }}</p>
            </slot>
          </div>
          <button
            type="button"
            class="lu-dialog-close"
            aria-label="关闭对话框"
            @click="closeWithCancel"
          >
            <LuIcon name="x" :size="18" />
          </button>
        </header>

        <div class="lu-dialog-body">
          <slot />
        </div>

        <footer v-if="showFooter" class="lu-dialog-footer">
          <slot name="footer">
            <LuButton variant="default" size="sm" @click="closeWithCancel">
              {{ cancelText }}
            </LuButton>
            <LuButton :variant="confirmVariant" size="sm" @click="handleConfirm">
              {{ confirmText }}
            </LuButton>
          </slot>
        </footer>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.lu-dialog-host {
  display: inline-flex;
  align-items: center;
}

.lu-dialog-trigger {
  display: inline-flex;
}

.lu-dialog {
  padding: 0;
  max-height: min(85dvh, calc(100dvh - 32px));
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-dialog-radius, calc(var(--ui-radius, 4px) + 4px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  box-shadow: var(--ui-shadow-md, 0 12px 32px rgba(15, 23, 42, 0.2));
  overflow: hidden;

  &::backdrop {
    background-color: var(--ui-backdrop, rgba(15, 23, 42, 0.45));
    backdrop-filter: blur(2px);
  }
}

.lu-dialog-panel {
  display: flex;
  flex-direction: column;
  max-height: inherit;
  height: 100%;
}

.lu-dialog-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px var(--lu-dialog-padding, 20px) 14px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  flex-shrink: 0;
}

.lu-dialog-head-text {
  min-width: 0;
}

.lu-dialog-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
}

.lu-dialog-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}

.lu-dialog-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: var(--ui-radius, 4px);
  background: transparent;
  color: var(--ui-gray, #767f90);
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    background-color: var(--ui-light, #f7f9fa);
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 1px;
  }
}

.lu-dialog-body {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
  padding: var(--lu-dialog-padding, 20px);
  font-size: var(--ui-font, 14px);
  line-height: 1.65;

  &::-webkit-scrollbar {
    width: var(--ui-scrollbar-size, 6px);
    height: var(--ui-scrollbar-size, 6px);
  }
  &::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
  }
  &::-webkit-scrollbar-track {
    background: var(--ui-scrollbar-track, transparent);
  }
  &::-webkit-scrollbar-thumb {
    border-radius: var(--ui-scrollbar-radius, 999px);
    background-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.18));
  }
  &::-webkit-scrollbar-thumb:hover {
    background-color: var(--ui-scrollbar-thumb-hover, rgba(24, 24, 27, 0.34));
  }
}

@supports not selector(::-webkit-scrollbar) {
  .lu-dialog-body {
    scrollbar-width: thin;
    scrollbar-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.18)) transparent;
  }
}

.lu-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px var(--lu-dialog-padding, 20px);
  border-top: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-light, #f7f9fa);
  flex-shrink: 0;
}
</style>
