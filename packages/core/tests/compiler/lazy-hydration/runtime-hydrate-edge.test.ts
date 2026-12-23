import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
} from '../../../src/runtime/dom/index.js'
import {
  MockNode,
  flush,
  makeLoad,
  stubIdle,
  stubIntersectionObserver,
  stubMatchMedia,
  type Child,
} from './hydrate-test-utils.js'
type Patch = Record<string, unknown>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('pre-hydration dynamic props buffering', () => {
  it('hydrateOnVisible merges buffered patches and replays them once after init()', async () => {
    const { instances } = stubIntersectionObserver()
    const patches: Patch[] = []
    const handle = hydrateOnVisible(
      new MockNode(),
      () => Promise.resolve({}),
      (): Child => ({ update: (p) => patches.push(p) }),
    )
    handle.update({ a: 1, b: 1 })
    handle.update({ b: 2 })
    expect(patches).toEqual([])
    instances[0]!.cb([{ isIntersecting: true }])
    handle.update({ c: 3 })
    await flush()
    expect(patches).toEqual([{ a: 1, b: 2, c: 3 }])
    handle.update({ d: 4 })
    expect(patches).toEqual([{ a: 1, b: 2, c: 3 }, { d: 4 }])
  })

  it('hydrateOnVisible drops patches silently when init() returns no update handle', async () => {
    const { instances } = stubIntersectionObserver()
    const handle = hydrateOnVisible(
      new MockNode(),
      () => Promise.resolve({}),
      () => {},
    )
    handle.update({ a: 1 })
    instances[0]!.cb([{ isIntersecting: true }])
    await flush()
    expect(() => handle.update({ a: 2 })).not.toThrow()
  })

  it('hydrateOnIdle replays buffered patches after init()', async () => {
    const { callbacks } = stubIdle()
    const patches: Patch[] = []
    const handle = hydrateOnIdle(
      new MockNode(),
      () => Promise.resolve({}),
      (): Child => ({ update: (p) => patches.push(p) }),
    )
    handle.update({ n: 1 })
    handle.update({ n: 2, m: 1 })
    callbacks[0]!()
    await flush()
    expect(patches).toEqual([{ n: 2, m: 1 }])
  })

  it('hydrateOnMediaQuery replays buffered patches after init()', async () => {
    const { listeners } = stubMatchMedia()
    const patches: Patch[] = []
    const handle = hydrateOnMediaQuery(
      new MockNode(),
      () => Promise.resolve({}),
      (): Child => ({ update: (p) => patches.push(p) }),
      '(max-width: 600px)',
    )
    handle.update({ open: true })
    listeners[0]!({ matches: true })
    await flush()
    expect(patches).toEqual([{ open: true }])
  })

  it('hydrateOnInteraction replays buffered patches after init() and before held events', async () => {
    const el = new MockNode()
    const log: string[] = []
    const handle = hydrateOnInteraction(
      el,
      () => Promise.resolve({}),
      (_mod, host): Child => {
        host.addEventListener('pointerenter', () => log.push('event'))
        return { update: (p) => log.push(`patch:${JSON.stringify(p)}`) }
      },
      ['pointerenter'],
    )
    handle.update({ x: 1 })
    el.dispatchEvent(new Event('pointerenter', { bubbles: true }))
    await flush()
    expect(log).toEqual(['patch:{"x":1}', 'event'])
  })

  it('keeps buffered patches across a failed load and replays them after the retry succeeds', async () => {
    const { instances } = stubIntersectionObserver()
    const patches: Patch[] = []
    const { load } = makeLoad(['fail', 'ok'])
    const handle = hydrateOnVisible(new MockNode(), load, (): Child => ({
      update: (p) => patches.push(p),
    }))
    handle.update({ a: 1 })
    instances[0]!.cb([{ isIntersecting: true }])
    await flush()
    handle.update({ b: 2 })
    expect(patches).toEqual([])
    instances[1]!.cb([{ isIntersecting: true }])
    await flush()
    expect(patches).toEqual([{ a: 1, b: 2 }])
  })
})

