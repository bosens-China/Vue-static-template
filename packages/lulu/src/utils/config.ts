export type LuConfigTheme = 'inherit' | 'light' | 'dark'
export type LuConfigDensity = 'sm' | 'md' | 'lg'
export type LuConfigMotion = 'normal' | 'fast' | 'none'

export interface LuConfigOptions {
  theme?: LuConfigTheme
  size?: LuConfigDensity
  primaryColor?: string
  primaryHoverColor?: string
  successColor?: string
  warningColor?: string
  dangerColor?: string
  radius?: number | string
  componentHeight?: number | string
  fontSize?: number | string
  space?: number | string
  motion?: LuConfigMotion
  scrollbarSize?: number | string
  zIndex?: number
  tokens?: Record<string, string | number>
}

const DENSITY_PRESETS: Record<LuConfigDensity, { height: string; font: string; space: string }> = {
  sm: { height: '32px', font: '13px', space: '8px' },
  md: { height: '40px', font: '14px', space: '12px' },
  lg: { height: '46px', font: '15px', space: '16px' },
}

const MOTION_PRESETS: Record<LuConfigMotion, string> = {
  normal: '0.2s',
  fast: '0.1s',
  none: '0s',
}

function formatCssLength(value: number | string | undefined): string | undefined {
  if (value === undefined || value === '') {
    return undefined
  }
  return typeof value === 'number' ? `${value}px` : value
}

/**
 * Resolve LuConfigProvider props into an inline CSS custom-property map.
 * Because CSS custom properties cascade natively through the DOM tree,
 * both root-level global config and nested local overrides work at 0 B JS.
 */
export function buildConfigTokenVars(options: LuConfigOptions): Record<string, string> {
  const vars: Record<string, string> = {}

  if (options.size && options.size in DENSITY_PRESETS) {
    const preset = DENSITY_PRESETS[options.size]
    vars['--ui-component-height'] = preset.height
    vars['--ui-font'] = preset.font
    vars['--ui-space'] = preset.space
    vars['--ui-space-md'] = preset.space
  }

  if (options.primaryColor) {
    vars['--ui-blue'] = options.primaryColor
    vars['--ui-dark-blue'] = options.primaryHoverColor
      ? options.primaryHoverColor
      : options.theme === 'dark'
        ? `color-mix(in srgb, ${options.primaryColor} 82%, #ffffff)`
        : `color-mix(in srgb, ${options.primaryColor} 84%, #000000)`
    vars['--ui-focus-ring'] = `color-mix(in srgb, ${options.primaryColor} 28%, transparent)`
    vars['--ui-list-selected'] =
      `color-mix(in srgb, ${options.primaryColor} 14%, var(--ui-white, #ffffff))`
  } else if (options.primaryHoverColor) {
    vars['--ui-dark-blue'] = options.primaryHoverColor
  }

  if (options.successColor) {
    vars['--ui-green'] = options.successColor
  }
  if (options.warningColor) {
    vars['--ui-orange'] = options.warningColor
  }
  if (options.dangerColor) {
    vars['--ui-red'] = options.dangerColor
  }

  const radius = formatCssLength(options.radius)
  if (radius) {
    vars['--ui-radius'] = radius
  }

  const height = formatCssLength(options.componentHeight)
  if (height) {
    vars['--ui-component-height'] = height
  }

  const font = formatCssLength(options.fontSize)
  if (font) {
    vars['--ui-font'] = font
  }

  const space = formatCssLength(options.space)
  if (space) {
    vars['--ui-space'] = space
    vars['--ui-space-md'] = space
  }

  if (options.motion && options.motion in MOTION_PRESETS) {
    vars['--ui-animate-time'] = MOTION_PRESETS[options.motion]
  }

  const sbSize = formatCssLength(options.scrollbarSize)
  if (sbSize) {
    vars['--ui-scrollbar-size'] = sbSize
  }

  if (typeof options.zIndex === 'number' && Number.isFinite(options.zIndex)) {
    vars['--ui-z-index'] = String(Math.round(options.zIndex))
  }

  if (options.tokens) {
    for (const [key, rawVal] of Object.entries(options.tokens)) {
      const tokenName = key.startsWith('--') ? key : `--ui-${key}`
      vars[tokenName] = String(rawVal)
    }
  }

  return vars
}

export function serializeConfigStyle(options: LuConfigOptions): string | undefined {
  const entries = Object.entries(buildConfigTokenVars(options))
  if (entries.length === 0) {
    return undefined
  }
  return entries.map(([k, v]) => `${k}: ${v}`).join('; ')
}
