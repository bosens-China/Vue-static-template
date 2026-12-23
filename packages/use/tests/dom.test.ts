import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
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

class FakeElement extends EventTarget {
  readonly children: FakeElement[] = []
  parent: FakeElement | null = null
  readonly selectors: Set<string>

  constructor(selectors: string[] = []) {
    super()
    this.selectors = new Set(selectors)
  }

  appendChild(child: FakeElement): void {
    child.parent = this
    this.children.push(child)
  }

  contains(node: Node | null): boolean {
    return (
      node !== null &&
      ((node as unknown) === this || this.children.some((child) => child.contains(node)))
    )
  }

  closest(selector: string): Element | null {
    return this.selectors.has(selector) ? (this as unknown as Element) : null
  }
}

class FakeDocument extends EventTarget {
  private readonly selectorMap = new Map<string, Element[]>()

  registerSelector(selector: string, elements: FakeElement[]): void {
    this.selectorMap.set(selector, elements as unknown as Element[])
  }

  querySelectorAll(selector: string): Element[] {
    return this.selectorMap.get(selector) ?? []
  }

  dispatchClickOn(el: FakeElement): void {
    const path: EventTarget[] = []
    for (let cur: FakeElement | null = el; cur; cur = cur.parent) path.push(cur)
    path.push(this)
    const event = new Event('click')
    Object.defineProperty(event, 'target', { value: el })
    Object.defineProperty(event, 'composedPath', { value: () => path })
    this.dispatchEvent(event)
  }
}

class FakeMediaQueryList extends EventTarget {
  constructor(
    readonly media: string,
    public matches: boolean,
  ) {
    super()
  }

  setMatches(next: boolean): void {
    this.matches = next
    this.dispatchEvent(Object.assign(new Event('change'), { matches: next, media: this.media }))
  }
}

function collectTsFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) results.push(...collectTsFiles(full))
    else if (full.endsWith('.ts')) results.push(full)
  }
  return results
}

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
    const observed: Array<{ target: Element; options?: ResizeObserverOptions }> = []
    let disconnectCount = 0

    class MockResizeObserver {
      constructor(readonly callback: ResizeObserverCallback) {}
      observe(target: Element, options?: ResizeObserverOptions): void {
        observed.push({ target, options })
      }
      unobserve(): void {}
      disconnect(): void {
        disconnectCount++
      }
    }

    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('ResizeObserver', MockResizeObserver)

    const el1 = new FakeElement() as unknown as Element
    const el2 = new FakeElement() as unknown as Element
    const target = shallowRef<Element | null>(el1)

    const stop = useResizeObserver(target, vi.fn(), { box: 'border-box' })
    expect(observed).toEqual([{ target: el1, options: { box: 'border-box' } }])
    expect(disconnectCount).toBe(0)

    target.value = el2
    await nextTick()
    expect(disconnectCount).toBe(1)
    expect(observed).toHaveLength(2)
    expect(observed[1]?.target).toBe(el2)

    stop()
    expect(disconnectCount).toBe(2)
  })

  it('useIntersectionObserver tracks target and reactive root and disconnects cleanly', async () => {
    const instances: Array<{
      init?: IntersectionObserverInit
      observed: Element[]
      disconnected: boolean
    }> = []

    class MockIntersectionObserver {
      readonly observed: Element[] = []
      disconnected = false
      constructor(
        readonly callback: IntersectionObserverCallback,
        readonly init?: IntersectionObserverInit,
      ) {
        instances.push(this)
      }
      observe(el: Element): void {
        this.observed.push(el)
      }
      unobserve(): void {}
      disconnect(): void {
        this.disconnected = true
      }
      takeRecords(): IntersectionObserverEntry[] {
        return []
      }
    }

    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    const el = new FakeElement() as unknown as Element
    const root1 = new FakeElement() as unknown as Element
    const root2 = new FakeElement() as unknown as Element
    const root = shallowRef<Element | null>(root1)

    const stop = useIntersectionObserver(() => el, vi.fn(), {
      root,
      rootMargin: '8px',
      threshold: 0.5,
    })

    expect(instances).toHaveLength(1)
    expect(instances[0]?.observed).toEqual([el])
    expect(instances[0]?.init).toEqual({ root: root1, rootMargin: '8px', threshold: 0.5 })

    root.value = root2
    await nextTick()
    expect(instances[0]?.disconnected).toBe(true)
    expect(instances).toHaveLength(2)
    expect(instances[1]?.init?.root).toBe(root2)

    stop()
    expect(instances[1]?.disconnected).toBe(true)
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
})
