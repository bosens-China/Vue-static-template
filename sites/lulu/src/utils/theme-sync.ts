export interface AccentPreset {
  readonly id: 'lulu-blue' | 'emerald' | 'indigo'
  readonly labelZh: string
  readonly labelEn: string
  readonly light: string
  readonly lightDark: string
  readonly dark: string
  readonly darkHover: string
}

export const SITE_ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: 'lulu-blue',
    labelZh: 'LuLu 蓝',
    labelEn: 'LuLu Blue',
    light: '#2a80eb',
    lightDark: '#0057c3',
    dark: '#3b82f6',
    darkHover: '#60a5fa',
  },
  {
    id: 'emerald',
    labelZh: '青翠绿',
    labelEn: 'Emerald',
    light: '#109966',
    lightDark: '#0a754d',
    dark: '#34d399',
    darkHover: '#10b981',
  },
  {
    id: 'indigo',
    labelZh: '深邃靛',
    labelEn: 'Indigo',
    light: '#4f46e5',
    lightDark: '#3730a3',
    dark: '#818cf8',
    darkHover: '#6366f1',
  },
]

const SHARED_THEME_KEY = 'lu-theme'
const LULU_MODE_KEY = 'lulu-theme-mode'
const LULU_PRESET_KEY = 'lulu-theme-preset'

export function getSavedAccentPreset(): AccentPreset['id'] {
  if (typeof window === 'undefined') return 'lulu-blue'
  try {
    const saved = window.localStorage.getItem(LULU_PRESET_KEY)
    if (saved === 'emerald' || saved === 'indigo' || saved === 'lulu-blue') {
      return saved
    }
  } catch {
    // ignore private storage restrictions
  }
  return 'lulu-blue'
}

export function applyAccentPreset(presetId: AccentPreset['id'], persist = true): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const isDark = root.classList.contains('dark')
  const preset = SITE_ACCENT_PRESETS.find((p) => p.id === presetId) ?? SITE_ACCENT_PRESETS[0]
  if (preset.id === 'lulu-blue') {
    root.style.removeProperty('--ui-blue')
    root.style.removeProperty('--ui-dark-blue')
  } else {
    root.style.setProperty('--ui-blue', isDark ? preset.dark : preset.light)
    root.style.setProperty('--ui-dark-blue', isDark ? preset.darkHover : preset.lightDark)
  }
  root.dataset.luluAccent = preset.id
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LULU_PRESET_KEY, preset.id)
    } catch {
      // ignore private storage restrictions
    }
  }
}

export function toggleSiteColorMode(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  const root = document.documentElement
  const next: 'light' | 'dark' = root.classList.contains('dark') ? 'light' : 'dark'
  root.classList.toggle('dark', next === 'dark')
  root.dataset.theme = next
  root.dataset.luTheme = next
  root.dataset.themeMode = next
  try {
    window.localStorage.setItem(SHARED_THEME_KEY, next)
    window.localStorage.setItem(LULU_MODE_KEY, next)
  } catch {
    // ignore private storage restrictions
  }
  applyAccentPreset(getSavedAccentPreset(), false)
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('lulu-theme-updated', { detail: { mode: next } }))
  }
  return next
}

export function syncColorModeStorageListener(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('lulu-theme-updated', () => {
    const mode = document.documentElement.dataset.theme
    if (mode === 'dark' || mode === 'light') {
      try {
        window.localStorage.setItem(SHARED_THEME_KEY, mode)
      } catch {
        // ignore storage error
      }
    }
    applyAccentPreset(getSavedAccentPreset(), false)
  })
}
