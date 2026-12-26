export type LuColorMode = 'auto' | 'light' | 'dark'
export type LuResolvedColorMode = 'light' | 'dark'

export interface LuColorModeSyncDetail {
  mode?: LuColorMode
}

export interface ApplyColorModeOptions {
  /** Persist the mode to `localStorage['lulu-theme-mode']` (default `false`). */
  persist?: boolean
  /** Dispatch `lulu-theme-updated` on `window` for cross-component sync (default `false`). */
  broadcast?: boolean
}

export interface BindColorModeToggleOptions {
  /**
   * Click behavior:
   * - `'toggleDark'` (default): flip current visual polarity immediately (`dark <-> light`).
   * - `'cycle'`: cycle 3 states (`auto -> light -> dark -> auto`).
   */
  behavior?: 'toggleDark' | 'cycle'
  /** Custom `aria-label` / `title` formatter. */
  formatLabel?: (mode: LuColorMode, resolved: LuResolvedColorMode) => string
  /** Optional callback fired whenever mode or resolved polarity changes. */
  onChange?: (mode: LuColorMode, resolved: LuResolvedColorMode) => void
}

export const COLOR_MODE_STORAGE_KEY = 'lulu-theme-mode'
export const COLOR_MODE_SYNC_EVENT = 'lulu-theme-updated'

export function isValidColorMode(value: unknown): value is LuColorMode {
  return value === 'auto' || value === 'light' || value === 'dark'
}

export function getSystemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  )
}

export function getColorMode(): LuColorMode {
  if (typeof window === 'undefined') return 'auto'
  try {
    const saved = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY)
    return isValidColorMode(saved) ? saved : 'auto'
  } catch {
    return 'auto'
  }
}

export function resolveColorMode(
  mode: LuColorMode = getColorMode(),
  systemPrefersDark: boolean = getSystemPrefersDark(),
): LuResolvedColorMode {
  if (mode === 'auto') {
    return systemPrefersDark ? 'dark' : 'light'
  }
  return mode
}

export function formatColorModeLabel(mode: LuColorMode): string {
  if (mode === 'auto') return '跟随系统'
  return mode === 'dark' ? '深色模式' : '浅色模式'
}

export function nextColorMode(current: LuColorMode): LuColorMode {
  if (current === 'auto') return 'light'
  if (current === 'light') return 'dark'
  return 'auto'
}

export function applyColorMode(
  mode: LuColorMode = getColorMode(),
  options: ApplyColorModeOptions = {},
): LuResolvedColorMode {
  const effective = resolveColorMode(mode)
  const dark = effective === 'dark'

  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement
    root.classList.toggle('dark', dark)
    root.dataset.theme = effective
    root.dataset.luTheme = effective
    root.dataset.themeMode = mode
  }

  if (typeof window !== 'undefined') {
    if (options.persist) {
      try {
        window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode)
      } catch {
        // ignore private storage restrictions
      }
    }

    if (options.broadcast) {
      const event =
        typeof CustomEvent === 'function'
          ? new CustomEvent<LuColorModeSyncDetail>(COLOR_MODE_SYNC_EVENT, {
              detail: { mode },
            })
          : ({ type: COLOR_MODE_SYNC_EVENT, detail: { mode } } as unknown as Event)
      window.dispatchEvent(event)
    }
  }

  return effective
}

export function setColorMode(mode: LuColorMode): LuResolvedColorMode {
  return applyColorMode(mode, { persist: true, broadcast: true })
}

export function cycleColorMode(): LuColorMode {
  const next = nextColorMode(getColorMode())
  setColorMode(next)
  return next
}

export function toggleDarkMode(): LuResolvedColorMode {
  const next: LuResolvedColorMode = resolveColorMode() === 'dark' ? 'light' : 'dark'
  setColorMode(next)
  return next
}

