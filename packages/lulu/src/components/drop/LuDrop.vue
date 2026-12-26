<script setup lang="ts">
import './LuDrop.css'
import { ref, useId, useTemplateRef, watch, watchEffect } from 'vite-plugin-vue-static'
import type { LuDropItem, LuSize } from '../../../dist/types.js'

export type { LuDropItem }

const {
  open,
  showTrigger = true,
  triggerLabel = '更多操作',
  items = [],
  align = 'left',
  size = 'md',
} = defineProps<{
  open?: boolean
  showTrigger?: boolean
  triggerLabel?: string
  items?: readonly LuDropItem[]
  align?: 'left' | 'right'
  size?: LuSize
}>()

const emit = defineEmits<{
  select: [value: string]
  'update:open': [open: boolean]
}>()

defineSlots<{
  trigger?: () => unknown
}>()

const menuId = useId()
const triggerWrapEl = useTemplateRef<HTMLSpanElement>('triggerWrap')
const panelEl = useTemplateRef<HTMLDivElement>('dropPanel')
const isOpen = ref(false)

let positionListenersAttached = false
let wasOpenOnPress = false

function isTriggerDisabled(event?: Event): boolean {
  const target = event?.target instanceof Element ? event.target : null
  if (target?.closest('[disabled], [aria-disabled="true"]')) return true
  const current = event?.currentTarget instanceof Element ? event.currentTarget : null
  if (!current?.querySelector('[disabled], [aria-disabled="true"]')) return false
  return !target?.closest(
    'button:not([disabled]):not([aria-disabled="true"]), a[href]:not([aria-disabled="true"]), [role="button"]:not([aria-disabled="true"])',
  )
}

