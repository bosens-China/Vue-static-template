export interface LuThemePreset {
  id: string
  name: string
  lightBlue: string
  lightDarkBlue: string
  darkBlue: string
  darkDarkBlue: string
}

export type LuThemeMode = 'auto' | 'light' | 'dark'

export interface ThemeConfig {
  mode: LuThemeMode
  presetId: string
  radius: number
  componentHeight: number
  fontSize: number
}

export function resolveEffectiveTheme(
  mode: LuThemeMode,
  systemPrefersDark: boolean,
): 'light' | 'dark' {
  if (mode === 'auto') {
    return systemPrefersDark ? 'dark' : 'light'
  }
  return mode
}

export function cycleThemeMode(current: LuThemeMode): LuThemeMode {
  if (current === 'auto') {
    return 'light'
  }
  if (current === 'light') {
    return 'dark'
  }
  return 'auto'
}

export const LU_THEME_PRESETS: readonly LuThemePreset[] = [
  {
    id: 'lulu-blue',
    name: 'LuLu 经典蓝',
    lightBlue: '#2a80eb',
    lightDarkBlue: '#0057c3',
    darkBlue: '#3b82f6',
    darkDarkBlue: '#60a5fa',
  },
  {
    id: 'emerald',
    name: '青翠绿',
    lightBlue: '#109966',
    lightDarkBlue: '#0a754d',
    darkBlue: '#34d399',
    darkDarkBlue: '#10b981',
  },
  {
    id: 'indigo',
    name: '深邃靛',
    lightBlue: '#4f46e5',
    lightDarkBlue: '#3730a3',
    darkBlue: '#818cf8',
    darkDarkBlue: '#6366f1',
  },
  {
    id: 'amber',
    name: '琥珀金',
    lightBlue: '#d97706',
    lightDarkBlue: '#b45309',
    darkBlue: '#fbbf24',
    darkDarkBlue: '#f59e0b',
  },
  {
    id: 'crimson',
    name: '朱砂红',
    lightBlue: '#dc2626',
    lightDarkBlue: '#b91c1c',
    darkBlue: '#f87171',
    darkDarkBlue: '#ef4444',
  },
]

export const THEME_PRESETS: readonly LuThemePreset[] = LU_THEME_PRESETS

export function getThemePreset(presetId: string): LuThemePreset {
  return LU_THEME_PRESETS.find((item) => item.id === presetId) ?? LU_THEME_PRESETS[0]
}

export function buildThemeCssSnippet(config: ThemeConfig): string {
  const preset = getThemePreset(config.presetId)
  const radius = Math.max(0, Math.min(16, Math.round(config.radius)))
  const height = Math.max(32, Math.min(48, Math.round(config.componentHeight)))
  const font = Math.max(12, Math.min(16, Math.round(config.fontSize)))

  return [
    '/* LuLu Static (@vue-static-template/lulu) 自定义主题覆盖 */',
    ':root {',
    `  --ui-blue: ${preset.lightBlue};`,
    `  --ui-dark-blue: ${preset.lightDarkBlue};`,
    `  --ui-radius: ${radius}px;`,
    `  --ui-component-height: ${height}px;`,
    `  --ui-font: ${font}px;`,
    '}',
    '',
    'html.dark {',
    `  --ui-blue: ${preset.darkBlue};`,
    `  --ui-dark-blue: ${preset.darkDarkBlue};`,
    '}',
  ].join('\n')
}

/**
 * Build a self-contained anti-FOUC inline `<script>` body for `<head>`.
 * Resolves `auto`/`light`/`dark` polarity, dynamically derives light/dark
 * `--ui-blue`/`--ui-dark-blue` from `lulu-theme-preset`, and restores non-color
 * `--ui-*` overrides (`--ui-radius`, `--ui-component-height`, `--ui-font`) before first paint.
 */
export function buildThemeInitScript(): string {
  const presetMap: Record<string, [string, string, string, string]> = {}
  for (const preset of LU_THEME_PRESETS) {
    if (preset.id !== 'lulu-blue') {
      presetMap[preset.id] = [
        preset.lightBlue,
        preset.lightDarkBlue,
        preset.darkBlue,
        preset.darkDarkBlue,
      ]
    }
  }
  const serializedPresets = JSON.stringify(presetMap)

  return [
    ';(function () {',
    '  try {',
    '    var root = document.documentElement',
    "    var saved = localStorage.getItem('lulu-theme-mode')",
    "    var mode = saved === 'light' || saved === 'dark' || saved === 'auto' ? saved : 'auto'",
    "    var prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)",
    "    var isDark = mode === 'dark' || (mode === 'auto' && prefersDark)",
    "    var effective = isDark ? 'dark' : 'light'",
    '    root.dataset.themeMode = mode',
    "    root.classList.toggle('dark', isDark)",
    '    root.dataset.theme = effective',
    '    root.dataset.luTheme = effective',
    `    var presets = ${serializedPresets}`,
    "    var presetId = localStorage.getItem('lulu-theme-preset')",
    '    if (presetId && presets[presetId]) {',
    '      var palette = presets[presetId]',
    "      root.style.setProperty('--ui-blue', isDark ? palette[2] : palette[0])",
    "      root.style.setProperty('--ui-dark-blue', isDark ? palette[3] : palette[1])",
    '    }',
    "    var savedVars = localStorage.getItem('lulu-theme-vars') || localStorage.getItem('lulu-vst-custom-vars')",
    '    if (savedVars) {',
    '      var parsed = JSON.parse(savedVars)',
    '      Object.keys(parsed).forEach(function (key) {',
    "        if (key.indexOf('--ui-') === 0 && key !== '--ui-blue' && key !== '--ui-dark-blue') {",
    '          root.style.setProperty(key, parsed[key])',
    '        }',
    '      })',
    '    }',
    '  } catch (e) {}',
    '})()',
  ].join('\n')
}
