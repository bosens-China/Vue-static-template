import { ref } from 'vite-plugin-vue-static/reactivity'
import { copyText } from '../utils/clipboard.js'

export interface UseClipboardOptions {
  /** Milliseconds before `copied` automatically resets to `false` (default 1800, 0 disables). */
  timeout?: number
}

/**
 * Reactive clipboard composable built on top of the imperative `copyText` helper.
 */
export function useClipboard(options: UseClipboardOptions = {}) {
  const timeout = options.timeout ?? 1800
  const copied = ref(false)
  let resetTimer: number | undefined

  function clearTimer() {
    if (resetTimer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(resetTimer)
      resetTimer = undefined
    }
  }

  function reset() {
    clearTimer()
    copied.value = false
  }

  async function copy(text: string): Promise<boolean> {
    const ok = await copyText(text)
    if (!ok) {
      return false
    }
    copied.value = true
    clearTimer()
    if (timeout > 0 && typeof window !== 'undefined') {
      resetTimer = window.setTimeout(() => {
        copied.value = false
        resetTimer = undefined
      }, timeout)
    }
    return true
  }

  return {
    copied,
    copy,
    reset,
  }
}
