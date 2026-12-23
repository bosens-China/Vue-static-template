import { describe, expect, it, vi } from 'vitest'
import {
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
} from '../../../src/runtime/dom/index.js'

describe('lazy hydration runtime helpers', () => {
  it('ignores updates before hydration, reads fresh props on activation, and forwards updates after hydration', async () => {
    let ioCallback: ((entries: ReadonlyArray<{ isIntersecting: boolean }>) => void) | undefined
    const observed: unknown[] = []
    let disconnected = false
    const prevIO = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    class MockIO {
      constructor(cb: (entries: ReadonlyArray<{ isIntersecting: boolean }>) => void) {
        ioCallback = cb
      }
      observe(target: unknown) {
        observed.push(target)
      }
      disconnect() {
        disconnected = true
      }
    }
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = MockIO

    try {
      let currentCount = 1
      const initCalls: Array<{ el: unknown; count: number }> = []
      const updatePatches: Array<Record<string, unknown>> = []
      const fakeEl = { id: 'badge-host' }
      type BadgeMod = {
        initLazyBadge: (
          el: unknown,
          props: { count: number },
        ) => { update: (p: Record<string, unknown>) => void }
      }
      let resolveLoad!: (mod: BadgeMod) => void
      const loadPromise = new Promise<BadgeMod>((resolve) => {
        resolveLoad = resolve
      })

      const handle = hydrateOnVisible(
        fakeEl,
        () => loadPromise,
        (mod, el) => mod.initLazyBadge(el, { count: currentCount }),
        { rootMargin: '50px' },
      )
      expect(observed).toEqual([fakeEl])

      // Mutate parent prop before intersection & before hydration
      currentCount = 2
      handle.update({ count: currentCount })
      expect(initCalls).toEqual([])
      expect(updatePatches).toEqual([])

      // Trigger intersection and mutate while load() is in flight
      ioCallback!([{ isIntersecting: false }])
      expect(disconnected).toBe(false)
      ioCallback!([{ isIntersecting: true }])
      expect(disconnected).toBe(true)
      currentCount = 3
      handle.update({ count: currentCount })

      // Activation reads fresh count = 3
      resolveLoad({
        initLazyBadge(el, props) {
          initCalls.push({ el, count: props.count })
          return { update: (patch) => updatePatches.push(patch) }
        },
      })
      await Promise.resolve()
      await Promise.resolve()
      expect(initCalls).toEqual([{ el: fakeEl, count: 3 }])
      expect(updatePatches).toEqual([])

      // Subsequent updates forward after hydration
      currentCount = 4
      handle.update({ count: currentCount })
      expect(updatePatches).toEqual([{ count: 4 }])
    } finally {
      ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = prevIO
    }
  })

  it('observes children for display:contents hosts, forwards idle timeout + error isolation, and watches media queries', async () => {
    const observed: unknown[] = []
    const prevIO = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    class MockIO {
      observe(target: unknown) {
        observed.push(target)
      }
      disconnect() {}
    }
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = MockIO
    try {
      const childA = { tag: 'section' }
      const childB = { tag: 'p' }
      hydrateOnVisible(
        { style: { display: 'contents' }, children: [childA, childB] },
        () => Promise.resolve({}),
        () => {},
      )
      expect(observed).toEqual([childA, childB])
    } finally {
      ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = prevIO
    }

    const prevRic = (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback
    const prevReport = (globalThis as { reportError?: unknown }).reportError
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const reported: unknown[] = []
    ;(globalThis as { reportError?: (e: unknown) => void }).reportError = (e) => reported.push(e)
    let idleCb: (() => void) | undefined
    let idleOpts: { timeout?: number } | undefined
    ;(
      globalThis as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number
      }
    ).requestIdleCallback = (cb, opts) => {
      idleCb = cb
      idleOpts = opts
      return 1
    }
    try {
      const boom = new Error('chunk failed')
      hydrateOnIdle(
        { id: 'el' },
        () => Promise.reject(boom),
        () => {},
        1500,
      )
      expect(idleOpts).toEqual({ timeout: 1500 })
      idleCb!()
      await Promise.resolve()
      await Promise.resolve()
      expect(errSpy).toHaveBeenCalled()
      expect(reported).toEqual([boom])
    } finally {
      errSpy.mockRestore()
      ;(globalThis as { requestIdleCallback?: unknown }).requestIdleCallback = prevRic
      ;(globalThis as { reportError?: unknown }).reportError = prevReport
    }

    const prevMM = (globalThis as { matchMedia?: unknown }).matchMedia
    let mediaListener: ((e: { matches: boolean }) => void) | undefined
    let removed = false
    let hydrated = false
    ;(globalThis as { matchMedia?: unknown }).matchMedia = () => ({
      matches: false,
      addEventListener: (_type: string, fn: (e: { matches: boolean }) => void) => {
        mediaListener = fn
      },
      removeEventListener: () => {
        removed = true
      },
    })
    try {
      hydrateOnMediaQuery(
        { id: 'drawer' },
        () => Promise.resolve({ ok: true }),
        () => {
          hydrated = true
        },
        '(max-width: 768px)',
      )
      mediaListener!({ matches: false })
      await Promise.resolve()
      expect(hydrated).toBe(false)
      mediaListener!({ matches: true })
      await Promise.resolve()
      await Promise.resolve()
      expect(removed).toBe(true)
      expect(hydrated).toBe(true)
    } finally {
      ;(globalThis as { matchMedia?: unknown }).matchMedia = prevMM
    }
  })

  it('holds interactions while loading and replays them once the component is ready', async () => {
    const el = new EventTarget()
    const log: string[] = []
    let resolveLoad!: (mod: object) => void
    const load = vi.fn(() => new Promise<object>((resolve) => (resolveLoad = resolve)))
    hydrateOnInteraction(
      el,
      load,
      (_mod, host) => {
        for (const type of ['pointerenter', 'click']) {
          host.addEventListener(type, (e) => log.push(`${type}:${e.defaultPrevented}`))
        }
      },
      ['pointerenter', 'click'],
    )
    const fire = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      el.dispatchEvent(event)
      return event
    }
    expect(fire('keydown').defaultPrevented).toBe(false)
    expect(load).not.toHaveBeenCalled()
    expect(fire('pointerenter').defaultPrevented).toBe(false)
    expect(fire('click').defaultPrevented).toBe(true)
    expect(load).toHaveBeenCalledTimes(1)
    expect(log).toEqual([])

    resolveLoad({})
    await vi.waitFor(() => expect(log).toEqual(['pointerenter:false', 'click:false']))
    expect(fire('click').defaultPrevented).toBe(false)
    expect(log).toHaveLength(3)
  })

  it('releases held clicks when the component fails to load', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const el = new EventTarget()
      const seen: boolean[] = []
      hydrateOnInteraction(
        el,
        () => Promise.reject(new Error('chunk failed')),
        () => {},
        ['click'],
      )
      el.dispatchEvent(new Event('click', { cancelable: true }))
      el.addEventListener('click', (e) => seen.push(e.defaultPrevented))
      await vi.waitFor(() => expect(seen).toEqual([false]))
    } finally {
      errSpy.mockRestore()
    }
  })
})
