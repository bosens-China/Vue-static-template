import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import {
  COLOR_MODE_STORAGE_KEY,
  COLOR_MODE_SYNC_EVENT,
  applyColorMode,
  bindColorModeToggle,
  buildColorModeInitScript,
  cycleColorMode,
  getColorMode,
  resolveColorMode,
  setColorMode,
  toggleDarkMode,
} from '../src/utils/color-mode.js'
import { buildThemeInitScript } from '../src/utils/theme.js'

function createMockBrowser(prefersDark: boolean, initialStorage: Record<string, string> = {}) {
  const storage = new Map<string, string>(Object.entries(initialStorage))
  const classes = new Set<string>()
  const dataset: Record<string, string> = {}
  const styleProps = new Map<string, string>()
  const winListeners = new Map<string, Set<(e: Event) => void>>()
  const mqlListeners = new Set<(e: { matches: boolean }) => void>()
  let currentDark = prefersDark

  const localStorage = {
    getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
    setItem: (k: string, v: string) => storage.set(k, String(v)),
    removeItem: (k: string) => storage.delete(k),
  }

  const documentElement = {
    dataset,
    classList: {
      toggle: (cls: string, force?: boolean) => (
        force ? classes.add(cls) : classes.delete(cls),
        classes.has(cls)
      ),
      contains: (cls: string) => classes.has(cls),
    },
    style: {
      setProperty: (k: string, v: string) => styleProps.set(k, v),
      removeProperty: (k: string) => styleProps.delete(k),
      getPropertyValue: (k: string) => styleProps.get(k) ?? '',
    },
  }

  const mql = {
    get matches() {
      return currentDark
    },
    addEventListener: (type: string, fn: (e: { matches: boolean }) => void) => {
      if (type === 'change') mqlListeners.add(fn)
    },
    removeEventListener: (type: string, fn: (e: { matches: boolean }) => void) => {
      if (type === 'change') mqlListeners.delete(fn)
    },
  }

  const win = {
    localStorage,
    matchMedia: () => mql,
    addEventListener: (type: string, fn: (e: Event) => void) => {
      const set = winListeners.get(type) ?? new Set()
      set.add(fn)
      winListeners.set(type, set)
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      winListeners.get(type)?.delete(fn)
    },
    dispatchEvent: (event: Event) => {
      const type = event.type
      for (const fn of [...(winListeners.get(type) ?? [])]) {
        fn(event)
      }
      return true
    },
  }

  return {
    win,
    doc: { documentElement },
    localStorage,
    storage,
    classes,
    dataset,
    styleProps,
    winListeners,
    mqlListeners,
    setSystemDark(next: boolean) {
      currentDark = next
      for (const fn of [...mqlListeners]) fn({ matches: next })
    },
    emitStorage(key: string | null, nextValue: string | null) {
      if (key !== null) {
        if (nextValue === null) storage.delete(key)
        else storage.set(key, nextValue)
      }
      win.dispatchEvent({ type: 'storage', key } as unknown as Event)
    },
  }
}

function withMockBrowser<T>(
  env: ReturnType<typeof createMockBrowser>,
  fn: () => Promise<T> | T,
): Promise<T> {
  const g = globalThis as Record<string, unknown>
  const prevWin = g.window
  const prevDoc = g.document
  const prevCE = g.CustomEvent
  g.window = env.win
  g.document = env.doc
  g.CustomEvent = class CustomEvent {
    type: string
    detail: unknown
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type
      this.detail = init?.detail
    }
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      g.window = prevWin
      g.document = prevDoc
      g.CustomEvent = prevCE
    })
}

function createMockButton() {
  const attrs = new Map<string, string>()
  const dataset: Record<string, string> = {}
  const listeners = new Map<string, Set<() => void>>()
  const el = {
    dataset,
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    addEventListener: (type: string, fn: () => void) => {
      const set = listeners.get(type) ?? new Set()
      set.add(fn)
      listeners.set(type, set)
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn)
    },
    click() {
      for (const fn of [...(listeners.get('click') ?? [])]) fn()
    },
  }
  return { el, attrs, dataset, listeners }
}

