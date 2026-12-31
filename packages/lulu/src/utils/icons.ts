/**
 * Built-in curated stroke icons (24x24 viewBox) + extensible custom icon registry.
 *
 * Design rationale for Vue Static Template:
 * 1. Built-in icons compile to static inline `<path d="...">` (0 B JS, only icons
 *    referenced in templates enter HTML — zero unused icon bloat).
 * 2. Custom icons are supported via `paths` prop, default `<slot>` SVG, or
 *    `registerIcons()` paired with TypeScript module augmentation of
 *    `LuCustomIconRegistry` for full IDE autocomplete.
 */
export const LU_ICON_PATHS = {
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  ],
  moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
  monitor: [
    'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
    'M8 21h8',
    'M12 17v4',
  ],
  palette: [
    'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.66h2c3.05 0 5.56-2.5 5.56-5.55C22 6.01 17.5 2 12 2Z',
    'M13.5 6.5h.01M17.5 10.5h.01M8.5 7.5h.01M6.5 12.5h.01',
  ],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  x: ['M18 6 6 18M6 6l12 12'],
  check: ['M20 6 9 17l-5-5'],
  copy: [
    'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z',
    'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  ],
  code: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevron-up': ['m18 15-6-6-6 6'],
  'chevron-right': ['m9 18 6-6-6-6'],
  'chevron-left': ['m15 18-6-6 6-6'],
  'arrow-right': ['M5 12h14M12 5l7 7-7 7'],
  'arrow-left': ['M19 12H5M12 19l-7-7 7-7'],
  'arrow-up': ['M12 19V5M5 12l7-7 7 7'],
  search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 'm21 21-4.3-4.3'],
  filter: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3Z'],
  sliders: ['M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3', 'M2 14h4M10 8h4M18 16h4'],
  settings: [
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
  ],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 16v-4M12 8h.01'],
  'check-circle': ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'm9 12 2 2 4-4'],
  'alert-triangle': [
    'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z',
    'M12 9v4M12 17h.01',
  ],
  'alert-circle': ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 8v4M12 16h.01'],
  'external-link': [
    'M15 3h6v6',
    'M10 14 21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ],
  github: [
    'M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.8c.85 0 1.7.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z',
  ],
  layers: ['M12 2 2 7l10 5 10-5-10-5Z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
  'layout-grid': [
    'M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
    'M15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
    'M15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z',
    'M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z',
  ],
  'book-open': [
    'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z',
    'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z',
  ],
  'file-text': [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
    'M14 2v6h6',
    'M16 13H8M16 17H8',
  ],
  terminal: ['M4 17l6-6-6-6', 'M12 19h8'],
  'refresh-cw': [
    'M21 2v6h-6',
    'M3 12a9 9 0 0 1 15-6.7L21 8',
    'M3 22v-6h6',
    'M21 12a9 9 0 0 1-15 6.7L3 16',
  ],
  plus: ['M12 5v14M5 12h14'],
  'trash-2': [
    'M3 6h18',
    'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6',
    'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
    'M10 11v6M14 11v6',
  ],
  download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  package: [
    'M16.5 9.4 7.55 4.24',
    'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z',
    'M3.29 7 12 12l8.71-5',
    'M12 22V12',
  ],
  zap: ['M13 2 3 14h9l-1 8 10-12h-9l1-8Z'],
  eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'],
  'panel-right': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
    'M15 3v18',
  ],
  'shield-check': ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'm9 12 2 2 4-4'],
  user: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  list: ['M8 6h13M8 12h13M8 18h13', 'M3 6h.01M3 12h.01M3 18h.01'],
  star: [
    'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z',
  ],
  bookmark: ['M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16Z'],
  rss: ['M4 11a9 9 0 0 1 9 9', 'M4 4a16 16 0 0 1 16 16', 'M5 18a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z'],
  calendar: [
    'M8 2v4M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  ],
  clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 6v6l4 2'],
  tag: ['M12 2H2v10l9.29 9.29a1 1 0 0 0 1.41 0l6.59-6.59a1 1 0 0 0 0-1.41L12 2Z', 'M7 7h.01'],
  hash: ['M4 9h16M4 15h16M10 3 8 21M16 3l-2 18'],
  link: [
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  ],
  folder: [
    'M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z',
  ],
  'share-2': [
    'M18 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    'M6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    'M18 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    'M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98',
  ],
  heart: [
    'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
  ],
  'message-square': ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z'],
  globe: [
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z',
  ],
  mail: [
    'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7',
  ],
  edit: [
    'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7',
    'M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z',
  ],
} as const satisfies Record<string, readonly string[]>

