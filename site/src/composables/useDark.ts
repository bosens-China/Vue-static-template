import { computed, ref, watch, type ComputedRef, type Ref } from 'vite-plugin-vue-static'

export type ThemeMode = 'auto' | 'light' | 'dark'

export interface UseDarkReturn {
  mode: Ref<ThemeMode>
  isDark: ComputedRef<boolean>
  setMode: (next: ThemeMode) => void
  cycleMode: () => void
  toggle: () => void
  setDark: (value: boolean) => void
}

const DEFAULT_STORAGE_KEY = 'vst-theme'
const MODE_ORDER: readonly ThemeMode[] = ['auto', 'light', 'dark']

function parseThemeMode(raw: string | null | undefined): ThemeMode {
  return raw === 'light' || raw === 'dark' || raw === 'auto' ? raw : 'auto'
}

function readInitialMode(storageKey: string): ThemeMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(storageKey)
      if (saved !== null) return parseThemeMode(saved)
    }
  } catch {
    // Fall back to pre-applied attribute or auto
  }
  if (storageKey === DEFAULT_STORAGE_KEY && typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.themeMode
    if (attr === 'auto' || attr === 'light' || attr === 'dark') {
      return attr
    }
  }
  return 'auto'
}

export function useDark(storageKey = DEFAULT_STORAGE_KEY): UseDarkReturn {
  const media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null

  const mode = ref<ThemeMode>(readInitialMode(storageKey))
  const systemDark = ref<boolean>(
    media
      ? media.matches
      : typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  )

  const isDark = computed(() => (mode.value === 'auto' ? systemDark.value : mode.value === 'dark'))

  function applyTheme(currentMode: ThemeMode, dark: boolean): void {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.dataset.themeMode = currentMode
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    }
  }

  function persistMode(currentMode: ThemeMode): void {
    try {
      localStorage.setItem(storageKey, currentMode)
    } catch {
      // Ignore private mode storage errors
    }
  }

  applyTheme(mode.value, isDark.value)

  watch(mode, (nextMode) => {
    applyTheme(nextMode, nextMode === 'auto' ? systemDark.value : nextMode === 'dark')
  })

  watch(isDark, (dark) => {
    applyTheme(mode.value, dark)
  })

  if (media) {
    const onSystemChange = (event: MediaQueryListEvent) => {
      systemDark.value = event.matches
    }
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onSystemChange)
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) {
        mode.value = parseThemeMode(event.newValue)
      }
    })
  }

  function setMode(next: ThemeMode): void {
    mode.value = next
    persistMode(next)
  }

  function cycleMode(): void {
    const idx = MODE_ORDER.indexOf(mode.value)
    setMode(MODE_ORDER[(idx + 1) % MODE_ORDER.length] ?? 'auto')
  }

  function setDark(value: boolean): void {
    setMode(value ? 'dark' : 'light')
  }

  function toggle(): void {
    setMode(isDark.value ? 'light' : 'dark')
  }

  return { mode, isDark, setMode, cycleMode, toggle, setDark }
}