describe('color-mode zero-reactivity utils', () => {
  it('keeps utils/color-mode and composables/useColorMode decoupled from theme presets', () => {
    const utilDist = readFileSync(
      fileURLToPath(new URL('../dist/utils/color-mode.js', import.meta.url)),
      'utf8',
    )
    const compDist = readFileSync(
      fileURLToPath(new URL('../dist/composables/useColorMode.js', import.meta.url)),
      'utf8',
    )
    expect(utilDist).not.toMatch(/^\s*import\b/m)
    expect(compDist).not.toMatch(/from\s+['"][^'"]*utils\/theme/)
    expect(compDist).not.toMatch(/buildThemeCssSnippet|buildThemeInitScript/)
  })

  it('reads, resolves, applies, persists, cycles, and toggles dark mode cleanly', async () => {
    const env = createMockBrowser(false)
    await withMockBrowser(env, () => {
      expect(getColorMode()).toBe('auto')
      expect(resolveColorMode()).toBe('light')
      expect(applyColorMode()).toBe('light')
      expect(env.classes.has('dark')).toBe(false)
      expect(env.dataset.themeMode).toBe('auto')
      expect(env.storage.has(COLOR_MODE_STORAGE_KEY)).toBe(false)

      expect(toggleDarkMode()).toBe('dark')
      expect(env.storage.get(COLOR_MODE_STORAGE_KEY)).toBe('dark')
      expect(env.classes.has('dark')).toBe(true)
      expect(env.dataset.theme).toBe('dark')
      expect(env.dataset.luTheme).toBe('dark')

      expect(setColorMode('auto')).toBe('light')
      expect(cycleColorMode()).toBe('light')
      expect(cycleColorMode()).toBe('dark')
      expect(cycleColorMode()).toBe('auto')
    })
  })

  it('runs buildColorModeInitScript cleanly and stays smaller than buildThemeInitScript', () => {
    const script = buildColorModeInitScript()
    expect(script.length).toBeLessThan(buildThemeInitScript().length)
    expect(script).not.toContain('lulu-theme-preset')

    const run = new Function('window', 'document', 'localStorage', script)
    const darkAuto = createMockBrowser(true)
    run(darkAuto.win, darkAuto.doc, darkAuto.localStorage)
    expect(darkAuto.classes.has('dark')).toBe(true)
    expect(darkAuto.dataset.theme).toBe('dark')
    expect(darkAuto.dataset.themeMode).toBe('auto')

    const forcedLight = createMockBrowser(true, { [COLOR_MODE_STORAGE_KEY]: 'light' })
    run(forcedLight.win, forcedLight.doc, forcedLight.localStorage)
    expect(forcedLight.classes.has('dark')).toBe(false)
    expect(forcedLight.dataset.luTheme).toBe('light')
    expect(forcedLight.dataset.themeMode).toBe('light')
  })

  it('binds DOM toggle button with aria-label/title sync, OS/storage/event listeners, and cleanup', async () => {
    const env = createMockBrowser(false)
    await withMockBrowser(env, () => {
      const btn = createMockButton()
      const changes: Array<[string, string]> = []
      const cleanup = bindColorModeToggle(btn.el as unknown as HTMLElement, {
        behavior: 'cycle',
        onChange: (mode, resolved) => changes.push([mode, resolved]),
      })

      expect(btn.dataset.colorMode).toBe('auto')
      expect(btn.dataset.resolvedMode).toBe('light')
      expect(btn.attrs.get('aria-label')).toContain('跟随系统')
      expect(btn.attrs.get('title')).toBe(btn.attrs.get('aria-label'))

      env.setSystemDark(true)
      expect(btn.dataset.resolvedMode).toBe('dark')
      expect(env.classes.has('dark')).toBe(true)

      btn.el.click()
      expect(btn.dataset.colorMode).toBe('light')
      expect(btn.dataset.resolvedMode).toBe('light')

      env.emitStorage(COLOR_MODE_STORAGE_KEY, 'dark')
      expect(btn.dataset.colorMode).toBe('dark')
      expect(btn.dataset.resolvedMode).toBe('dark')
      expect(changes).toEqual([
        ['auto', 'dark'],
        ['light', 'light'],
        ['dark', 'dark'],
      ])

      // Re-applying identical mode must not fire duplicate onChange
      setColorMode('dark')
      expect(changes).toHaveLength(3)

      cleanup()
      expect(btn.listeners.get('click')?.size ?? 0).toBe(0)
      expect(env.winListeners.get(COLOR_MODE_SYNC_EVENT)?.size ?? 0).toBe(0)
      expect(env.winListeners.get('storage')?.size ?? 0).toBe(0)
      expect(env.mqlListeners.size).toBe(0)
    })
  })
})

describe('useColorMode & useTheme interoperability', () => {
  it('stays in sync bidirectionally via shared lulu-theme-updated events', async () => {
    vi.resetModules()
    const env = createMockBrowser(false, { 'lulu-theme-preset': 'emerald' })
    await withMockBrowser(env, async () => {
      const { useColorMode } = await import('../src/composables/useColorMode.js')
      const { useTheme } = await import('../src/composables/useTheme.js')

      const color = useColorMode()
      const theme = useTheme()

      expect(color.mode.value).toBe('auto')
      expect(theme.mode.value).toBe('auto')

      color.toggleDark()
      await Promise.resolve()
      expect(color.mode.value).toBe('dark')
      expect(color.isDark.value).toBe(true)
      expect(color.modeLabel.value).toBe('深色模式')
      expect(theme.mode.value).toBe('dark')
      expect(theme.isDark.value).toBe(true)
      expect(env.styleProps.get('--ui-blue')).toBe('#34d399')

      theme.setMode('light')
      await Promise.resolve()
      expect(color.mode.value).toBe('light')
      expect(color.isDark.value).toBe(false)
      expect(env.styleProps.get('--ui-blue')).toBe('#109966')

      color.toggleMode()
      await Promise.resolve()
      expect(color.mode.value).toBe('dark')
      expect(theme.mode.value).toBe('dark')
    })
  })
})
