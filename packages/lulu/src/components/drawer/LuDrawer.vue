<script setup lang="ts">
import './LuDrawer.css'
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