describe('load failure and retry', () => {
  it('hydrateOnVisible re-observes after a rejected load and hydrates on the next intersection', async () => {
    const { instances } = stubIntersectionObserver()
    const { load, count } = makeLoad(['fail', 'ok'])
    const init = vi.fn()
    const target = new MockNode()
    hydrateOnVisible(target, load, init)
    instances[0]!.cb([{ isIntersecting: true }])
    await flush()
    expect(count()).toBe(1)
    expect(init).not.toHaveBeenCalled()
    expect(instances).toHaveLength(2)
    expect(instances[1]!.observed).toEqual([target])
    instances[1]!.cb([{ isIntersecting: true }])
    await flush()
    expect(count()).toBe(2)
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('treats a synchronously throwing load() as retryable', async () => {
    const { callbacks } = stubIdle()
    const { load, count } = makeLoad(['throw', 'ok'])
    const init = vi.fn()
    hydrateOnIdle(new MockNode(), load, init)
    callbacks[0]!()
    await flush()
    expect(callbacks).toHaveLength(2)
    callbacks[1]!()
    await flush()
    expect(count()).toBe(2)
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('gives up after repeated load failures instead of looping forever', async () => {
    const { instances } = stubIntersectionObserver()
    const { load, count } = makeLoad(['fail'])
    hydrateOnVisible(new MockNode(), load, () => {})
    for (let i = 0; i < 6; i++) {
      instances[i]?.cb([{ isIntersecting: true }])
      await flush()
    }
    expect(count()).toBe(3)
    expect(instances).toHaveLength(3)
  })

  it('does not re-run init() when init() itself throws', async () => {
    const { callbacks } = stubIdle()
    const init = vi.fn(() => {
      throw new Error('init boom')
    })
    hydrateOnIdle(new MockNode(), () => Promise.resolve({}), init)
    callbacks[0]!()
    await flush()
    expect(init).toHaveBeenCalledTimes(1)
    expect(callbacks).toHaveLength(1)
  })

  it('hydrateOnMediaQuery re-arms its change listener after a failed load', async () => {
    const { listeners, calls } = stubMatchMedia()
    const { load, count } = makeLoad(['fail', 'ok'])
    const init = vi.fn()
    hydrateOnMediaQuery(new MockNode(), load, init, '(min-width: 1px)')
    listeners[0]!({ matches: true })
    await flush()
    expect(calls()).toBe(2)
    expect(listeners).toHaveLength(2)
    listeners[1]!({ matches: true })
    await flush()
    expect(count()).toBe(2)
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('hydrateOnInteraction keeps capture listeners on failure and retries on the next interaction', async () => {
    const el = new MockNode()
    const { load, count } = makeLoad(['fail', 'ok'])
    const seen: string[] = []
    const bubbled: boolean[] = []
    hydrateOnInteraction(
      el,
      load,
      (_mod, host) => {
        host.addEventListener('click', () => seen.push('component'))
      },
      ['click', 'input'],
    )
    el.addEventListener('click', (e) => bubbled.push(e.defaultPrevented))
    const firstClick = new Event('click', { cancelable: true })
    el.dispatchEvent(firstClick)
    expect(firstClick.defaultPrevented).toBe(true)
    el.dispatchEvent(new Event('input'))
    await flush()
    expect(count()).toBe(1)
    expect(bubbled).toEqual([false])
    expect(seen).toEqual([])

    const retryClick = new Event('click', { cancelable: true })
    el.dispatchEvent(retryClick)
    expect(retryClick.defaultPrevented).toBe(true)
    expect(count()).toBe(2)
    await flush()
    expect(seen).toEqual(['component'])
    const afterReady = new Event('click', { cancelable: true })
    el.dispatchEvent(afterReady)
    expect(afterReady.defaultPrevented).toBe(false)
    expect(seen).toEqual(['component', 'component'])
  })

  it('hydrateOnInteraction drops non-action events when the load fails', async () => {
    const el = new MockNode()
    const { load } = makeLoad(['fail', 'ok'])
    const log: string[] = []
    hydrateOnInteraction(
      el,
      load,
      (_m, host) => host.addEventListener('input', () => log.push('in')),
      ['input'],
    )
    el.addEventListener('input', () => log.push('late'))
    el.dispatchEvent(new Event('input'))
    await flush()
    expect(log).toEqual([])
    el.dispatchEvent(new Event('input'))
    await flush()
    expect(log).toEqual(['late', 'in'])
  })

  it('hydrateOnInteraction removes listeners and releases clicks once retries are exhausted', async () => {
    const el = new MockNode()
    const { load, count } = makeLoad(['fail'])
    hydrateOnInteraction(el, load, () => {}, ['click'])
    for (let i = 0; i < 3; i++) {
      el.dispatchEvent(new Event('click', { cancelable: true }))
      await flush()
    }
    expect(count()).toBe(3)
    const free = new Event('click', { cancelable: true })
    el.dispatchEvent(free)
    expect(free.defaultPrevented).toBe(false)
    expect(count()).toBe(3)
  })

  it('hydrateOnInteraction submits the form natively when the load fails and nothing cancels submit', async () => {
    const form = new MockNode()
    hydrateOnInteraction(form, makeLoad(['fail', 'ok']).load, () => {}, ['submit'])
    const evt = new Event('submit', { cancelable: true })
    form.dispatchEvent(evt)
    expect(evt.defaultPrevented).toBe(true)
    await flush()
    expect(form.submit).toHaveBeenCalledTimes(1)
  })

  it('recursively expands nested display:contents hosts (inline, computed, and cyclic-safe)', () => {
    const { instances } = stubIntersectionObserver()
    const leafA = { nodeType: 1, id: 'leaf-a' }
    const leafB = { nodeType: 1, id: 'leaf-b' }
    const computedWrapper = { nodeType: 1, id: 'css-contents', children: [leafB] }
    const innerWrapper = {
      nodeType: 1,
      style: { display: 'contents' },
      children: [leafA, computedWrapper],
    }
    const outerWrapper = {
      nodeType: 1,
      style: { display: 'contents' },
      children: [innerWrapper],
    }
    ;(
      globalThis as { getComputedStyle?: (target: unknown) => { display?: string } }
    ).getComputedStyle = (target) => ({
      display: target === computedWrapper ? 'contents' : 'block',
    })

    hydrateOnVisible(
      outerWrapper,
      () => Promise.resolve({}),
      () => {},
    )
    expect(instances[0]!.observed).toEqual([leafA, leafB])

    // Cyclic display:contents graph must terminate safely without stack overflow
    const cyclic: { style: { display: string }; children: unknown[] } = {
      style: { display: 'contents' },
      children: [],
    }
    cyclic.children.push(cyclic, leafA)
    hydrateOnVisible(
      cyclic,
      () => Promise.resolve({}),
      () => {},
    )
    expect(instances[1]!.observed).toEqual([leafA])
  })
})
