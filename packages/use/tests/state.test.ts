import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  _createScope,
  nextTick,
  ref,
  watchEffect,
  watch,
} from '@vue-static-template/core/reactivity'
import { useDebounce, useLocalStorage, useSessionStorage, useThrottle } from '../src/index.js'

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>()

  get length(): number {
    return this.store.size
  }

  clear(): void {
    this.store.clear()
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.store.delete(key)
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value))
  }
}

function stubBrowserStorage(): {
  fakeWindow: EventTarget & { localStorage: Storage; sessionStorage: Storage }
  localStorage: MemoryStorage
  sessionStorage: MemoryStorage
} {
  const localStorage = new MemoryStorage()
  const sessionStorage = new MemoryStorage()
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage,
    sessionStorage,
  })
  vi.stubGlobal('window', fakeWindow)
  return { fakeWindow, localStorage, sessionStorage }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('useLocalStorage & useSessionStorage', () => {
  it('does not echo post-flush events, including clear, or lose a later local edit', async () => {
    const { fakeWindow, localStorage } = stubBrowserStorage()
    const state = useLocalStorage('prefs', { n: 0 }, { flush: 'post' })
    const sync = (key: string | null, newValue: string | null) =>
      fakeWindow.dispatchEvent(
        Object.assign(new Event('storage'), { key, newValue, storageArea: localStorage }),
      )
    const write = vi.spyOn(localStorage, 'setItem')
    state.value.n = 1
    sync('prefs', '{"n":2}')
    await nextTick()
    expect(state.value.n).toBe(2)
    sync('prefs', null)
    await nextTick()
    expect(state.value.n).toBe(0)
    sync('prefs', '{"n":3}')
    sync(null, null)
    await nextTick()
    expect(write).not.toHaveBeenCalled()
    sync('prefs', '{"n":4}')
    state.value.n = 5
    await nextTick()
    expect(write).toHaveBeenCalledExactlyOnceWith('prefs', '{"n":5}')
  })

  it('releases storage listeners and pending timers with the component', () => {
    vi.useFakeTimers()
    const { fakeWindow } = stubBrowserStorage()
    const scope = _createScope()
    const source = ref(0)
    const [state, debounced, throttled] = scope.run(
      () =>
        [
          useLocalStorage('n', 0),
          useDebounce(source, 10),
          useThrottle(source, 10, { leading: false }),
        ] as const,
    )!
    source.value++
    scope.stop()
    fakeWindow.dispatchEvent(Object.assign(new Event('storage'), { key: 'n', newValue: '7' }))
    expect(vi.getTimerCount()).toBe(0)
    expect([state.value, debounced.value, throttled.value]).toEqual([0, 0, 0])
  })

  it('initializes safely with defaultValue in SSR when window is absent', () => {
    const theme = useLocalStorage('theme', 'light')
    const draft = useSessionStorage('draft', { text: 'hello' })

    expect(theme.value).toBe('light')
    expect(draft.value).toEqual({ text: 'hello' })

    theme.value = 'dark'
    expect(theme.value).toBe('dark')
  })

  it('hydrates from storage, persists primitive and deep mutations, and removes null/undefined', () => {
    const { localStorage } = stubBrowserStorage()
    localStorage.setItem('theme', 'dark')
    localStorage.setItem('prefs', JSON.stringify({ compact: true, fontSize: 14 }))

    const theme = useLocalStorage<string | undefined>('theme', 'light')
    const prefs = useLocalStorage('prefs', { compact: false, fontSize: 16 })

    expect(theme.value).toBe('dark')
    expect(prefs.value).toEqual({ compact: true, fontSize: 14 })

    theme.value = 'system'
    expect(localStorage.getItem('theme')).toBe('system')

    prefs.value.fontSize = 18
    expect(localStorage.getItem('prefs')).toBe(JSON.stringify({ compact: true, fontSize: 18 }))

    theme.value = undefined
    expect(localStorage.getItem('theme')).toBeNull()
  })

  it('supports custom serializer and handles invalid stored data via onError', () => {
    const { localStorage } = stubBrowserStorage()
    localStorage.setItem('tags', 'a,b')
    localStorage.setItem('broken', '{invalid-json')

    const tags = useLocalStorage<string[]>('tags', [], {
      serializer: {
        read: (raw) => (raw ? raw.split(',') : []),
        write: (value) => value.join(','),
      },
    })
    expect(tags.value).toEqual(['a', 'b'])

    tags.value = ['vue', 'static']
    expect(localStorage.getItem('tags')).toBe('vue,static')

    const onError = vi.fn()
    const broken = useLocalStorage('broken', { ok: true }, { onError })
    expect(broken.value).toEqual({ ok: true })
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('syncs cross-tab storage events without echoing back and cleans up with parent watcher', () => {
    const { fakeWindow, localStorage } = stubBrowserStorage()
    const setItemSpy = vi.spyOn(localStorage, 'setItem')

    let count!: ReturnType<typeof useLocalStorage<number>>
    const stop = watchEffect(() => {
      count = useLocalStorage('count', 0)
    })

    const dispatchStorage = (key: string | null, newValue: string | null): void => {
      const event = Object.assign(new Event('storage'), {
        key,
        newValue,
        storageArea: localStorage,
      })
      fakeWindow.dispatchEvent(event)
    }

    dispatchStorage('count', '42')
    expect(count.value).toBe(42)
    expect(setItemSpy).not.toHaveBeenCalled()

    dispatchStorage('count', null)
    expect(count.value).toBe(0)

    stop()
    dispatchStorage('count', '99')
    expect(count.value).toBe(0)
  })

  it('useSessionStorage reads and persists to sessionStorage independently', () => {
    const { localStorage, sessionStorage } = stubBrowserStorage()
    sessionStorage.setItem('step', '2')

    const step = useSessionStorage('step', 1)
    expect(step.value).toBe(2)

    step.value = 3
    expect(sessionStorage.getItem('step')).toBe('3')
    expect(localStorage.getItem('step')).toBeNull()
  })

  it('syncs same-tab localStorage and sessionStorage refs without echo loops and cleans up on dispose', async () => {
    const { localStorage, sessionStorage } = stubBrowserStorage()
    const localSetSpy = vi.spyOn(localStorage, 'setItem')
    const sessionSetSpy = vi.spyOn(sessionStorage, 'setItem')

    const scopeA = _createScope()
    const scopeB = _createScope()
    const a = scopeA.run(() => useLocalStorage<string | undefined>('shared-theme', 'light'))!
    const b = scopeB.run(() => useLocalStorage<string | undefined>('shared-theme', 'light'))!
    const isolated = scopeB.run(() =>
      useLocalStorage('shared-theme', 'light', { listenToStorageChanges: false }),
    )!
    const sA = scopeA.run(() => useSessionStorage('shared-theme', 'session-a'))!
    const sB = scopeB.run(() => useSessionStorage('shared-theme', 'session-a'))!

    a.value = 'dark'
    expect(b.value).toBe('dark')
    expect(isolated.value).toBe('light')
    expect(sA.value).toBe('session-a')
    expect(localSetSpy).toHaveBeenCalledTimes(1)

    // Removal resets other same-tab refs back to their default without looping.
    a.value = undefined
    expect(b.value).toBe('light')
    expect(localStorage.getItem('shared-theme')).toBeNull()
    expect(localSetSpy).toHaveBeenCalledTimes(1)

    // sessionStorage syncs in the same tab independently from localStorage.
    sA.value = 'session-b'
    expect(sB.value).toBe('session-b')
    expect(b.value).toBe('light')
    expect(sessionSetSpy).toHaveBeenCalledTimes(1)

    // Deep mutations and post-flush sync across same-tab refs, plus subsequent writes from receiver.
    const objA = scopeA.run(() => useLocalStorage('prefs', { n: 0 }, { flush: 'post' }))!
    const objB = scopeB.run(() => useLocalStorage('prefs', { n: 0 }))!
    objA.value.n = 7
    expect(objB.value.n).toBe(0)
    await nextTick()
    expect(objB.value).toEqual({ n: 7 })
    objB.value.n = 9
    expect(objA.value).toEqual({ n: 9 })

    // Disposing scopeB stops its same-tab subscription.
    scopeB.stop()
    a.value = 'forest'
    expect(b.value).toBe('light')
    sA.value = 'session-c'
    expect(sB.value).toBe('session-b')
    scopeA.stop()
  })
})

describe('useDebounce', () => {
  it('debounces rapid updates, respects maxWait, and cancels pending timer on stop', () => {
    vi.useFakeTimers()

    const query = ref('a')
    const debounced = useDebounce(query, 200)
    expect(debounced.value).toBe('a')

    query.value = 'ab'
    vi.advanceTimersByTime(100)
    expect(debounced.value).toBe('a')

    query.value = 'abc'
    vi.advanceTimersByTime(199)
    expect(debounced.value).toBe('a')

    vi.advanceTimersByTime(1)
    expect(debounced.value).toBe('abc')

    const limited = useDebounce(() => query.value, 200, { maxWait: 300 })
    query.value = '1'
    vi.advanceTimersByTime(150)
    query.value = '2'
    vi.advanceTimersByTime(150)
    expect(limited.value).toBe('2')

    query.value = '3'
    debounced.stop()
    limited.stop()
    vi.advanceTimersByTime(500)
    expect(debounced.value).toBe('abc')
    expect(limited.value).toBe('2')
  })
})

describe('useThrottle', () => {
  it.each([
    ['leading', 1],
    ['trailing', 2],
  ])('leaves no timer when a subscriber stops it on the %s update', (_edge, last) => {
    vi.useFakeTimers()
    const source = ref(0)
    const throttled = useThrottle(source, 50)
    watch(
      throttled,
      (value) => {
        if (value === last) throttled.stop()
      },
      { flush: 'sync' },
    )
    source.value = 1
    source.value = 2
    vi.advanceTimersByTime(50)
    expect(throttled.value).toBe(last)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('supports leading + trailing, leading-only, trailing-only, and cleanup on stop', () => {
    vi.useFakeTimers()

    const source = ref(0)
    const both = useThrottle(source, 100)
    const leadingOnly = useThrottle(source, 100, { leading: true, trailing: false })
    const trailingOnly = useThrottle(source, 100, { leading: false, trailing: true })

    source.value = 1
    expect(both.value).toBe(1)
    expect(leadingOnly.value).toBe(1)
    expect(trailingOnly.value).toBe(0)

    vi.advanceTimersByTime(40)
    source.value = 2
    vi.advanceTimersByTime(40)
    source.value = 3
    expect(both.value).toBe(1)
    expect(leadingOnly.value).toBe(1)
    expect(trailingOnly.value).toBe(0)

    vi.advanceTimersByTime(20)
    expect(both.value).toBe(3)
    expect(leadingOnly.value).toBe(1)
    expect(trailingOnly.value).toBe(3)

    vi.advanceTimersByTime(100)
    source.value = 4
    expect(both.value).toBe(4)
    expect(leadingOnly.value).toBe(4)

    source.value = 5
    both.stop()
    trailingOnly.stop()
    vi.advanceTimersByTime(200)
    expect(both.value).toBe(4)
    expect(trailingOnly.value).toBe(3)
  })
})
