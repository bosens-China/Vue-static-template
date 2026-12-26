<script setup lang="ts">
import './LuImagePreview.css'
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'

const {
  src,
  alt = '',
  caption = '',
  aspectRatio = 'auto',
  fit = 'cover',
  height = '',
  loading = 'lazy',
} = defineProps<{
  src: string
  alt?: string
  caption?: string
  aspectRatio?: string
  fit?: 'cover' | 'contain'
  height?: string
  loading?: 'lazy' | 'eager'
}>()

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
let backdropPressStarted = false

const MIN_SCALE = 0.5
const MAX_SCALE = 4
const KEY_STEP = 1.25
const scale = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const dragging = ref(false)
let dragLastX = 0
let dragLastY = 0

function resetZoom() {
  scale.value = 1
  offsetX.value = 0
  offsetY.value = 0
  dragging.value = false
}

function setScale(next: number) {
  const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(next * 100) / 100))
  scale.value = clamped
  if (clamped <= 1) {
    offsetX.value = 0
    offsetY.value = 0
  }
}

function handleWheel(event: WheelEvent) {
  // Delta-based smooth step: a classic mouse notch (~100) is ~18%, trackpads scale proportionally.
  const delta = Math.max(-120, Math.min(120, event.deltaY))
  setScale(scale.value * Math.exp(-delta * 0.002))
}

function zoomIn() {
  setScale(scale.value * KEY_STEP)
}

function zoomOut() {
  setScale(scale.value / KEY_STEP)
}

function toggleZoom() {
  if (scale.value === 1) {
    setScale(2)
  } else {
    resetZoom()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === '+' || event.key === '=') {
    event.preventDefault()
    zoomIn()
  } else if (event.key === '-' || event.key === '_') {
    event.preventDefault()
    zoomOut()
  } else if (event.key === '0') {
    event.preventDefault()
    resetZoom()
  }
}

function handlePanStart(event: PointerEvent) {
  if (scale.value <= 1 || event.button !== 0) {
    return
  }
  event.preventDefault()
  dragging.value = true
  dragLastX = event.clientX
  dragLastY = event.clientY
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function handlePanMove(event: PointerEvent) {
  if (!dragging.value) {
    return
  }
  offsetX.value += event.clientX - dragLastX
  offsetY.value += event.clientY - dragLastY
  dragLastX = event.clientX
  dragLastY = event.clientY
}

function handlePanEnd() {
  dragging.value = false
}

function openPreview() {
  const dialog = dialogEl.value
  if (dialog && !dialog.open) {
    backdropPressStarted = false
    resetZoom()
    dialog.showModal()
  }
}

function closePreview() {
  const dialog = dialogEl.value
  if (dialog?.open) {
    dialog.close()
  }
}

function handleBackdropPointerDown(event: PointerEvent) {
  backdropPressStarted = event.target === dialogEl.value
}

function handleBackdropClick(event: MouseEvent) {
  const shouldClose = backdropPressStarted && event.target === dialogEl.value
  backdropPressStarted = false
  if (shouldClose) {
    closePreview()
  }
}
</script>

<template>
  <button
    type="button"
    class="lu-image-frame lu-image-trigger"
    :style="
      [
        aspectRatio && aspectRatio !== 'auto' ? `aspect-ratio: ${aspectRatio}` : '',
        height ? `height: ${height}` : '',
      ]
        .filter(Boolean)
        .join('; ') || undefined
    "
    :aria-label="alt ? `放大预览：${alt}` : caption ? `放大预览：${caption}` : '放大预览图片'"
    @click="openPreview"
  >
    <img
      class="lu-image-img"
      :class="fit === 'contain' ? 'lu-image-img--contain' : undefined"
      :src="src"
      :alt="alt"
      :loading="loading"
    />
    <span class="lu-image-zoom-hint" aria-hidden="true">
      <LuIcon name="eye" :size="16" />
    </span>
  </button>

  <dialog
    ref="dialogEl"
    class="lu-image-dialog"
    :aria-label="alt || caption || '图片预览'"
    @pointerdown="handleBackdropPointerDown"
    @click="handleBackdropClick"
    @wheel.prevent="handleWheel"
    @keydown="handleKeydown"
    @close="resetZoom"
  >
    <button
      type="button"
      class="lu-image-dialog-close"
      aria-label="关闭图片预览"
      @click="closePreview"
    >
      <LuIcon name="x" :size="18" />
    </button>
    <figure class="lu-image-dialog-figure">
      <img
        class="lu-image-dialog-img"
        :class="
          [
            scale > 1 ? 'lu-image-dialog-img--pan' : '',
            dragging ? 'lu-image-dialog-img--dragging' : '',
          ]
            .filter(Boolean)
            .join(' ') || undefined
        "
        :style="`transform: translate(${offsetX}px, ${offsetY}px) scale(${scale})`"
        :src="src"
        :alt="alt || caption"
        @dblclick="toggleZoom"
        @pointerdown="handlePanStart"
        @pointermove="handlePanMove"
        @pointerup="handlePanEnd"
        @pointercancel="handlePanEnd"
      />
      <figcaption v-if="caption || alt" class="lu-image-dialog-caption">
        {{ caption || alt }}
      </figcaption>
    </figure>
    <div class="lu-image-dialog-toolbar" role="toolbar" aria-label="图片缩放">
      <button
        type="button"
        class="lu-image-dialog-tool"
        aria-label="缩小"
        :disabled="scale <= 0.5"
        @click="zoomOut"
      >
        <LuIcon paths="M5 12h14" :size="15" />
      </button>
      <output class="lu-image-dialog-zoom" aria-live="polite"
        >{{ Math.round(scale * 100) }}%</output
      >
      <button
        type="button"
        class="lu-image-dialog-tool"
        aria-label="放大"
        :disabled="scale >= 4"
        @click="zoomIn"
      >
        <LuIcon name="plus" :size="15" />
      </button>
      <button
        type="button"
        class="lu-image-dialog-tool lu-image-dialog-tool--reset"
        aria-label="重置为 100%"
        :disabled="scale === 1"
        @click="resetZoom"
      >
        1:1
      </button>
    </div>
  </dialog>
</template>
