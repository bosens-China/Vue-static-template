<script setup lang="ts">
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

const dialogEl = useTemplateRef('dialogEl')

function openDialog() {
  dialogEl.value?.showModal()
}

function closeDialog() {
  dialogEl.value?.close()
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === dialogEl.value) {
    dialogEl.value?.close()
  }
}
</script>

<template>
  <div class="inline-block">
    <span class="inline-flex" @click="openDialog">
      <slot name="trigger">
        <button
          type="button"
          class="inline-flex items-center justify-center h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium cursor-pointer hover:opacity-90"
        >
          {{ triggerLabel }}
        </button>
      </slot>
    </span>

    <dialog
      ref="dialogEl"
      class="ui-dialog w-[min(92vw,460px)] rounded-lg border border-border bg-card text-card-foreground p-0 shadow-xl"
      @click="handleBackdropClick"
    >
      <div class="p-6 space-y-4">
        <header class="flex items-start justify-between gap-4">
          <div class="space-y-1">
            <h3 class="text-lg font-semibold leading-none tracking-tight m-0">{{ title }}</h3>
            <p v-if="description" class="text-sm text-muted-foreground m-0">{{ description }}</p>
          </div>
          <button
            type="button"
            title="关闭弹窗"
            aria-label="关闭弹窗"
            class="inline-flex items-center justify-center w-8 h-8 rounded-md bg-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground cursor-pointer"
            @click="closeDialog"
          >
            <span class="i-lucide-x text-base" aria-hidden="true"></span>
          </button>
        </header>

        <div class="text-sm text-foreground leading-relaxed">
          <slot />
        </div>

        <footer class="flex items-center justify-end gap-2 pt-2">
          <slot name="footer">
            <button
              type="button"
              class="inline-flex items-center justify-center h-9 px-4 rounded-md border border-input bg-background text-foreground text-sm font-medium cursor-pointer hover:bg-accent"
              @click="closeDialog"
            >
              {{ closeLabel }}
            </button>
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
