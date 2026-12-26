import { computed, ref, watch } from 'vite-plugin-vue-static/reactivity'
import {
  COLOR_MODE_STORAGE_KEY,
  COLOR_MODE_SYNC_EVENT,
  formatColorModeLabel,
  getColorMode,
  getSystemPrefersDark,
} from '../utils/color-mode.js'
import {
  LU_THEME_PRESETS,
  buildThemeCssSnippet,
  cycleThemeMode,
  getThemePreset,
  resolveEffectiveTheme,
  type LuThemeMode,
  type LuThemePreset,
} from '../utils/theme.js'

export { LU_THEME_PRESETS }
export type { LuThemeMode, LuThemePreset }

const MODE_STORAGE_KEY = COLOR_MODE_STORAGE_KEY
const VARS_STORAGE_KEY = 'lulu-theme-vars'
const LEGACY_VARS_STORAGE_KEY = 'lulu-vst-custom-vars'
const PRESET_STORAGE_KEY = 'lulu-theme-preset'
const SYNC_EVENT_NAME = COLOR_MODE_SYNC_EVENT

const DEFAULT_PRESET_ID = 'lulu-blue'
const DEFAULT_RADIUS = 4
const DEFAULT_COMPONENT_HEIGHT = 40
const DEFAULT_FONT_SIZE = 14

interface ThemeSyncDetail {
  mode?: LuThemeMode
  presetId?: string
  radius?: number
  componentHeight?: number
  fontSize?: number
}

function readStoredPreset(): string {
  if (typeof window === 'undefined') return DEFAULT_PRESET_ID
  try {
    const saved = window.localStorage.getItem(PRESET_STORAGE_KEY)
    if (!saved) return DEFAULT_PRESET_ID
    return LU_THEME_PRESETS.some((item) => item.id === saved) ? saved : DEFAULT_PRESET_ID
  } catch {
    return DEFAULT_PRESET_ID
  }
}

function readStoredNumber(varName: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback
  try {
    const raw =
      window.localStorage.getItem(VARS_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_VARS_STORAGE_KEY)
    if (!raw) return fallback
    const val = (JSON.parse(raw) as Record<string, string>)[varName]
    if (!val) return fallback
    const num = parseInt(val, 10)
    return Number.isFinite(num) ? num : fallback
  } catch {
    return fallback
  }
}

