<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import { useDialog } from '@/composables/useDialog'
import UiButton from './UiButton.vue'

const {
  title,
  description = '',
  triggerLabel = '打开弹窗',
  closeLabel = '关闭',
} = defineProps<{
  title: string
  description?: string
  triggerLabel?: string
  closeLabel?: string
}>()

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const {
  open: openDialog,
  close: closeDialog,
  handleBackdropPointerDown,
  handleBackdropClick,
} = useDialog(dialogEl)
</script>

<template>
  <div class="inline-block">
    <span class="inline-flex" @click="openDialog">
      <slot name="trigger">
        <UiButton>{{ triggerLabel }}</UiButton>
      </slot>
    </span>

    <dialog
      ref="dialogEl"
      class="ui-dialog w-[min(92vw,460px)] rounded-lg border border-border bg-card text-card-foreground p-0 shadow-xl"
      @pointerdown="handleBackdropPointerDown"
      @mousedown="handleBackdropPointerDown"
      @click="handleBackdropClick"
    >
      <div class="p-6 space-y-4">
        <header class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <h3 class="text-lg font-semibold leading-none tracking-tight m-0">{{ title }}</h3>
            <p v-if="description" class="text-sm text-muted-foreground m-0">{{ description }}</p>
          </div>
          <UiButton
            variant="ghost"
            size="icon"
            title="关闭弹窗"
            aria-label="关闭弹窗"
            class="text-muted-foreground"
            @click="closeDialog"
          >
            <span class="i-lucide-x text-base" aria-hidden="true"></span>
          </UiButton>
        </header>

        <div class="text-sm text-foreground leading-relaxed">
          <slot />
        </div>

        <footer class="flex items-center justify-end gap-2 pt-2">
          <slot name="footer">
            <UiButton variant="outline" @click="closeDialog">
              {{ closeLabel }}
            </UiButton>
          </slot>
        </footer>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.ui-dialog {
  margin: auto;
  color: hsl(var(--card-foreground));
  background-color: hsl(var(--card));
}

.ui-dialog::backdrop {
  background-color: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(2px);
}
</style>