function defaultButtonLabel(
  mode: LuColorMode,
  resolved: LuResolvedColorMode,
  behavior: 'toggleDark' | 'cycle',
): string {
  if (behavior === 'cycle') {
    return `主题模式：${formatColorModeLabel(mode)}（当前${resolved === 'dark' ? '深色' : '浅色'}）`
  }
  return resolved === 'dark' ? '切换至浅色模式' : '切换至深色模式'
}

/**
 * Zero-reactivity DOM toggle binding for a color-mode button.
 * Syncs `aria-label`, `title`, and `data-color-mode` / `data-resolved-mode`
 * across clicks, OS `prefers-color-scheme`, `storage`, and `lulu-theme-updated`.
 * Returns a cleanup function that detaches all listeners.
 */
export function bindColorModeToggle(
  button: HTMLElement | null | undefined,
  options: BindColorModeToggleOptions = {},
): () => void {
  if (!button || typeof window === 'undefined') {
    return () => {}
  }

  const behavior = options.behavior ?? 'toggleDark'
  const formatLabel =
    options.formatLabel ??
    ((mode: LuColorMode, resolved: LuResolvedColorMode) =>
      defaultButtonLabel(mode, resolved, behavior))

  let lastMode: LuColorMode | undefined
  let lastResolved: LuResolvedColorMode | undefined

  function syncButton(mode: LuColorMode, notify: boolean) {
    const resolved = applyColorMode(mode)
    const changed = mode !== lastMode || resolved !== lastResolved
    lastMode = mode
    lastResolved = resolved
    const label = formatLabel(mode, resolved)
    button!.setAttribute('aria-label', label)
    button!.setAttribute('title', label)
    button!.dataset.colorMode = mode
    button!.dataset.resolvedMode = resolved
    if (notify && changed) {
      options.onChange?.(mode, resolved)
    }
  }

  syncButton(getColorMode(), false)

  const onClick = () => {
    if (behavior === 'cycle') {
      const next = cycleColorMode()
      syncButton(next, true)
    } else {
      const next = toggleDarkMode()
      syncButton(next, true)
    }
  }

  const onSyncEvent = (event: Event) => {
    const detail = (event as CustomEvent<LuColorModeSyncDetail>).detail
    const next = detail && isValidColorMode(detail.mode) ? detail.mode : getColorMode()
    syncButton(next, true)
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== COLOR_MODE_STORAGE_KEY) {
      return
    }
    syncButton(getColorMode(), true)
  }

  const mql = window.matchMedia?.('(prefers-color-scheme: dark)')
  const onMediaChange = () => {
    const current = getColorMode()
    if (current === 'auto') {
      syncButton(current, true)
    }
  }

  button.addEventListener('click', onClick)
  window.addEventListener(COLOR_MODE_SYNC_EVENT, onSyncEvent)
  window.addEventListener('storage', onStorage)
  if (mql && typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onMediaChange)
  }

  return () => {
    button.removeEventListener('click', onClick)
    window.removeEventListener(COLOR_MODE_SYNC_EVENT, onSyncEvent)
    window.removeEventListener('storage', onStorage)
    if (mql && typeof mql.removeEventListener === 'function') {
      mql.removeEventListener('change', onMediaChange)
    }
  }
}

/**
 * Tiny self-contained anti-FOUC `<head>` script for color mode only (auto/light/dark).
 * Shares `lulu-theme-mode` and `html.dark` / `data-theme*` attributes with `buildThemeInitScript()`.
 */
export function buildColorModeInitScript(): string {
  return [
    ';(function () {',
    '  try {',
    '    var r = document.documentElement',
    `    var s = localStorage.getItem('${COLOR_MODE_STORAGE_KEY}')`,
    "    var m = s === 'light' || s === 'dark' || s === 'auto' ? s : 'auto'",
    "    var d = m === 'dark' || (m === 'auto' && !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches))",
    "    var e = d ? 'dark' : 'light'",
    '    r.dataset.themeMode = m',
    "    r.classList.toggle('dark', d)",
    '    r.dataset.theme = e',
    '    r.dataset.luTheme = e',
    '  } catch (err) {}',
    '})()',
  ].join('\n')
}
