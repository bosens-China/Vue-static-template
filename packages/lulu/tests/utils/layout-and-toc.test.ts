import { describe, expect, it } from 'vitest'
import {
  buildSiderPersistHtml,
  buildSiderPersistScript,
  deriveSiderViewTransitionIdent,
  escapeInlineScriptString,
  sanitizeViewTransitionIdent,
} from '../../src/utils/layout.js'
import {
  decodeTocHashId,
  normalizeTocItems,
  resolveActiveTocId,
  resolveScrollContainerDelta,
} from '../../src/utils/toc.js'

describe('layout utils', () => {
  it('sanitizes view-transition idents and returns empty output when disabled', () => {
    expect(sanitizeViewTransitionIdent('')).toBe('')
    expect(sanitizeViewTransitionIdent('   ')).toBe('')
    expect(sanitizeViewTransitionIdent('none')).toBe('')
    expect(sanitizeViewTransitionIdent('AUTO')).toBe('')
    expect(sanitizeViewTransitionIdent('lulu-site-header')).toBe('lulu-site-header')
    expect(sanitizeViewTransitionIdent('Docs / Main Header!')).toBe('docs-main-header')
    expect(sanitizeViewTransitionIdent('123-nav')).toBe('lu-vt-123-nav')
    expect(sanitizeViewTransitionIdent('--bad')).toBe('bad')

    expect(deriveSiderViewTransitionIdent('')).toBe('')
    expect(deriveSiderViewTransitionIdent('lulu-components')).toBe('lu-sider-lulu-components')
    expect(deriveSiderViewTransitionIdent('lu-sider-guide')).toBe('lu-sider-guide')

    expect(buildSiderPersistScript('')).toBe('')
    expect(buildSiderPersistHtml('')).toBe('')
    expect(buildSiderPersistHtml('  ')).toBe('')
  })

  it('escapes </script> payloads and keeps zero raw < inside script body', () => {
    const payload = '</script><img src=x onerror=alert(1)>'
    const escaped = escapeInlineScriptString(payload)
    expect(escaped).not.toContain('<')
    expect(escaped).toContain('\\u003c/script\\u003e')

    const scriptBody = buildSiderPersistScript(payload)
    expect(scriptBody).not.toContain('<')

    const html = buildSiderPersistHtml(payload)
    expect((html.match(/<\/script>/gi) || []).length).toBe(1)
  })

  it('restores sessionStorage scrollTop, centers offscreen active item, and saves scroll', () => {
    const store = new Map<string, string>()
    const sessionStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    }

    function createDomFixture(activeBaseTop: number) {
      const scrollListeners: Array<() => void> = []
      const clickListeners: Array<() => void> = []
      let scrollTop = 0
      let scrollIntoViewCalled = false

      const activeLink = {
        scrollIntoView: () => {
          scrollIntoViewCalled = true
        },
        getBoundingClientRect: () => {
          const top = activeBaseTop - scrollTop
          return { top, bottom: top + 32, height: 32 }
        },
      }
      const scroller = {
        clientHeight: 780,
        get scrollTop() {
          return scrollTop
        },
        set scrollTop(v: number) {
          scrollTop = v
        },
        getBoundingClientRect: () => ({ top: 120, bottom: 900, height: 780 }),
        querySelector: () => activeLink,
        addEventListener: (ev: string, fn: () => void) => {
          if (ev === 'scroll') scrollListeners.push(fn)
        },
      }
      const aside = {
        querySelector: (sel: string) => (sel === '.lu-layout-sider-scroll' ? scroller : null),
        addEventListener: (ev: string, fn: () => void) => {
          if (ev === 'click') clickListeners.push(fn)
        },
      }
      const doc = {
        currentScript: { parentElement: { previousElementSibling: aside } },
      }
      return {
        doc,
        scroller,
        getScrollIntoViewCalled: () => scrollIntoViewCalled,
        fireScroll: () => scrollListeners.forEach((fn) => fn()),
        fireClick: () => clickListeners.forEach((fn) => fn()),
      }
    }

    const run = new Function(
      'document',
      'sessionStorage',
      buildSiderPersistScript('lulu-components'),
    )

    const fresh = createDomFixture(1240)
    run(fresh.doc, sessionStorage)
    expect(fresh.scroller.scrollTop).toBe(746)
    expect(fresh.getScrollIntoViewCalled()).toBe(false)

    fresh.scroller.scrollTop = 620
    fresh.fireClick()
    expect(store.get('lu-sider:lulu-components')).toBe('620')

    const next = createDomFixture(1040)
    run(next.doc, sessionStorage)
    expect(next.scroller.scrollTop).toBe(620)
  })

  it('guards closed-details active items (ar.height > 0), captures clicks, and saves on pagehide', () => {
    const store = new Map<string, string>([['lu-sider:docs-tree', '480']])
    const sessionStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    }

    const clickCalls: Array<{ fn: () => void; opts: unknown }> = []
    const pagehideListeners: Array<() => void> = []
    let scrollTop = 0

    const closedDetailsActiveLink = {
      getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0 }),
    }
    const scroller = {
      clientHeight: 720,
      get scrollTop() {
        return scrollTop
      },
      set scrollTop(v: number) {
        scrollTop = v
      },
      getBoundingClientRect: () => ({ top: 64, bottom: 784, height: 720 }),
      querySelector: () => closedDetailsActiveLink,
      addEventListener: () => {},
    }
    const aside = {
      querySelector: (sel: string) => (sel === '.lu-layout-sider-scroll' ? scroller : null),
      addEventListener: (ev: string, fn: () => void, opts?: unknown) => {
        if (ev === 'click') clickCalls.push({ fn, opts })
      },
    }
    const doc = {
      currentScript: { parentElement: { previousElementSibling: aside } },
    }
    const win = {
      addEventListener: (ev: string, fn: () => void) => {
        if (ev === 'pagehide') pagehideListeners.push(fn)
      },
    }

    const script = buildSiderPersistScript('docs-tree')
    expect(buildSiderPersistHtml('docs-tree')).toContain('pagehide')

    const runWithWindow = new Function('document', 'sessionStorage', 'window', script)
    runWithWindow(doc, sessionStorage, win)

    // Saved scrollTop is preserved instead of resetting to 0 when active link is inside closed <details>
    expect(scroller.scrollTop).toBe(480)
    expect(clickCalls.length).toBe(1)
    expect(clickCalls[0].opts).toEqual({ capture: true })
    expect(pagehideListeners.length).toBe(1)

    scroller.scrollTop = 535
    pagehideListeners[0]()
    expect(store.get('lu-sider:docs-tree')).toBe('535')
  })
})

