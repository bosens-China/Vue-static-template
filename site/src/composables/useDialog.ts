import type { TemplateRef } from 'vite-plugin-vue-static'

export interface UseDialogReturn {
  open: () => void
  close: () => void
  handleBackdropPointerDown: (event: MouseEvent) => void
  handleBackdropClick: (event: MouseEvent) => void
}

export function useDialog(dialogEl: TemplateRef<HTMLDialogElement | null>): UseDialogReturn {
  let backdropPressed = false

  function open(): void {
    backdropPressed = false
    const dialog = dialogEl.value
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }

  function close(): void {
    backdropPressed = false
    dialogEl.value?.close()
  }

  function handleBackdropPointerDown(event: MouseEvent): void {
    backdropPressed = event.target === dialogEl.value
  }

  function handleBackdropClick(event: MouseEvent): void {
    const shouldClose = backdropPressed && event.target === dialogEl.value
    backdropPressed = false
    if (shouldClose) {
      dialogEl.value?.close()
    }
  }

  return { open, close, handleBackdropPointerDown, handleBackdropClick }
}
