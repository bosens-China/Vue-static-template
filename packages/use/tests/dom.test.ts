import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  _createScope,
  nextTick,
  ref,
  shallowRef,
  watchEffect,
  type TemplateRef,
} from '@vue-static-template/core/reactivity'
import {
  useClickOutside,
  useElementEffect,
  useEventListener,
  useIntersectionObserver,
  useMediaQuery,
  useResizeObserver,
} from '../src/index.js'
import {
  FakeDocument,
  FakeElement,
  FakeMediaQueryList,
  collectTsFiles,
  createObserverMocks,
} from './dom-helpers.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('DOM composables (SSR safety & zero vue dependency)', () => {
  it('are safe to call when window/document/observers are absent', () => {
    const target = shallowRef<Element | null>(null)
    const cleanup = vi.fn()

    const stopEl = useElementEffect(target, () => cleanup)
    const stopEv = useEventListener('resize', vi.fn())
    const stopRo = useResizeObserver(target, vi.fn())
    const stopIo = useIntersectionObserver(target, vi.fn())
    const stopOutside = useClickOutside(target, vi.fn())
    const dark = useMediaQuery('(prefers-color-scheme: dark)')

    expect(dark.value).toBe(false)
    expect(() => {
      stopEl()
      stopEv()
      stopRo()
      stopIo()
      stopOutside()
      dark.stop()
    }).not.toThrow()
    expect(cleanup).not.toHaveBeenCalled()
  })

  it('contains zero vue imports and marks package sideEffects: false', () => {
    const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const pkgJson = JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8')) as {
      sideEffects?: boolean
      dependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
    }

    expect(pkgJson.sideEffects).toBe(false)
    expect(pkgJson.dependencies?.vue).toBeUndefined()
    expect(pkgJson.peerDependencies?.vue).toBeUndefined()

    const files = collectTsFiles(path.join(pkgDir, 'src'))
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const code = readFileSync(file, 'utf8')
      expect(code).not.toMatch(/from\s+['"]vue(?:\/[^'"]*)?['"]/)
    }
  })
})

