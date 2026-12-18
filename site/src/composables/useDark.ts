import { ref, watch, type Ref } from 'vite-plugin-vue-static'

export interface UseDarkReturn {
  isDark: Ref<boolean>
  toggle: () => void
  setDark: (value: boolean) => void
}

export function useDark(storageKey = 'vst-theme'): UseDarkReturn {
  const isDark = ref(
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  )

  watch(isDark, (dark) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark)
    }
    try {
      localStorage.setItem(storageKey, dark ? 'dark' : 'light')
    } catch {
      // Ignore private mode storage errors
    }
  })

  function setDark(value: boolean): void {
    isDark.value = value
  }

  function toggle(): void {
    isDark.value = !isDark.value
  }

  return { isDark, toggle, setDark }
}
