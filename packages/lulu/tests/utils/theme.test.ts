import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { useLightTip } from '../../src/composables/useLightTip.js'
import { hideLightTip, showLightTip } from '../../src/utils/light-tip.js'
import {
  buildThemeCssSnippet,
  buildThemeInitScript,
  cycleThemeMode,
  getThemePreset,
  LU_THEME_PRESETS,
  resolveEffectiveTheme,
} from '../../src/utils/theme.js'

function createMockDomEnv(prefersDark: boolean, initialStorage: Record<string, string> = {}) {
  const storage = new Map<string, string>(Object.entries(initialStorage))
  const styleProps = new Map<string, string>()
  const classes = new Set<string>()
  const dataset: Record<string, string> = {}
  const mqlListeners: Array<(e: { matches: boolean }) => void> = []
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
  const win = {
    localStorage,
    matchMedia: () => ({
      get matches() {
        return currentDark
      },
      addEventListener: (_t: string, fn: (e: { matches: boolean }) => void) =>
        mqlListeners.push(fn),
    }),
    addEventListener: () => {},
    dispatchEvent: () => true,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  return {
    win,
    doc: { documentElement },
    localStorage,
    storage,
    styleProps,
    classes,
    dataset,
    setSystemDark(next: boolean) {
      currentDark = next
      for (const fn of mqlListeners) fn({ matches: next })
    },
  }
}

describe('theme utils & useTheme', () => {
  it('resolves auto mode, cycles auto/light/dark, and builds CSS override snippet', () => {
    expect(resolveEffectiveTheme('auto', true)).toBe('dark')
    expect(resolveEffectiveTheme('auto', false)).toBe('light')
    expect(resolveEffectiveTheme('light', true)).toBe('light')
    expect(resolveEffectiveTheme('dark', false)).toBe('dark')
    expect(cycleThemeMode('auto')).toBe('light')
    expect(cycleThemeMode('light')).toBe('dark')
    expect(cycleThemeMode('dark')).toBe('auto')

    const defaultPreset = getThemePreset('lulu-blue')
    expect(defaultPreset.darkBlue).toBe('#3b82f6')
    expect(defaultPreset.darkDarkBlue).toBe('#60a5fa')
    expect(LU_THEME_PRESETS.length).toBe(5)

    const preset = getThemePreset('emerald')
    expect(preset.id).toBe('emerald')
    const css = buildThemeCssSnippet({
      mode: 'auto',
      presetId: 'emerald',
      radius: 8,
      componentHeight: 36,
      fontSize: 14,
    })
    expect(css).toMatch(/--ui-blue: #109966;/)
    expect(css).toMatch(/--ui-radius: 8px;/)
    expect(css).toMatch(/html\.dark \{/)
  })

  it('derives polarity-aware preset colors in buildThemeInitScript and ignores stale color hexes', () => {
    const run = new Function('window', 'document', 'localStorage', buildThemeInitScript())
    const darkEnv = createMockDomEnv(true, {
      'lulu-theme-mode': 'auto',
      'lulu-theme-preset': 'emerald',
      'lulu-theme-vars': JSON.stringify({
        '--ui-blue': '#109966',
        '--ui-dark-blue': '#0a754d',
        '--ui-radius': '8px',
      }),
    })
    run(darkEnv.win, darkEnv.doc, darkEnv.localStorage)
    expect(darkEnv.classes.has('dark')).toBe(true)
    expect(darkEnv.dataset.luTheme).toBe('dark')
    expect(darkEnv.styleProps.get('--ui-blue')).toBe('#34d399')
    expect(darkEnv.styleProps.get('--ui-dark-blue')).toBe('#10b981')
    expect(darkEnv.styleProps.get('--ui-radius')).toBe('8px')

    const lightEnv = createMockDomEnv(false, {
      'lulu-theme-mode': 'auto',
      'lulu-theme-preset': 'emerald',
      'lulu-theme-vars': JSON.stringify({ '--ui-radius': '10px' }),
    })
    run(lightEnv.win, lightEnv.doc, lightEnv.localStorage)
    expect(lightEnv.classes.has('dark')).toBe(false)
    expect(lightEnv.dataset.luTheme).toBe('light')
    expect(lightEnv.styleProps.get('--ui-blue')).toBe('#109966')
    expect(lightEnv.styleProps.get('--ui-dark-blue')).toBe('#0a754d')
    expect(lightEnv.styleProps.get('--ui-radius')).toBe('10px')
  })

  it('hydrates DOM immediately on init and switches auto preset polarity cleanly', async () => {
    vi.resetModules()
    const g = globalThis as Record<string, unknown>
    const [prevWin, prevDoc] = [g.window, g.document]
    const env = createMockDomEnv(true, {
      'lulu-theme-mode': 'auto',
      'lulu-theme-preset': 'indigo',
      'lulu-theme-vars': JSON.stringify({ '--ui-blue': '#4f46e5', '--ui-radius': '10px' }),
    })
    g.window = env.win
    g.document = env.doc
    try {
      const { useTheme } = await import('../../src/composables/useTheme.js')
      const store = useTheme()
      expect(env.classes.has('dark')).toBe(true)
      expect(env.dataset.luTheme).toBe('dark')
      expect(env.styleProps.get('--ui-blue')).toBe('#818cf8')
      expect(env.styleProps.get('--ui-dark-blue')).toBe('#6366f1')
      expect(env.styleProps.get('--ui-radius')).toBe('10px')

      env.setSystemDark(false)
      expect(env.classes.has('dark')).toBe(false)
      expect(env.dataset.luTheme).toBe('light')
      expect(env.styleProps.get('--ui-blue')).toBe('#4f46e5')
      expect(env.styleProps.get('--ui-dark-blue')).toBe('#3730a3')

      store.setRadius(12)
      await Promise.resolve()
      const savedVars = JSON.parse(env.storage.get('lulu-theme-vars') ?? '{}') as Record<
        string,
        string
      >
      expect(savedVars['--ui-radius']).toBe('12px')
      expect(savedVars['--ui-blue']).toBeUndefined()
      expect(savedVars['--ui-dark-blue']).toBeUndefined()
    } finally {
      g.window = prevWin
      g.document = prevDoc
    }
  })

  it('flips visual polarity immediately via toggleDark across auto, light, and dark', async () => {
    vi.resetModules()
    const g = globalThis as Record<string, unknown>
    const [prevWin, prevDoc, prevCE] = [g.window, g.document, g.CustomEvent]
    const env = createMockDomEnv(false)
    g.window = env.win
    g.document = env.doc
    g.CustomEvent = class CustomEvent {
      detail: unknown
      constructor(_name: string, init?: { detail?: unknown }) {
        this.detail = init?.detail
      }
    }
    try {
      const { useTheme } = await import('../../src/composables/useTheme.js')
      const theme = useTheme()

      theme.resetTheme()
      expect(theme.mode.value).toBe('auto')
      expect(theme.isDark.value).toBe(false)
      theme.toggleDark()
      expect(theme.mode.value).toBe('dark')
      expect(theme.isDark.value).toBe(true)

      theme.toggleDark()
      expect(theme.mode.value).toBe('light')
      expect(theme.isDark.value).toBe(false)
      theme.toggleDark()
      expect(theme.mode.value).toBe('dark')
      expect(theme.isDark.value).toBe(true)

      theme.resetTheme()
      env.setSystemDark(true)
      expect(theme.mode.value).toBe('auto')
      expect(theme.isDark.value).toBe(true)
      theme.toggleDark()
      expect(theme.mode.value).toBe('light')
      expect(theme.isDark.value).toBe(false)

      theme.resetTheme()
      expect(theme.mode.value).toBe('auto')
      theme.toggleMode()
      expect(theme.mode.value).toBe('light')
      theme.toggleMode()
      expect(theme.mode.value).toBe('dark')
      theme.toggleMode()
      expect(theme.mode.value).toBe('auto')
    } finally {
      g.window = prevWin
      g.document = prevDoc
      g.CustomEvent = prevCE
    }
  })

  it('uses 6px default radius, ignores removed legacy storage key, and exposes modernized tokens.css', async () => {
    vi.resetModules()
    const g = globalThis as Record<string, unknown>
    const [prevWin, prevDoc] = [g.window, g.document]
    const env = createMockDomEnv(false, {
      'lulu-vst-custom-vars': JSON.stringify({ '--ui-radius': '12px' }),
    })
    g.window = env.win
    g.document = env.doc
    try {
      const { useTheme } = await import('../../src/composables/useTheme.js')
      const store = useTheme()
      expect(store.radius.value).toBe(6)
      expect(env.styleProps.get('--ui-radius')).toBeUndefined()
    } finally {
      g.window = prevWin
      g.document = prevDoc
    }

    const initScript = buildThemeInitScript()
    expect(initScript).not.toContain('lulu-vst-custom-vars')
    const initEnv = createMockDomEnv(false, {
      'lulu-vst-custom-vars': JSON.stringify({ '--ui-radius': '12px' }),
    })
    new Function('window', 'document', 'localStorage', initScript)(
      initEnv.win,
      initEnv.doc,
      initEnv.localStorage,
    )
    expect(initEnv.styleProps.get('--ui-radius')).toBeUndefined()

    const tokensCss = readFileSync(
      fileURLToPath(new URL('../../src/tokens.css', import.meta.url)),
      'utf8',
    )
    expect(tokensCss).toContain('--ui-blue: #2a80eb;')
    expect(tokensCss).toContain('--ui-border: #dcdfe6;')
    expect(tokensCss).toContain('--ui-radius: 6px;')
    expect(tokensCss).toContain("'Inter'")
    expect(tokensCss).toContain("'JetBrains Mono'")
  })
})

describe('light-tip utils & useLightTip', () => {
  it('uses popover="manual" with ARIA roles and graceful fallback', () => {
    const g = globalThis as Record<string, unknown>
    const prevDoc = g.document
    let showCalls = 0
    let hideCalls = 0
    const attrs = new Map<string, string>()
    const listeners = new Map<string, () => void>()
    let createdPortal: Record<string, unknown> | null = null

    const mockPortal: Record<string, unknown> = {
      id: '',
      style: {} as Record<string, string>,
      textContent: '',
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      addEventListener: (ev: string, fn: () => void) => listeners.set(ev, fn),
      showPopover: () => {
        showCalls += 1
      },
      hidePopover: () => {
        hideCalls += 1
      },
    }
    g.document = {
      getElementById: (id: string) =>
        createdPortal && createdPortal.id === id ? createdPortal : null,
      createElement: () => (createdPortal = mockPortal),
      body: { appendChild: () => {} },
    }

    try {
      let dismissed = 0
      showLightTip('操作失败', 'danger', 0, () => {
        dismissed += 1
      })
      expect(attrs.get('popover')).toBe('manual')
      expect(attrs.get('role')).toBe('alert')
      expect(attrs.get('aria-live')).toBe('assertive')
      expect((mockPortal.style as Record<string, string>).margin).toBe('0')
      expect((mockPortal.style as Record<string, string>).display).toBe('inline-flex')
      expect(showCalls).toBe(1)

      listeners.get('click')?.()
      expect(dismissed).toBe(1)
      expect((mockPortal.style as Record<string, string>).display).toBe('none')
      expect(hideCalls).toBeGreaterThanOrEqual(1)

      delete mockPortal.showPopover
      delete mockPortal.hidePopover
      const tip = useLightTip()
      tip.success('保存成功', 0)
      expect(tip.visible.value).toBe(true)
      expect(tip.lastMessage.value).toBe('保存成功')
      expect(attrs.get('role')).toBe('status')
      expect(attrs.get('aria-live')).toBe('polite')
      expect((mockPortal.style as Record<string, string>).zIndex).toBe(
        'calc(var(--ui-z-index, 100) + 1100)',
      )
      hideLightTip()
      expect(tip.visible.value).toBe(false)
    } finally {
      g.document = prevDoc
    }
  })
})