/**
 * Extend this empty interface via TypeScript module augmentation to get
 * IDE autocomplete for custom icons registered with `registerIcons()`.
 *
 * @example
 * declare module '@vue-static-template/lulu/utils/icons' {
 *   interface LuCustomIconRegistry {
 *     'brand-rocket': true
 *   }
 * }
 */
export interface LuCustomIconRegistry {}

export type LuBuiltinIconName = keyof typeof LU_ICON_PATHS
export type LuCustomIconName = Extract<keyof LuCustomIconRegistry, string>
export type LuIconName = LuBuiltinIconName | LuCustomIconName

export interface LuIconDefinition {
  readonly viewBox?: string
  readonly paths: readonly string[]
  readonly filled?: boolean
}

export const LU_FILLED_ICONS: ReadonlySet<string> = new Set(['github'])

const customIconStore: Record<string, LuIconDefinition> = {}

export const LU_ICON_NAMES = Object.keys(LU_ICON_PATHS) as LuBuiltinIconName[]

/**
 * Create a strongly-typed standalone icon definition for tree-shakeable on-demand usage:
 * `const RocketIcon = defineIcon(['M4.5 16.5...'])` -> `<LuIcon :icon="RocketIcon" />`
 */
export function defineIcon(
  paths: string | readonly string[],
  viewBox = '0 0 24 24',
  filled = false,
): LuIconDefinition {
  return {
    viewBox,
    paths: typeof paths === 'string' ? [paths] : [...paths],
    ...(filled ? { filled: true } : {}),
  }
}

/**
 * Register custom named icons so `<LuIcon name="my-icon" />` resolves them alongside built-ins.
 */
export function registerIcons(
  icons: Record<string, string | readonly string[] | LuIconDefinition>,
): void {
  for (const [key, entry] of Object.entries(icons)) {
    if (typeof entry === 'string') {
      customIconStore[key] = { viewBox: '0 0 24 24', paths: [entry] }
    } else if (Array.isArray(entry)) {
      customIconStore[key] = { viewBox: '0 0 24 24', paths: [...entry] }
    } else {
      const def = entry as LuIconDefinition
      customIconStore[key] = {
        viewBox: def.viewBox ?? '0 0 24 24',
        paths: [...def.paths],
        ...(def.filled ? { filled: true } : {}),
      }
    }
  }
}

export function clearCustomIcons(): void {
  for (const key of Object.keys(customIconStore)) {
    delete customIconStore[key]
  }
}

export function getLuIconElements(name: LuIconName | (string & {})): readonly string[] {
  if (name in customIconStore) {
    return customIconStore[name].paths
  }
  if (name in LU_ICON_PATHS) {
    return LU_ICON_PATHS[name as LuBuiltinIconName]
  }
  return LU_ICON_PATHS.info
}

export function resolveIconMeta(options: {
  name?: LuIconName | (string & {})
  paths?: string | readonly string[]
  icon?: LuIconDefinition
  viewBox?: string
}): { viewBox: string; paths: readonly string[]; filled: boolean } {
  if (options.icon) {
    return {
      viewBox: options.viewBox ?? options.icon.viewBox ?? '0 0 24 24',
      paths: options.icon.paths,
      filled: Boolean(options.icon.filled),
    }
  }
  if (options.paths) {
    return {
      viewBox: options.viewBox ?? '0 0 24 24',
      paths: typeof options.paths === 'string' ? [options.paths] : options.paths,
      filled: false,
    }
  }
  const key = options.name ?? 'info'
  if (key in customIconStore) {
    return {
      viewBox: options.viewBox ?? customIconStore[key].viewBox ?? '0 0 24 24',
      paths: customIconStore[key].paths,
      filled: Boolean(customIconStore[key].filled),
    }
  }
  return {
    viewBox: options.viewBox ?? '0 0 24 24',
    paths: getLuIconElements(key),
    filled: LU_FILLED_ICONS.has(key),
  }
}
