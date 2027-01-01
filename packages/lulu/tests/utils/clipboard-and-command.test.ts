import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { copyText } from '../../dist/utils/clipboard.js'
import {
  clearCommandIndexCache,
  fetchCommandIndex,
  isSafeCommandHref,
  normalizeCommandItems,
  resolveCommandHref,
} from '../../dist/utils/command.js'

function restoreDescriptor(
  target: object,
  key: string,
  desc: PropertyDescriptor | undefined,
): void {
  if (desc) {
    Object.defineProperty(target, key, desc)
  } else {
    delete (target as Record<string, unknown>)[key]
  }
}

describe('clipboard utils', () => {
  it('returns false for empty string without touching browser APIs', async () => {
    expect(await copyText('')).toBe(false)
  })

  it('uses navigator.clipboard.writeText when available', async () => {
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    let written = ''
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (text: string) => {
            written = text
          },
        },
      },
    })

    try {
      const ok = await copyText('hello lulu')
      expect(ok).toBe(true)
      expect(written).toBe('hello lulu')
    } finally {
      restoreDescriptor(globalThis, 'navigator', prevNav)
    }
  })

  it('falls back to hidden textarea + execCommand when Clipboard API fails', async () => {
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')
    const prevHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')

    class MockHTMLElement {}
    let copiedValue = ''
    let removed = false
    let focusedRestored = false

    const activeEl = new MockHTMLElement() as MockHTMLElement & { focus: () => void }
    activeEl.focus = () => {
      focusedRestored = true
    }

    const fakeArea = {
      value: '',
      style: {} as Record<string, string>,
      setAttribute() {},
      focus() {},
      select() {
        copiedValue = this.value
      },
      setSelectionRange() {},
    }

    Object.defineProperty(globalThis, 'HTMLElement', {
      configurable: true,
      value: MockHTMLElement,
    })
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error('denied')
          },
        },
      },
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        activeElement: activeEl,
        body: {
          appendChild() {},
          removeChild() {
            removed = true
          },
        },
        createElement(tag: string) {
          expect(tag).toBe('textarea')
          return fakeArea
        },
        execCommand(cmd: string) {
          return cmd === 'copy'
        },
      },
    })

    try {
      const ok = await copyText('fallback text')
      expect(ok).toBe(true)
      expect(copiedValue).toBe('fallback text')
      expect(removed).toBe(true)
      expect(focusedRestored).toBe(true)
    } finally {
      restoreDescriptor(globalThis, 'navigator', prevNav)
      restoreDescriptor(globalThis, 'document', prevDoc)
      restoreDescriptor(globalThis, 'HTMLElement', prevHTMLElement)
    }
  })

  it('returns false cleanly when both Clipboard API and execCommand fail', async () => {
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error('nope')
          },
        },
      },
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        activeElement: null,
        body: {
          appendChild() {},
          removeChild() {},
        },
        createElement() {
          return {
            value: '',
            style: {},
            setAttribute() {},
            focus() {},
            select() {},
            setSelectionRange() {},
          }
        },
        execCommand() {
          throw new Error('execCommand blocked')
        },
      },
    })

    try {
      expect(await copyText('will fail')).toBe(false)
    } finally {
      restoreDescriptor(globalThis, 'navigator', prevNav)
      restoreDescriptor(globalThis, 'document', prevDoc)
    }
  })
})

