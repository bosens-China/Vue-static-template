import { ref, type Ref } from 'vite-plugin-vue-static'

export interface UseClipboardReturn {
  copied: Ref<boolean>
  copy: (text: string) => void
  reset: () => void
}

export function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
  }
}

export function copyTextToClipboard(text: string, onCopied: () => void): void {
  if (!text) return
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(
      () => onCopied(),
      () => {
        if (fallbackCopy(text)) onCopied()
      },
    )
    return
  }
  if (fallbackCopy(text)) onCopied()
}

export function useClipboard(resetDelay = 1600): UseClipboardReturn {
  const copied = ref(false)
  let timer = 0

  function reset(): void {
    if (timer) {
      window.clearTimeout(timer)
      timer = 0
    }
    copied.value = false
  }

  function markCopied(): void {
    if (timer) window.clearTimeout(timer)
    copied.value = true
    timer = window.setTimeout(() => {
      copied.value = false
      timer = 0
    }, resetDelay)
  }

  function copy(text: string): void {
    copyTextToClipboard(text, markCopied)
  }

  return { copied, copy, reset }
}
