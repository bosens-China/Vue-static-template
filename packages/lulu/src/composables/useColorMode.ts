import { computed, ref, watch } from 'vite-plugin-vue-static/reactivity'
import {
  COLOR_MODE_STORAGE_KEY,
  COLOR_MODE_SYNC_EVENT,
  applyColorMode,
  formatColorModeLabel,
  getColorMode,
  getSystemPrefersDark,
  isValidColorMode,
  nextColorMode,
  resolveColorMode,
  type LuColorMode,
  type LuColorModeSyncDetail,
  type LuResolvedColorMode,
} from '../utils/color-mode.js'

export type { LuColorMode, LuResolvedColorMode }

function createColorModeStore() {
  const mode = ref<LuColorMode>(getColorMode())
  const systemDark = ref<boolean>(getSystemPrefersDark())

  const resolvedMode = computed<LuResolvedColorMode>(() =>
    resolveColorMode(mode.value, systemDark.value),
  )
  const isDark = computed(() => resolvedMode.value === 'dark')
  const modeLabel = computed(() => formatColorModeLabel(mode.value))

  let lastAppliedMode: LuColorMode = mode.value
  let syncingFromExternal = false

  function commit(broadcast: boolean, persist: boolean) {
    lastAppliedMode = mode.value
    if (typeof window === 'undefined') return
    applyColorMode(mode.value, { broadcast, persist })
  }

  if (typeof window !== 'undefined') {
    commit(false, false)
  }

  function applyExternalMode(next: LuColorMode) {
    if (next === mode.value) return
    syncingFromExternal = true
    mode.value = next
    syncingFromExternal = false
    commit(false, false)
  }

  if (typeof window !== 'undefined' && !globalListenersBound) {
    globalListenersBound = true
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (mql && typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', (event: MediaQueryListEvent) => {
        systemDark.value = event.matches
        if (mode.value === 'auto') {
          commit(false, false)
        }
      })
    }

    window.addEventListener(COLOR_MODE_SYNC_EVENT, (event: Event) => {
      const detail = (event as CustomEvent<LuColorModeSyncDetail>).detail
      if (detail && isValidColorMode(detail.mode)) {
        applyExternalMode(detail.mode)
      }
    })

    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key !== null && event.key !== COLOR_MODE_STORAGE_KEY) {
        return
      }
      applyExternalMode(getColorMode())
    })
  }

  watch(mode, () => {
    if (!syncingFromExternal && mode.value !== lastAppliedMode) {
      commit(true, true)
    }
  })

  function setMode(next: LuColorMode) {
    mode.value = next
  }

  function toggleMode() {
    mode.value = nextColorMode(mode.value)
  }

  function toggleDark() {
    mode.value = isDark.value ? 'light' : 'dark'
  }

  return {
    mode,
    resolvedMode,
    isDark,
    modeLabel,
    setMode,
    toggleMode,
    toggleDark,
  }
}

type LuColorModeStore = ReturnType<typeof createColorModeStore>

let sharedColorModeStore: LuColorModeStore | null = null
let globalListenersBound = false

/**
 * Lightweight auto/light/dark color mode composable.
 * Shares `lulu-theme-mode` and `lulu-theme-updated` with `useTheme()` without
 * pulling `LU_THEME_PRESETS` or CSS snippet generation into client bundles.
 */
export function useColorMode(): LuColorModeStore {
  if (!sharedColorModeStore) {
    sharedColorModeStore = createColorModeStore()
  }
  return sharedColorModeStore
}
