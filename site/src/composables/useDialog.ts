import type { TemplateRef } from 'vite-plugin-vue-static'

export interface UseDialogReturn {
  open: () => void
  close: () => void
  handleBackdropClick: (event: MouseEvent) => void
}

export function useDialog(dialogEl: TemplateRef<HTMLDialogElement | null>): UseDialogReturn {
  function open(): void {
    const dialog = dialogEl.value
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }

  function close(): void {
    dialogEl.value?.close()
  }

  function handleBackdropClick(event: MouseEvent): void {
    if (event.target === dialogEl.value) {
      dialogEl.value?.close()
    }
  }

  return { open, close, handleBackdropClick }
}
