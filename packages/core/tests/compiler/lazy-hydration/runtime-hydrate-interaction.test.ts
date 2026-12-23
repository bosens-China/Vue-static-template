import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hydrateOnInteraction, hydrateOnVisible } from '../../../src/runtime/dom/index.js'
import { MockNode, flush, stubIntersectionObserver } from './hydrate-test-utils.js'

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('interaction targets, detached nodes and submit', () => {
  it('supports multi-root arrays and removes every root listener on success', async () => {
    const a = new MockNode()
    const b = new MockNode()
    const log: string[] = []
    let resolveLoad!: (mod: object) => void
    const root = [a, b]
    hydrateOnInteraction(
      root,
      () => new Promise<object>((resolve) => (resolveLoad = resolve)),
      () => {
        a.addEventListener('click', () => log.push('a'))
        b.addEventListener('click', () => log.push('b'))
      },
      ['click'],
    )
    const evt = new Event('click', { cancelable: true })
    b.dispatchEvent(evt)
    expect(evt.defaultPrevented).toBe(true)
    resolveLoad({})
    await flush()
    expect(log).toEqual(['b'])
    const direct = new Event('click', { cancelable: true })
    a.dispatchEvent(direct)
    expect(direct.defaultPrevented).toBe(false)
    expect(log).toEqual(['b', 'a'])
  })

  it('listens on children of a display:contents host (inline style and computed style)', async () => {
    const childA = new MockNode()
    const childB = new MockNode()
    const inlineHost = Object.assign(new MockNode(), {
      style: { display: 'contents' },
      children: [childA, childB],
    })
    const log: string[] = []
    hydrateOnInteraction(
      inlineHost,
      () => Promise.resolve({}),
      () => {
        childB.addEventListener('click', () => log.push('inline-b'))
      },
      ['click'],
    )
    const hostClick = new Event('click', { cancelable: true })
    inlineHost.dispatchEvent(hostClick)
    expect(hostClick.defaultPrevented).toBe(false)
    childB.dispatchEvent(new Event('click', { cancelable: true }))
    await flush()
    expect(log).toEqual(['inline-b'])

    const cssChild = new MockNode()
    const cssHost = Object.assign(new MockNode(), { nodeType: 1, style: {}, children: [cssChild] })
    vi.stubGlobal('getComputedStyle', () => ({ display: 'contents' }))
    const cssLoad = vi.fn(() => Promise.resolve({}))
    hydrateOnInteraction(cssHost, cssLoad, () => {}, ['click'])
    cssHost.dispatchEvent(new Event('click', { cancelable: true }))
    expect(cssLoad).not.toHaveBeenCalled()
    cssChild.dispatchEvent(new Event('click', { cancelable: true }))
    expect(cssLoad).toHaveBeenCalledTimes(1)
  })

  it('observes flattened multi-root and computed display:contents targets for hydrateOnVisible', () => {
    const { instances } = stubIntersectionObserver()
    const plain = new MockNode()
    const inner = new MockNode()
    const contents = Object.assign(new MockNode(), { nodeType: 1, style: {}, children: [inner] })
    vi.stubGlobal('getComputedStyle', (node: unknown) => ({
      display: node === contents ? 'contents' : 'block',
    }))
    hydrateOnVisible(
      [plain, contents],
      () => Promise.resolve({}),
      () => {},
    )
    expect(instances[0]!.observed).toEqual([plain, inner])
  })

  it('returns a no-op handle for empty multi-root arrays', () => {
    const handle = hydrateOnInteraction(
      [],
      () => Promise.resolve({}),
      () => {},
      ['click'],
    )
    expect(() => handle.update({ a: 1 })).not.toThrow()
  })

  it('skips replaying held events whose target was detached while loading', async () => {
    const el = new MockNode()
    const inner = new MockNode()
    const log: string[] = []
    let resolveLoad!: (mod: object) => void
    hydrateOnInteraction(
      el,
      () => new Promise<object>((resolve) => (resolveLoad = resolve)),
      () => {
        inner.addEventListener('pointerenter', () => log.push('inner'))
        el.addEventListener('pointerenter', () => log.push('el'))
      },
      ['pointerenter'],
    )
    el.dispatchEvent(new Event('pointerenter'))
    inner.dispatchEvent(new Event('pointerenter'))
    inner.isConnected = false
    resolveLoad({})
    await flush()
    expect(log).toEqual(['el'])
  })

  it('replays a held submit and submits natively unless the component cancels it', async () => {
    const run = async (cancel: boolean): Promise<MockNode> => {
      const form = new MockNode()
      hydrateOnInteraction(
        form,
        () => Promise.resolve({}),
        (_mod, host) => {
          if (cancel) host.addEventListener('submit', (e) => e.preventDefault())
        },
        ['submit'],
      )
      form.dispatchEvent(new Event('submit', { cancelable: true }))
      await flush()
      return form
    }
    expect((await run(false)).submit).toHaveBeenCalledTimes(1)
    expect((await run(true)).submit).not.toHaveBeenCalled()
  })

  it('does not submit or replay a detached form', async () => {
    const form = new MockNode()
    const log: string[] = []
    let resolveLoad!: (mod: object) => void
    hydrateOnInteraction(
      form,
      () => new Promise<object>((resolve) => (resolveLoad = resolve)),
      (_mod, host) => host.addEventListener('submit', () => log.push('submit')),
      ['submit'],
    )
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    form.isConnected = false
    resolveLoad({})
    await flush()
    expect(log).toEqual([])
    expect(form.submit).not.toHaveBeenCalled()
  })
})