function getEnabledItems(): HTMLElement[] {
  return panelEl.value
    ? Array.from(panelEl.value.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'))
    : []
}

function focusTrigger() {
  triggerWrapEl.value?.querySelector<HTMLElement>('button, a, [tabindex]')?.focus()
}

function focusMenuIndex(index: number) {
  const list = getEnabledItems()
  if (list.length === 0) return
  const safe = index < 0 ? list.length - 1 : ((index % list.length) + list.length) % list.length
  list[safe]?.focus()
}

function placePanel() {
  const panel = panelEl.value
  const anchor = triggerWrapEl.value ?? panel?.parentElement ?? null
  if (!anchor || !panel || typeof window === 'undefined') return
  const rect = anchor.getBoundingClientRect()
  const panelRect = panel.getBoundingClientRect()
  const gap = 6
  const pad = 8
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (
    !triggerWrapEl.value &&
    rect.width === 0 &&
    rect.height === 0 &&
    rect.top === 0 &&
    rect.left === 0
  ) {
    panel.style.left = `${Math.max(pad, (vw - panelRect.width) / 2)}px`
    panel.style.top = `${Math.max(pad, (vh - panelRect.height) / 2)}px`
    return
  }
  let top = rect.bottom + gap
  if (rect.bottom + gap + panelRect.height + pad > vh && rect.top > vh - rect.bottom) {
    top = rect.top - panelRect.height - gap
  }
  const left = align === 'right' ? rect.right - panelRect.width : rect.left
  const maxLeft = Math.max(pad, vw - panelRect.width - pad)
  const maxTop = Math.max(pad, vh - panelRect.height - pad)
  panel.style.left = `${Math.min(Math.max(pad, left), maxLeft)}px`
  panel.style.top = `${Math.min(Math.max(pad, top), maxTop)}px`
}

function attachPositionListeners() {
  if (positionListenersAttached || typeof window === 'undefined') return
  positionListenersAttached = true
  window.addEventListener('scroll', placePanel, true)
  window.addEventListener('resize', placePanel)
}

function detachPositionListeners() {
  if (!positionListenersAttached || typeof window === 'undefined') return
  positionListenersAttached = false
  window.removeEventListener('scroll', placePanel, true)
  window.removeEventListener('resize', placePanel)
}

function openDrop() {
  const panel = panelEl.value as (HTMLDivElement & { showPopover?: () => void }) | null
  if (!panel) return
  wasOpenOnPress = false
  if (typeof panel.showPopover === 'function') {
    try {
      if (!panel.matches(':popover-open')) panel.showPopover()
    } catch {
      isOpen.value = true
    }
    placePanel()
  } else {
    isOpen.value = true
    placePanel()
    attachPositionListeners()
    if (open !== true) emit('update:open', true)
  }
}

function closeDrop() {
  const panel = panelEl.value as (HTMLDivElement & { hidePopover?: () => void }) | null
  detachPositionListeners()
  if (panel && typeof panel.hidePopover === 'function') {
    try {
      if (panel.matches(':popover-open')) panel.hidePopover()
    } catch {
      // Ignore if already dismissed
    }
  } else if (isOpen.value && open !== false) {
    emit('update:open', false)
  }
  isOpen.value = false
}

function onTriggerPointerDown() {
  wasOpenOnPress = Boolean(isOpen.value || panelEl.value?.matches(':popover-open'))
}

function toggleDrop(event?: Event) {
  if (isTriggerDisabled(event)) {
    wasOpenOnPress = false
    return
  }
  if (wasOpenOnPress) {
    wasOpenOnPress = false
    closeDrop()
    return
  }
  if (isOpen.value) closeDrop()
  else openDrop()
}

function onNativeToggle(event: Event) {
  const opened = (event as Event & { newState?: string }).newState === 'open'
  isOpen.value = opened
  if (opened) {
    placePanel()
    attachPositionListeners()
  } else {
    detachPositionListeners()
  }
  if (open !== opened) emit('update:open', opened)
}

function handleKeydown(event: KeyboardEvent) {
  wasOpenOnPress = false
  if (!isOpen.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (isTriggerDisabled(event)) return
      event.preventDefault()
      openDrop()
      const targetIndex = event.key === 'ArrowUp' ? -1 : 0
      queueMicrotask(() => {
        focusMenuIndex(targetIndex)
      })
    }
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    closeDrop()
    focusTrigger()
    return
  }
  if (event.key === 'Tab') {
    closeDrop()
    return
  }
  const list = getEnabledItems()
  if (list.length === 0) return
  const active =
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
  const currentIdx = active ? list.indexOf(active) : -1
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusMenuIndex(currentIdx < 0 ? 0 : currentIdx + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    focusMenuIndex(currentIdx <= 0 ? list.length - 1 : currentIdx - 1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    focusMenuIndex(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    focusMenuIndex(list.length - 1)
  }
}

function handleSelect(value: string) {
  closeDrop()
  emit('select', value)
  focusTrigger()
}

function onPanelClick(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : null
  const btn = target?.closest<HTMLButtonElement>('[role="menuitem"]')
  if (!btn || !panelEl.value?.contains(btn) || btn.disabled) return
  const value = btn.dataset.value
  if (value === undefined) return
  handleSelect(value)
}

function syncOpenState(next: boolean | undefined) {
  if (next === undefined || !panelEl.value) return
  if (next) openDrop()
  else closeDrop()
}

watchEffect(() => {
  const opened = isOpen.value
  const triggerBtn = triggerWrapEl.value?.querySelector<HTMLElement>(
    'button, [role="button"], a[href]',
  )
  triggerBtn?.setAttribute('aria-expanded', opened ? 'true' : 'false')
})

watch([() => open, () => panelEl.value], ([next]) => syncOpenState(next), { immediate: true })
</script>

<template>
  <div class="lu-drop" @keydown="handleKeydown">
    <span
      v-if="showTrigger"
      ref="triggerWrap"
      class="lu-drop-trigger-wrap"
      :data-open="isOpen ? 'true' : undefined"
      @pointerdown="onTriggerPointerDown"
      @click="toggleDrop"
    >
      <slot name="trigger">
        <button
          type="button"
          :class="['lu-drop-trigger', `lu-drop-trigger--${size}`]"
          aria-expanded="false"
          aria-haspopup="menu"
          :aria-controls="menuId"
        >
          <span>{{ triggerLabel }}</span>
          <span class="lu-drop-caret" aria-hidden="true"></span>
        </button>
      </slot>
    </span>

    <div
      :id="menuId"
      ref="dropPanel"
      popover="auto"
      role="menu"
      :class="['lu-drop-panel', `lu-drop-panel--${align}`]"
      @toggle="onNativeToggle"
      @click="onPanelClick"
    >
      <button
        v-for="item in items"
        type="button"
        role="menuitem"
        class="lu-drop-item"
        :data-value="item.value"
        :disabled="item.disabled"
      >
        <span class="lu-drop-item-label">{{ item.label }}</span>
        <span v-if="item.hint" class="lu-drop-item-hint">{{ item.hint }}</span>
      </button>
    </div>
  </div>
</template>