function createThemeStore() {
  const mode = ref<LuThemeMode>(getColorMode())
  const systemDark = ref<boolean>(getSystemPrefersDark())
  const presetId = ref<string>(readStoredPreset())
  const radius = ref<number>(readStoredNumber('--ui-radius', DEFAULT_RADIUS))
  const componentHeight = ref<number>(
    readStoredNumber('--ui-component-height', DEFAULT_COMPONENT_HEIGHT),
  )
  const fontSize = ref<number>(readStoredNumber('--ui-font', DEFAULT_FONT_SIZE))

  const resolvedMode = computed<'light' | 'dark'>(() =>
    resolveEffectiveTheme(mode.value, systemDark.value),
  )
  const isDark = computed(() => resolvedMode.value === 'dark')
  const activePreset = computed(() => getThemePreset(presetId.value))
  const modeLabel = computed(() => formatColorModeLabel(mode.value))

  const cssSnippet = computed(() =>
    buildThemeCssSnippet({
      mode: mode.value,
      presetId: presetId.value,
      radius: radius.value,
      componentHeight: componentHeight.value,
      fontSize: fontSize.value,
    }),
  )

  const getStateSignature = () =>
    `${mode.value}|${presetId.value}|${radius.value}|${componentHeight.value}|${fontSize.value}`

  let lastAppliedSignature = getStateSignature()
  let syncingFromExternal = false

  function applyDom(): Record<string, string> {
    const nonColorVars: Record<string, string> = {}
    if (radius.value !== DEFAULT_RADIUS) {
      nonColorVars['--ui-radius'] = `${radius.value}px`
    }
    if (componentHeight.value !== DEFAULT_COMPONENT_HEIGHT) {
      nonColorVars['--ui-component-height'] = `${componentHeight.value}px`
    }
    if (fontSize.value !== DEFAULT_FONT_SIZE) {
      nonColorVars['--ui-font'] = `${fontSize.value}px`
    }

    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return nonColorVars
    }

    const root = document.documentElement
    const effective = resolveEffectiveTheme(mode.value, systemDark.value)
    const dark = effective === 'dark'
    root.classList.toggle('dark', dark)
    root.dataset.theme = effective
    root.dataset.luTheme = effective
    root.dataset.themeMode = mode.value

    if (presetId.value !== DEFAULT_PRESET_ID) {
      const preset = getThemePreset(presetId.value)
      root.style.setProperty('--ui-blue', dark ? preset.darkBlue : preset.lightBlue)
      root.style.setProperty('--ui-dark-blue', dark ? preset.darkDarkBlue : preset.lightDarkBlue)
    } else {
      root.style.removeProperty('--ui-blue')
      root.style.removeProperty('--ui-dark-blue')
    }

    for (const key of ['--ui-radius', '--ui-component-height', '--ui-font'] as const) {
      const val = nonColorVars[key]
      if (val) {
        root.style.setProperty(key, val)
      } else {
        root.style.removeProperty(key)
      }
    }

    return nonColorVars
  }

  function applyToDocument(broadcast = true, persist = true) {
    lastAppliedSignature = getStateSignature()
    if (typeof window === 'undefined') return

    const nonColorVars = applyDom()

    if (persist) {
      try {
        window.localStorage.setItem(MODE_STORAGE_KEY, mode.value)
        if (presetId.value !== DEFAULT_PRESET_ID) {
          window.localStorage.setItem(PRESET_STORAGE_KEY, presetId.value)
        } else {
          window.localStorage.removeItem(PRESET_STORAGE_KEY)
        }
        if (Object.keys(nonColorVars).length > 0) {
          window.localStorage.setItem(VARS_STORAGE_KEY, JSON.stringify(nonColorVars))
          window.localStorage.removeItem(LEGACY_VARS_STORAGE_KEY)
        } else {
          window.localStorage.removeItem(VARS_STORAGE_KEY)
          window.localStorage.removeItem(LEGACY_VARS_STORAGE_KEY)
        }
      } catch {
        // ignore private storage restrictions
      }
    }

    if (broadcast) {
      window.dispatchEvent(
        new CustomEvent<ThemeSyncDetail>(SYNC_EVENT_NAME, {
          detail: {
            mode: mode.value,
            presetId: presetId.value,
            radius: radius.value,
            componentHeight: componentHeight.value,
            fontSize: fontSize.value,
          },
        }),
      )
    }
  }

  // Immediately hydrate DOM on browser initialization so external npm consumers
  // without an inline `<head>` anti-FOUC script get accurate theme & preset polarity.
  if (typeof window !== 'undefined') {
    applyToDocument(false, false)
  }

  function applyExternalState(detail: ThemeSyncDetail) {
    let changed = false
    syncingFromExternal = true
    if (detail.mode && detail.mode !== mode.value) {
      mode.value = detail.mode
      changed = true
    }
    if (detail.presetId && detail.presetId !== presetId.value) {
      presetId.value = detail.presetId
      changed = true
    }
    if (typeof detail.radius === 'number' && detail.radius !== radius.value) {
      radius.value = detail.radius
      changed = true
    }
    if (
      typeof detail.componentHeight === 'number' &&
      detail.componentHeight !== componentHeight.value
    ) {
      componentHeight.value = detail.componentHeight
      changed = true
    }
    if (typeof detail.fontSize === 'number' && detail.fontSize !== fontSize.value) {
      fontSize.value = detail.fontSize
      changed = true
    }
    syncingFromExternal = false
    if (changed) {
      applyToDocument(false, false)
    }
  }

  if (typeof window !== 'undefined' && !globalListenersBound) {
    globalListenersBound = true
    if (window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)')
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', (event: MediaQueryListEvent) => {
          systemDark.value = event.matches
          if (mode.value === 'auto') {
            applyToDocument(false, false)
          }
        })
      }
    }

    window.addEventListener(SYNC_EVENT_NAME, (event: Event) => {
      const detail = (event as CustomEvent<ThemeSyncDetail>).detail
      if (detail) applyExternalState(detail)
    })

    window.addEventListener('storage', (event: StorageEvent) => {
      if (
        event.key !== null &&
        event.key !== MODE_STORAGE_KEY &&
        event.key !== PRESET_STORAGE_KEY &&
        event.key !== VARS_STORAGE_KEY
      ) {
        return
      }
      applyExternalState({
        mode: getColorMode(),
        presetId: readStoredPreset(),
        radius: readStoredNumber('--ui-radius', DEFAULT_RADIUS),
        componentHeight: readStoredNumber('--ui-component-height', DEFAULT_COMPONENT_HEIGHT),
        fontSize: readStoredNumber('--ui-font', DEFAULT_FONT_SIZE),
      })
    })
  }

  // `syncingFromExternal` guards synchronous watch runtimes (<= 0.12), while
  // `lastAppliedSignature` deduplicates post-flush microtask batches (>= 0.13).
  watch([mode, presetId, radius, componentHeight, fontSize], () => {
    if (!syncingFromExternal && getStateSignature() !== lastAppliedSignature) {
      applyToDocument(true, true)
    }
  })

  function setMode(next: LuThemeMode) {
    mode.value = next
  }

  function toggleMode() {
    mode.value = cycleThemeMode(mode.value)
  }

  function toggleDark() {
    mode.value = isDark.value ? 'light' : 'dark'
  }

  function selectPreset(id: string) {
    presetId.value = id
  }

  function setRadius(next: number) {
    radius.value = Math.max(0, Math.min(16, Math.round(next)))
  }

  function setComponentHeight(next: number) {
    componentHeight.value = Math.max(32, Math.min(48, Math.round(next)))
  }

  function setFontSize(next: number) {
    fontSize.value = Math.max(12, Math.min(16, Math.round(next)))
  }

  function resetTheme() {
    syncingFromExternal = true
    mode.value = 'auto'
    presetId.value = DEFAULT_PRESET_ID
    radius.value = DEFAULT_RADIUS
    componentHeight.value = DEFAULT_COMPONENT_HEIGHT
    fontSize.value = DEFAULT_FONT_SIZE
    syncingFromExternal = false
    applyToDocument(true, true)
  }

  return {
    mode,
    resolvedMode,
    isDark,
    modeLabel,
    presetId,
    activePreset,
    radius,
    componentHeight,
    fontSize,
    cssSnippet,
    presets: LU_THEME_PRESETS,
    setMode,
    toggleMode,
    toggleDark,
    selectPreset,
    setRadius,
    setComponentHeight,
    setFontSize,
    resetTheme,
  }
}

type LuThemeStore = ReturnType<typeof createThemeStore>

let sharedThemeStore: LuThemeStore | null = null
let globalListenersBound = false

/**
 * Shared auto/light/dark theme & CSS variable customizer composable.
 * Defaults to `auto` (tracks OS prefers-color-scheme live) and compiles into
 * a deduplicated composable chunk under vite-plugin-vue-static.
 */
export function useTheme(): LuThemeStore {
  if (!sharedThemeStore) {
    sharedThemeStore = createThemeStore()
  }
  return sharedThemeStore
}