describe('toc utils', () => {
  it('decodes UTF-8 hashes and preserves malformed encoding', () => {
    expect(decodeTocHashId('#%E6%9C%AC%E9%A1%B5%E7%9B%AE%E5%BD%95')).toBe('本页目录')
    expect(decodeTocHashId('#api-props')).toBe('api-props')
    expect(decodeTocHashId('#100%')).toBe('100%')
    expect(decodeTocHashId('#%E0%A4%A')).toBe('%E0%A4%A')
    expect(decodeTocHashId('')).toBe('')
  })

  it('resolves active heading id for top, mid-page, bottom, and empty lists', () => {
    const headings = [
      { id: 'overview', top: 180 },
      { id: 'usage', top: 420 },
      { id: 'props', top: 960 },
      { id: 'tokens', top: 1480 },
    ]
    expect(
      resolveActiveTocId(headings, {
        scrollY: 0,
        viewportHeight: 900,
        docHeight: 2400,
        threshold: 100,
      }),
    ).toBe('overview')

    const midHeadings = [
      { id: 'overview', top: -520 },
      { id: 'usage', top: -240 },
      { id: 'props', top: 92 },
      { id: 'tokens', top: 520 },
    ]
    expect(
      resolveActiveTocId(midHeadings, {
        scrollY: 700,
        viewportHeight: 900,
        docHeight: 2400,
        threshold: 100,
      }),
    ).toBe('props')
    expect(
      resolveActiveTocId(midHeadings, {
        scrollY: 1500,
        viewportHeight: 900,
        docHeight: 2400,
        threshold: 100,
      }),
    ).toBe('tokens')
    expect(
      resolveActiveTocId([], { scrollY: 0, viewportHeight: 900, docHeight: 900, threshold: 100 }),
    ).toBe('')
  })

  it('computes minimal scroll adjustment and normalizes classic & PageHeading items', () => {
    expect(resolveScrollContainerDelta(100, 400, 160, 190, 20)).toBe(0)
    expect(resolveScrollContainerDelta(100, 400, 90, 120, 20)).toBe(-30)
    expect(resolveScrollContainerDelta(100, 400, 370, 410, 20)).toBe(30)
    expect(resolveScrollContainerDelta(0, 100, 20, 40, 60)).toBe(-5)

    expect(
      normalizeTocItems([
        { id: 'intro', title: '简介' },
        { id: 'usage', title: '用法', level: 3 },
      ]),
    ).toEqual([
      { id: 'intro', title: '简介', level: 2 },
      { id: 'usage', title: '用法', level: 3 },
    ])

    expect(
      normalizeTocItems([
        { id: 'page-title', text: '页面主标题', depth: 1 },
        { id: 'install', text: '安装', depth: 2 },
        { id: 'configure', text: '配置细节', depth: 3 },
        { id: 'deep-note', text: '四级标题', depth: 4 },
        { id: '', text: '空 ID 跳过', depth: 2 },
      ]),
    ).toEqual([
      { id: 'install', title: '安装', level: 2 },
      { id: 'configure', title: '配置细节', level: 3 },
    ])

    expect(
      normalizeTocItems(
        [
          { id: 'h2', text: '二级', depth: 2 },
          { id: 'h4', text: '四级', depth: 4 },
        ],
        { minDepth: 2, maxDepth: 4 },
      ),
    ).toEqual([
      { id: 'h2', title: '二级', level: 2 },
      { id: 'h4', title: '四级', level: 3 },
    ])
  })
})