describe('DOM composables (browser behavior & cleanup)', () => {
  it('distinguishes event getters from target getters without invoking the listener', async () => {
    const target = new EventTarget()
    vi.stubGlobal('window', target)
    const event = ref('resize')
    const listener = vi.fn()
    const stop = useEventListener(
      () => event.value,
      listener,
      () => false,
    )
    expect(listener).not.toHaveBeenCalled()
    target.dispatchEvent(new Event('resize'))
    event.value = 'scroll'
    await nextTick()
    target.dispatchEvent(new Event('resize'))
    target.dispatchEvent(new Event('scroll'))
    expect(listener).toHaveBeenCalledTimes(2)
    stop()
  })

  it('useElementEffect mounts, cleans up on target switch/unmount, and stops via parent watcher', async () => {
    vi.stubGlobal('window', new EventTarget())

    const el1 = new FakeElement() as unknown as Element
    const el2 = new FakeElement() as unknown as Element
    const target = shallowRef<Element | null>(null)
    const events: string[] = []

    const stopParent = watchEffect(() => {
      useElementEffect(target, (el) => {
        const label = el === el1 ? 'el1' : 'el2'
        events.push(`mount:${label}`)
        return () => events.push(`cleanup:${label}`)
      })
    })

    expect(events).toEqual([])
    target.value = el1
    await nextTick()
    expect(events).toEqual(['mount:el1'])
    target.value = el2
    await nextTick()
    expect(events).toEqual(['mount:el1', 'cleanup:el1', 'mount:el2'])
    target.value = null
    await nextTick()
    expect(events).toEqual(['mount:el1', 'cleanup:el1', 'mount:el2', 'cleanup:el2'])
    target.value = el1
    await nextTick()
    expect(events).toEqual(['mount:el1', 'cleanup:el1', 'mount:el2', 'cleanup:el2', 'mount:el1'])
    stopParent()
    expect(events).toEqual([
      'mount:el1',
      'cleanup:el1',
      'mount:el2',
      'cleanup:el2',
      'mount:el1',
      'cleanup:el1',
    ])
  })

  it('useEventListener attaches to window by default and rebinds on reactive target/event changes', async () => {
    const fakeWindow = new EventTarget()
    vi.stubGlobal('window', fakeWindow)

    const onWin = vi.fn()
    const stopWin = useEventListener('custom-resize', onWin)
    fakeWindow.dispatchEvent(new Event('custom-resize'))
    expect(onWin).toHaveBeenCalledTimes(1)
    stopWin()
    fakeWindow.dispatchEvent(new Event('custom-resize'))
    expect(onWin).toHaveBeenCalledTimes(1)

    const target1 = new EventTarget()
    const target2 = new EventTarget()
    const target = ref<EventTarget | null>(target1)
    const eventName = ref('ping')
    const onPing = vi.fn()

    const stop = useEventListener(target, eventName, onPing)
    target1.dispatchEvent(new Event('ping'))
    expect(onPing).toHaveBeenCalledTimes(1)

    target.value = target2
    await nextTick()
    target1.dispatchEvent(new Event('ping'))
    target2.dispatchEvent(new Event('ping'))
    expect(onPing).toHaveBeenCalledTimes(2)

    eventName.value = 'pong'
    await nextTick()
    target2.dispatchEvent(new Event('ping'))
    target2.dispatchEvent(new Event('pong'))
    expect(onPing).toHaveBeenCalledTimes(3)

    stop()
    target2.dispatchEvent(new Event('pong'))
    expect(onPing).toHaveBeenCalledTimes(3)
  })

  it('useResizeObserver observes targets and disconnects on switch and stop', async () => {
    const { MockRO, roObserved, getRoDisconnects } = createObserverMocks()
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('ResizeObserver', MockRO)

    const el1 = new FakeElement() as unknown as Element
    const el2 = new FakeElement() as unknown as Element
    const target = shallowRef<Element | null>(el1)

    const stop = useResizeObserver(target, vi.fn(), { box: 'border-box' })
    expect(roObserved).toEqual([{ target: el1, options: { box: 'border-box' } }])
    expect(getRoDisconnects()).toBe(0)

    target.value = el2
    await nextTick()
    expect(getRoDisconnects()).toBe(1)
    expect(roObserved).toHaveLength(2)
    expect(roObserved[1]?.target).toBe(el2)

    stop()
    expect(getRoDisconnects()).toBe(2)
  })

  it('useIntersectionObserver tracks target and reactive root and disconnects cleanly', async () => {
    const { MockIO, ioInstances } = createObserverMocks()
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('IntersectionObserver', MockIO)

    const el = new FakeElement() as unknown as Element
    const root1 = new FakeElement() as unknown as Element
    const root2 = new FakeElement() as unknown as Element
    const root = shallowRef<Element | null>(root1)

    const stop = useIntersectionObserver(() => el, vi.fn(), {
      root,
      rootMargin: '8px',
      threshold: 0.5,
    })

    expect(ioInstances).toHaveLength(1)
    expect(ioInstances[0]?.observed).toEqual([el])
    expect(ioInstances[0]?.init).toEqual({ root: root1, rootMargin: '8px', threshold: 0.5 })

    root.value = root2
    await nextTick()
    expect(ioInstances[0]?.disconnected).toBe(true)
    expect(ioInstances).toHaveLength(2)
    expect(ioInstances[1]?.init?.root).toBe(root2)

    stop()
    expect(ioInstances[1]?.disconnected).toBe(true)
  })

  it('useClickOutside detects outside clicks, respects inside/ignored elements, and cleans up', async () => {
    const fakeDoc = new FakeDocument()
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', fakeDoc)

    const panel = new FakeElement()
    const child = new FakeElement()
    panel.appendChild(child)
    const trigger = new FakeElement(['.trigger'])
    const outside = new FakeElement()
    fakeDoc.registerSelector('.trigger', [trigger])

    const target = shallowRef<Element | null>(panel as unknown as Element)
    const onOutside = vi.fn()
    const stop = useClickOutside(target, onOutside, { ignore: ['.trigger'] })

    fakeDoc.dispatchClickOn(panel)
    fakeDoc.dispatchClickOn(child)
    fakeDoc.dispatchClickOn(trigger)
    expect(onOutside).not.toHaveBeenCalled()

    fakeDoc.dispatchClickOn(outside)
    expect(onOutside).toHaveBeenCalledTimes(1)

    target.value = null
    await nextTick()
    fakeDoc.dispatchClickOn(outside)
    expect(onOutside).toHaveBeenCalledTimes(1)

    stop()

    // Also accepts compiled static useTemplateRef({ value: el }) boxes and TemplateRef types
    const staticBox = {
      value: panel as unknown as HTMLElement,
    } as unknown as TemplateRef<HTMLElement | null>
    const onBoxOutside = vi.fn()
    const stopBox = useClickOutside(staticBox, onBoxOutside)
    fakeDoc.dispatchClickOn(panel)
    expect(onBoxOutside).not.toHaveBeenCalled()
    fakeDoc.dispatchClickOn(outside)
    expect(onBoxOutside).toHaveBeenCalledTimes(1)
    stopBox()
  })

  it('useMediaQuery reacts to media changes, query switches, and stop()', async () => {
    const mqlMap = new Map<string, FakeMediaQueryList>()
    const fakeWindow = Object.assign(new EventTarget(), {
      matchMedia(query: string): MediaQueryList {
        let mql = mqlMap.get(query)
        if (!mql) {
          mql = new FakeMediaQueryList(query, query.includes('dark'))
          mqlMap.set(query, mql)
        }
        return mql as unknown as MediaQueryList
      },
    })
    vi.stubGlobal('window', fakeWindow)

    const query = ref('(prefers-color-scheme: dark)')
    const matches = useMediaQuery(query)
    expect(matches.value).toBe(true)

    mqlMap.get('(prefers-color-scheme: dark)')?.setMatches(false)
    expect(matches.value).toBe(false)

    query.value = '(min-width: 768px)'
    await nextTick()
    expect(matches.value).toBe(false)

    mqlMap.get('(min-width: 768px)')?.setMatches(true)
    expect(matches.value).toBe(true)

    matches.stop()
    mqlMap.get('(min-width: 768px)')?.setMatches(false)
    expect(matches.value).toBe(true)
  })

  it('auto-stops DOM composables when enclosing _createScope().stop() runs', () => {
    const fakeDoc = new FakeDocument()
    const mql = new FakeMediaQueryList('(min-width: 640px)', false)
    const fakeWindow = Object.assign(new EventTarget(), { matchMedia: () => mql })
    const { MockRO, MockIO, ioInstances, getRoDisconnects } = createObserverMocks()
    vi.stubGlobal('window', fakeWindow)
    vi.stubGlobal('document', fakeDoc)
    vi.stubGlobal('ResizeObserver', MockRO)
    vi.stubGlobal('IntersectionObserver', MockIO)

    const panel = new FakeElement()
    const outside = new FakeElement()
    const onResize = vi.fn()
    const onOutside = vi.fn()
    let mediaRef!: ReturnType<typeof useMediaQuery>

    const scope = _createScope()
    scope.run(() => {
      useEventListener('resize', onResize)
      useResizeObserver(panel as unknown as Element, vi.fn())
      useIntersectionObserver(panel as unknown as Element, vi.fn())
      useClickOutside(panel as unknown as Element, onOutside)
      mediaRef = useMediaQuery('(min-width: 640px)')
    })

    fakeWindow.dispatchEvent(new Event('resize'))
    fakeDoc.dispatchClickOn(outside)
    mql.setMatches(true)
    expect([onResize.mock.calls.length, onOutside.mock.calls.length, mediaRef.value]).toEqual([
      1,
      1,
      true,
    ])
    expect([getRoDisconnects(), ioInstances[0]?.disconnected]).toEqual([0, false])

    scope.stop()
    expect([getRoDisconnects(), ioInstances[0]?.disconnected]).toEqual([1, true])
    fakeWindow.dispatchEvent(new Event('resize'))
    fakeDoc.dispatchClickOn(outside)
    mql.setMatches(false)
    expect([onResize.mock.calls.length, onOutside.mock.calls.length, mediaRef.value]).toEqual([
      1,
      1,
      true,
    ])
  })
})