describe('command & dist exports', () => {
  it('validates safe hrefs, resolves relative prefixes, normalizes payloads, and caches fetched index', async () => {
    expect(isSafeCommandHref('/guide/theming.html')).toBe(true)
    expect(isSafeCommandHref('./lu-button.html')).toBe(true)
    expect(isSafeCommandHref('docs/quick-start.html')).toBe(true)
    expect(isSafeCommandHref('https://example.com/post')).toBe(true)
    expect(isSafeCommandHref('javascript:alert(1)')).toBe(false)
    expect(isSafeCommandHref('data:text/html,<h1>x</h1>')).toBe(false)
    expect(isSafeCommandHref('java\tscript:alert(1)')).toBe(false)
    expect(isSafeCommandHref('java script:alert(1)')).toBe(false)
    expect(isSafeCommandHref('//evil.example/x')).toBe(false)
    expect(isSafeCommandHref('/\\evil.example/x')).toBe(false)
    expect(isSafeCommandHref('docs\\quick-start.html')).toBe(false)

    expect(resolveCommandHref('docs/quick-start.html', '')).toBe('docs/quick-start.html')
    expect(resolveCommandHref('./docs/quick-start.html', '')).toBe('./docs/quick-start.html')
    expect(resolveCommandHref('./components/lu-button.html', './')).toBe(
      './components/lu-button.html',
    )
    expect(resolveCommandHref('./components/lu-button.html', '../')).toBe(
      '../components/lu-button.html',
    )
    expect(resolveCommandHref('./guide/index.html', '../')).toBe('../guide/index.html')
    expect(resolveCommandHref('components/lu-button.html', '../')).toBe(
      '../components/lu-button.html',
    )
    expect(resolveCommandHref('./components/lu-button.html', '/lulu-static/')).toBe(
      '/lulu-static/components/lu-button.html',
    )
    expect(resolveCommandHref('https://example.com/docs', '../')).toBe('https://example.com/docs')
    expect(resolveCommandHref('#props', '../')).toBe('#props')
    expect(resolveCommandHref('/guide/theming.html', '../')).toBe('/guide/theming.html')
    expect(resolveCommandHref('javascript:alert(1)', '../')).toBe('')
    expect(resolveCommandHref('//evil.example/x', '../')).toBe('')

    const fromArray = normalizeCommandItems([
      { id: 'p1', title: 'Hello', group: '文章', href: '/p1' },
      { title: 'Fallback Group' },
      { title: '   ' },
    ])
    expect(fromArray.length).toBe(2)
    expect(fromArray[1].group).toBe('结果')

    const fromWrapped = normalizeCommandItems({
      items: [{ id: 'p2', title: 'Wrapped', group: '指南', subtitle: 'Desc' }],
    })
    expect(fromWrapped.length).toBe(1)
    expect(fromWrapped[0].id).toBe('p2')

    clearCommandIndexCache()
    const prevFetch = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async () => {
      calls += 1
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [{ id: 'a', title: 'Async Item', group: '博客' }] }),
      } as Response
    }) as typeof fetch

    try {
      const first = await fetchCommandIndex('/search-index.json')
      const second = await fetchCommandIndex('/search-index.json')
      expect(calls).toBe(1)
      expect(first.length).toBe(1)
      expect(second[0].title).toBe('Async Item')
    } finally {
      clearCommandIndexCache()
      globalThis.fetch = prevFetch
    }
  })

  it('emits valid dist exports and keeps .vue files aligned with dist/ module paths', async () => {
    const typesDtsPath = fileURLToPath(new URL('../../dist/types.d.ts', import.meta.url))
    const content = readFileSync(typesDtsPath, 'utf8')
    expect(content).not.toMatch(/\.vue['"]/)
    expect(content).toContain('export interface LuCommandItem')
    expect(content).toContain('export interface LuSegmentedOption')

    const themeDistUrl = new URL('../../dist/utils/theme.js', import.meta.url)
    const themeMod = (await import(themeDistUrl.href)) as { buildThemeInitScript: () => string }
    expect(typeof themeMod.buildThemeInitScript).toBe('function')
    expect(themeMod.buildThemeInitScript()).toContain('lulu-theme-mode')

    const compRoot = fileURLToPath(new URL('../../src/components', import.meta.url))
    for (const entry of readdirSync(compRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = join(compRoot, entry.name)
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.vue')) continue
        const src = readFileSync(join(dir, file), 'utf8')
        expect(
          src,
          `${entry.name}/${file} must import utils/composables/types via ../../../dist/* to match package exports`,
        ).not.toMatch(/from\s+['"]\.\.\/\.\.\/(utils\/|composables\/|types\.js)/)
      }
    }
  })
})
